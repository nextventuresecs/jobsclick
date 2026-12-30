import { notFound, redirect } from 'next/navigation';
import { getServerFeatureFlags } from '../../../lib/feature-flags';

export const dynamic = 'force-dynamic';

/**
 * Legacy redirect route: /profile/[slug] -> /p/[handle]
 * Returns 404 when the profile is private, has no handle, or public portfolio is disabled.
 */
export default async function LegacyProfileRedirectPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const flags = getServerFeatureFlags();
  if (!flags.publicPortfolio || !slug) {
    notFound();
  }

  const apiBase =
    process.env['API_URL'] || process.env['NEXT_PUBLIC_API_URL'] || 'http://localhost:3001';

  let targetHandle: string | null = null;
  try {
    const res = await fetch(`${apiBase}/profiles/seeker/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
    });
    if (!res.ok) {
      notFound();
    }
    const data = (await res.json()) as { handle?: unknown };
    if (typeof data?.handle === 'string' && data.handle.trim()) {
      targetHandle = data.handle.trim().toLowerCase();
    }
  } catch {
    notFound();
  }

  if (!targetHandle) {
    notFound();
  }

  redirect(`/p/${encodeURIComponent(targetHandle)}`);
}
