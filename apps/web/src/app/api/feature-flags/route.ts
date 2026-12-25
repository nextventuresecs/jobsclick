import { NextResponse } from 'next/server';
import { getServerFeatureFlags } from '../../../lib/feature-flags';

export const dynamic = 'force-dynamic';

export function GET() {
  return NextResponse.json(getServerFeatureFlags(), {
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}
