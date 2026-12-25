import { NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';
import { isProduction, isStaging } from '@indian-job-portal/validation';
import { sanitizeString, deepScrubPii } from '../../../lib/sentry-scrubber';
import { withGenAiSpan } from '../../../lib/sentry-ai-telemetry';
import { getServerSession } from '../../../lib/auth-session';

export const dynamic = 'force-dynamic';

/**
 * Dedicated test-only verification endpoint for Sentry observability
 * Automatically restricted from running in production environments.
 * Allowed in staging behind admin secret or platform_admin session.
 */
export async function GET(request: Request) {
  // Disabled only in production (allowed in staging behind an existing auth/secret check)
  if (isProduction()) {
    return NextResponse.json(
      { error: 'Sentry verification endpoint is disabled in production' },
      { status: 403 },
    );
  }

  // In staging, restrict behind admin secret or platform_admin session so it is not publicly callable
  if (isStaging()) {
    const secretHeader =
      request.headers.get('x-sentry-test-secret') || request.headers.get('x-admin-secret');
    const configuredSecret =
      process.env['SENTRY_TEST_SECRET'] || process.env['ADMIN_DASHBOARD_SECRET'];

    const session = await getServerSession().catch(() => null);
    const isAdmin = session?.role === 'platform_admin';

    const isSecretValid = Boolean(
      configuredSecret && secretHeader && secretHeader === configuredSecret,
    );

    if (!isSecretValid && !isAdmin) {
      return NextResponse.json(
        { error: 'Unauthorized: Sentry test endpoint is not publicly callable in staging' },
        { status: 401 },
      );
    }
  }

  const { searchParams } = new URL(request.url);
  const action = searchParams.get('action') || 'info';

  if (action === 'server-error') {
    const errorId = Sentry.captureException(
      new Error('[Sentry Verification] Deterministic server error triggered'),
    );
    return NextResponse.json({
      success: true,
      action,
      errorId,
      message: 'Server exception captured to Sentry',
    });
  }

  if (action === 'distributed-trace') {
    const sentryTraceHeader = request.headers.get('sentry-trace') || undefined;
    const baggageHeader = request.headers.get('baggage') || undefined;

    return Sentry.continueTrace(
      { sentryTrace: sentryTraceHeader, baggage: baggageHeader },
      async () => {
        return await Sentry.startSpan(
          {
            name: 'sentry.test.distributed_trace',
            op: 'http.server',
            attributes: {
              'test.suite': 'sentry-observability',
              'test.propagated': Boolean(sentryTraceHeader),
            },
          },
          async (span) => {
            const traceId = span?.spanContext().traceId;
            const spanId = span?.spanContext().spanId;

            return NextResponse.json({
              success: true,
              action,
              traceId,
              spanId,
              propagatedTrace: sentryTraceHeader || null,
              timestamp: new Date().toISOString(),
            });
          },
        );
      },
    );
  }

  if (action === 'client-error') {
    return new NextResponse(
      `<!DOCTYPE html>
<html>
  <head><title>Sentry Client Error Test</title></head>
  <body>
    <h1>Sentry Client Error Verification</h1>
    <button id="trigger" onclick="throw new Error('[Sentry Verification] Client-side error triggered')">Trigger Error</button>
  </body>
</html>`,
      { headers: { 'content-type': 'text/html; charset=utf-8' } },
    );
  }

  if (action === 'ai-span') {
    const aiResult = await withGenAiSpan(
      {
        system: 'gemini',
        operationName: 'generate_content',
        model: 'gemini-1.5-flash',
        prompt: 'User phone: +919876543210 Aadhaar: 1234 5678 9012 summarize resume',
        agentName: 'ResumeSummaryAgent',
      },
      async () => {
        return {
          result: { summary: 'Candidate experienced in Next.js' },
          inputTokens: 42,
          outputTokens: 18,
          finishReason: 'stop',
          outputSummary: 'Candidate profile summary generated safely',
        };
      },
    );

    return NextResponse.json({
      success: true,
      action,
      data: aiResult,
    });
  }

  if (action === 'pii-scrub') {
    const samplePayload = {
      phone: '+919876543210',
      email: 'candidate@jobsclick.live',
      aadhaar: '5432 1234 9876',
      userToken: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.dummy.sig',
      normalField: 'Public Job Posting Title',
    };

    const scrubbed = deepScrubPii(samplePayload);
    const sanitizedStringResult = sanitizeString(
      'Candidate phone +919876543210, email candidate@jobsclick.live and Aadhaar 5432 1234 9876',
    );

    return NextResponse.json({
      success: true,
      action,
      raw: samplePayload,
      scrubbed,
      sanitizedStringResult,
    });
  }

  return NextResponse.json({
    project: 'jobsclicklives-org/jobclick',
    runtimes: ['client', 'server', 'edge'],
    availableActions: ['server-error', 'client-error', 'distributed-trace', 'ai-span', 'pii-scrub'],
  });
}
