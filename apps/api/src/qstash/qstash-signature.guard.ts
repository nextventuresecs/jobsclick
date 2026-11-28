import { CanActivate, ExecutionContext, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { Receiver } from '@upstash/qstash';
import { FastifyRequest } from 'fastify';
import { isStrictEnv, isTestEnv } from '@indian-job-portal/validation';

/** Fastify request augmented with rawBody from our custom content-type parser. */
interface FastifyRequestWithRawBody extends FastifyRequest {
  rawBody?: string;
}

@Injectable()
export class QstashSignatureGuard implements CanActivate {
  private readonly logger = new Logger(QstashSignatureGuard.name);
  private receiver: Receiver | null = null;
  private isTestMode = !isStrictEnv() && isTestEnv();

  constructor() {
    const strict = isStrictEnv();
    const currentKey = process.env['QSTASH_CURRENT_SIGNING_KEY']?.trim();
    const rawNextKey = process.env['QSTASH_NEXT_SIGNING_KEY']?.trim();
    const nextKey = strict ? rawNextKey : (rawNextKey || currentKey);

    if (strict && currentKey && !nextKey) {
      this.logger.warn('QSTASH_NEXT_SIGNING_KEY is missing in strict environment; refusing silent fallback to currentKey');
      return;
    }

    if (currentKey && nextKey && currentKey !== 'sig_dummy_current_key') {
      this.receiver = new Receiver({
        currentSigningKey: currentKey,
        nextSigningKey: nextKey,
      });
    }
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequestWithRawBody>();
    const signature = request.headers['upstash-signature'] as string | undefined;

    // Test bypass / mock verification (Strictly test environment only)
    if (this.isTestMode) {
      if (signature === 'test_invalid_signature') {
        throw new UnauthorizedException('Invalid QStash signature');
      }
      return true;
    }

    if (!signature) {
      throw new UnauthorizedException('Missing upstash-signature header');
    }

    if (!this.receiver) {
      throw new UnauthorizedException('QStash signature receiver is not configured');
    }

    try {
      // Use the raw body captured by the custom content-type parser in main.ts.
      // QStash signs the exact bytes it sends. JSON.stringify(request.body)
      // can produce different bytes (key order, whitespace, Unicode escaping)
      // and would cause signature verification to fail.
      const body = request.rawBody;
      if (!body) {
        throw new UnauthorizedException('Raw body unavailable for signature verification');
      }

      const isValid = await this.receiver.verify({ signature, body });

      if (!isValid) {
        throw new UnauthorizedException('Invalid QStash signature');
      }
      return true;
    } catch (err: unknown) {
      if (err instanceof UnauthorizedException) throw err;
      const errorMsg = err instanceof Error ? err.message : 'Signature verification failed';
      throw new UnauthorizedException(`QStash signature verification failed: ${errorMsg}`);
    }
  }
}
