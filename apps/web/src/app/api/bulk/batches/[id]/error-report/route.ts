import type { NextRequest } from 'next/server';
import { isUuid } from '@indian-job-portal/validation';
import { forwardBffRequest } from '@/lib/bff';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return Response.json({ code: 'BULK_NOT_FOUND' }, { status: 404 });

  const response = await forwardBffRequest(req, `/bulk/batches/${id}/error-report`);
  if (!response.ok) return response;
  if (!/^text\/csv(?:;|$)/i.test(response.headers.get('Content-Type') ?? '')) {
    return Response.json({ code: 'BULK_ERROR_REPORT_UNAVAILABLE' }, { status: 502 });
  }
  response.headers.set('Content-Disposition', `attachment; filename="bulk-${id}-errors.csv"`);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  return response;
}
