import { BadRequestException, Body, Controller, Header, HttpCode, Inject, Post, Req } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import {
  institutionMobileSendSchema, institutionMobileVerifySchema, institutionEmailSendSchema,
  institutionEmailVerifySchema, institutionOnboardingSchema, institutionRegistrationProfileSchema, type z,
} from '@indian-job-portal/validation';
import { getClientIp } from '../common/ip-normalizer.js';
import { AuthService } from './auth.service.js';
import { Public } from './decorators/public.decorator.js';
import { InstitutionRegistrationService } from './institution-registration.service.js';

function parse<T extends z.ZodType>(schema: T, body: unknown): z.output<T> {
  const result = schema.safeParse(body);
  if (!result.success) throw new BadRequestException('REGISTRATION_INVALID_INPUT');
  return result.data;
}

@Public()
@Controller('auth/institution/register')
export class InstitutionRegistrationController {
  constructor(
    @Inject(InstitutionRegistrationService) private readonly registration: InstitutionRegistrationService,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  @Post('mobile/send')
  @HttpCode(200)
  async sendMobile(@Body() body: unknown, @Req() req: FastifyRequest) {
    const response = await this.auth.sendRegistrationMobileOtp(parse(institutionMobileSendSchema, body), getClientIp(req));
    return { cooldownSeconds: response.cooldownSeconds };
  }

  @Post('mobile/verify')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  verifyMobile(@Body() body: unknown, @Req() req: FastifyRequest) {
    return this.registration.verifyMobile(parse(institutionMobileVerifySchema, body), getClientIp(req));
  }

  @Post('email/send')
  @HttpCode(200)
  sendEmail(@Body() body: unknown, @Req() req: FastifyRequest) {
    return this.registration.sendEmail(parse(institutionEmailSendSchema, body), getClientIp(req));
  }

  @Post('email/verify')
  @HttpCode(200)
  verifyEmail(@Body() body: unknown, @Req() req: FastifyRequest) {
    return this.registration.verifyEmail(parse(institutionEmailVerifySchema, body), getClientIp(req));
  }

  @Post('onboarding')
  @HttpCode(200)
  saveOnboarding(@Body() body: unknown) {
    return this.registration.saveOnboarding(parse(institutionOnboardingSchema, body));
  }

  @Post('profile')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  complete(@Body() body: unknown) {
    return this.registration.complete(parse(institutionRegistrationProfileSchema, body));
  }
}
