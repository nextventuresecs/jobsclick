import type { NextRequest } from 'next/server';
import { forwardBffRequest } from '@/lib/bff';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (process.env.ENABLE_P2_PAYMENTS !== 'true' || process.env.ENABLE_P2_WALLET_RECHARGE !== 'true') {
    return Response.json({ code: 'FEATURE_DISABLED' }, { status: 404 });
  }
  return forwardBffRequest(req, '/wallet/packs');
}
