import React from 'react';
import { ImageResponse } from 'next/og';
import {
  publicSeekerPortfolioSchema,
  scrubPublicText,
} from '@indian-job-portal/validation';
import { getServerFeatureFlags } from '../../../../../lib/feature-flags';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  context: { params: Promise<{ handle: string }> },
) {
  const flags = getServerFeatureFlags();
  if (!flags.profileShare || !flags.publicPortfolio) {
    return new Response('Not Found', { status: 404 });
  }

  const { handle } = await context.params;
  const apiBase =
    process.env['API_URL'] || process.env['NEXT_PUBLIC_API_URL'] || 'http://localhost:3001';

  const res = await fetch(`${apiBase}/profiles/public/p/${encodeURIComponent(handle)}`, {
    cache: 'no-store',
  }).catch(() => null);
  if (!res || !res.ok) {
    return new Response('Not Found', { status: 404 });
  }

  const raw = await res.json().catch(() => null);
  const parsed = publicSeekerPortfolioSchema.safeParse(raw);
  if (!parsed.success) {
    return new Response('Not Found', { status: 404 });
  }

  const p = parsed.data;
  const safeName = scrubPublicText(p.fullName);
  const safeHeadline = p.headline ? scrubPublicText(p.headline) : '';
  const location = [p.city, p.state].filter(Boolean).join(', ');
  const topSkills = p.skills.slice(0, 3).map((s) => scrubPublicText(s));

  return new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#FFF8F4',
          padding: '56px',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', color: '#C2410C', fontSize: 32, fontWeight: 700 }}>
          JobsClick
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', color: '#09090B', fontSize: 60, fontWeight: 700 }}>
            {safeName}
          </div>
          {safeHeadline && (
            <div style={{ display: 'flex', color: '#3F3F46', fontSize: 32 }}>
              {safeHeadline}
            </div>
          )}
          {location && (
            <div style={{ display: 'flex', color: '#52525B', fontSize: 26 }}>
              {location}
            </div>
          )}
          <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>
            {topSkills.map((skill) => (
              <div
                key={skill}
                style={{
                  display: 'flex',
                  backgroundColor: '#FFF0E5',
                  color: '#9A3412',
                  borderRadius: 16,
                  padding: '10px 22px',
                  fontSize: 24,
                  fontWeight: 600,
                }}
              >
                {skill}
              </div>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', color: '#52525B', fontSize: 22 }}>
          /p/{p.handle}
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
