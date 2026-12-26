import { describe, it, expect, vi } from 'vitest';
import { ForbiddenException, HttpStatus, type ArgumentsHost } from '@nestjs/common';
import { z } from 'zod';
import { HttpExceptionFilter } from '../src/common/http-exception.filter.js';

function createHost(overrides: { method?: string; url?: string } = {}) {
  const send = vi.fn();
  const status = vi.fn(() => ({ send }));
  const header = vi.fn();
  const response = { status, send, header };
  const request = {
    method: overrides.method ?? 'PUT',
    url: overrides.url ?? '/profiles/seeker/me',
    headers: {},
    id: 'req-test-1',
    user: { id: '11111111-1111-4111-8111-111111111101', role: 'job_seeker' },
  };
  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost;
  return { host, status, send, header };
}

describe('HttpExceptionFilter', () => {
  const filter = new HttpExceptionFilter();

  it('maps ZodError to HTTP 400 VALIDATION_FAILED without echoing sensitive input values', () => {
    const schema = z.object({
      aadhaarLastFour: z.string().regex(/^\d{4}$/, 'Must be exactly the last 4 digits of Aadhaar'),
    });
    const parsed = schema.safeParse({ aadhaarLastFour: '123456789012' });
    expect(parsed.success).toBe(false);
    const { host, status, send } = createHost();

    filter.catch(parsed.error, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    const body = send.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(body['statusCode']).toBe(400);
    expect(body['code']).toBe('VALIDATION_FAILED');
    expect(body['message']).toBe('Validation failed');
    expect(Array.isArray(body['errors'])).toBe(true);
    expect(JSON.stringify(body)).not.toContain('123456789012');
    expect(JSON.stringify(body)).not.toContain('pattern');
    expect(JSON.stringify(body)).not.toContain('^\\d{4}$');
  });

  it('redacts unhandled non-HttpException 500 error messages from client responses', () => {
    const { host, status, send } = createHost({ method: 'GET', url: '/internal-boom' });

    filter.catch(new Error('secret postgres host=10.0.0.42 password=oops'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    const body = send.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(body).toEqual({
      statusCode: 500,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Internal server error',
    });
    expect(JSON.stringify(body)).not.toContain('10.0.0.42');
    expect(JSON.stringify(body)).not.toContain('password');
  });

  it('preserves HttpException status, payload, and sets X-Request-Id on 403', () => {
    const { host, status, send, header } = createHost({ method: 'GET', url: '/admin/audit-logs' });

    filter.catch(new ForbiddenException({ code: 'ROLE_FORBIDDEN', message: 'Forbidden' }), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.FORBIDDEN);
    expect(header).toHaveBeenCalledWith('X-Request-Id', expect.any(String));
    expect(send).toHaveBeenCalledWith({ code: 'ROLE_FORBIDDEN', message: 'Forbidden' });
  });
});
