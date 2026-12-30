import { NextRequest, NextResponse } from 'next/server';
import { forwardBffRequest } from '@/lib/bff';

export const dynamic = 'force-dynamic';

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface BffRouteRule {
  readonly methods: readonly HttpMethod[];
  readonly pattern: RegExp;
}

const SAFE_SEGMENT_RE = /^[A-Za-z0-9_-]{1,128}$/;

const ALLOWED_BFF_ROUTES: readonly BffRouteRule[] = [
  { methods: ['GET', 'PUT'], pattern: /^\/profiles\/seeker\/me$/ },
  { methods: ['PUT'], pattern: /^\/profiles\/seeker\/me\/visibility$/ },
  { methods: ['GET', 'POST'], pattern: /^\/profiles\/seeker\/me\/projects$/ },
  { methods: ['GET'], pattern: /^\/profiles\/seeker\/me\/projects\/preview$/ },
  { methods: ['PATCH', 'DELETE'], pattern: /^\/profiles\/seeker\/me\/projects\/[A-Za-z0-9_-]+$/ },
  { methods: ['POST'], pattern: /^\/profiles\/seeker\/me\/projects\/[A-Za-z0-9_-]+\/restore$/ },
  { methods: ['GET', 'POST'], pattern: /^\/profiles\/seeker\/me\/social-posts$/ },
  { methods: ['DELETE'], pattern: /^\/profiles\/seeker\/me\/social-posts\/[A-Za-z0-9_-]+$/ },
  { methods: ['GET', 'PUT'], pattern: /^\/profiles\/business\/me$/ },
  { methods: ['GET', 'PUT'], pattern: /^\/profiles\/institution\/me$/ },
  { methods: ['GET', 'POST'], pattern: /^\/profiles\/institution\/students$/ },
  {
    methods: ['GET'],
    pattern: /^\/profiles\/institution\/students\/[0-9a-f-]{36}\/(applications|resume)$/i,
  },
  {
    methods: ['GET', 'POST'],
    pattern: /^\/profiles\/institution\/students\/[0-9a-f-]{36}\/messages$/i,
  },
  { methods: ['GET'], pattern: /^\/profiles\/seeker\/me\/institution-messages$/ },
  { methods: ['GET', 'POST'], pattern: /^\/auth\/institution\/staff-invites$/ },
  {
    methods: ['DELETE'],
    pattern: /^\/auth\/institution\/staff-invites\/[0-9a-f-]{36}$/i,
  },
  { methods: ['GET'], pattern: /^\/auth\/institution\/member-rosters$/ },
  { methods: ['GET', 'PUT'], pattern: /^\/profiles\/institution\/cms$/ },
  { methods: ['GET'], pattern: /^\/profiles\/institution\/inquiries$/ },
  {
    methods: ['PUT'],
    pattern: /^\/profiles\/institution\/inquiries\/[A-Za-z0-9_-]+\/status$/,
  },
  { methods: ['GET', 'POST'], pattern: /^\/jobs$/ },
  { methods: ['PUT', 'DELETE'], pattern: /^\/jobs\/[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i },
  { methods: ['GET'], pattern: /^\/workspace\/(saved|inbox)$/ },
  { methods: ['PUT', 'DELETE'], pattern: /^\/workspace\/saved\/[a-zA-Z0-9_-]{1,180}$/ },
  { methods: ['POST'], pattern: /^\/workspace\/messages\/[0-9a-f-]{36}$/i },
  { methods: ['PUT'], pattern: /^\/workspace\/read$/ },
  { methods: ['GET'], pattern: /^\/jobs\/employer\/me$/ },
  { methods: ['GET'], pattern: /^\/jobs\/applications\/my$/ },
  { methods: ['POST'], pattern: /^\/jobs\/alerts$/ },
  { methods: ['POST'], pattern: /^\/jobs\/[A-Za-z0-9_-]+\/apply$/ },
  { methods: ['POST'], pattern: /^\/jobs\/[A-Za-z0-9_-]+\/promote$/ },
  { methods: ['GET'], pattern: /^\/jobs\/[A-Za-z0-9_-]+\/applications$/ },
  {
    methods: ['PUT'],
    pattern: /^\/jobs\/applications\/[A-Za-z0-9_-]+\/status$/,
  },
  {
    methods: ['POST'],
    pattern: /^\/jobs\/applications\/[A-Za-z0-9_-]+\/interview-invite$/,
  },
  { methods: ['GET', 'POST'], pattern: /^\/placement\/tie-ups$/ },
  { methods: ['GET'], pattern: /^\/placement\/pipeline$/ },
  { methods: ['PATCH'], pattern: /^\/placement\/pipeline\/[A-Za-z0-9_-]+\/stage$/ },
  { methods: ['POST'], pattern: /^\/placement\/batch-share$/ },
  { methods: ['GET'], pattern: /^\/admin\/audit-logs$/ },
  { methods: ['GET'], pattern: /^\/admin\/reports\/analytics$/ },
  { methods: ['GET'], pattern: /^\/admin\/reports\/district-employment$/ },
  { methods: ['POST'], pattern: /^\/admin\/broadcast\/preview$/ },
  { methods: ['POST'], pattern: /^\/admin\/broadcast\/dispatch$/ },
  { methods: ['GET'], pattern: /^\/wallet\/costs$/ },
  { methods: ['GET'], pattern: /^\/wallet\/invoice\/[A-Za-z0-9_-]+\/html$/ },
] as const;

function resolveAllowedPath(segments: readonly string[], method: string): string | null {
  if (!Array.isArray(segments) || segments.length === 0 || segments.length > 8) {
    return null;
  }

  for (const segment of segments) {
    if (!SAFE_SEGMENT_RE.test(segment) || segment === '.' || segment === '..') {
      return null;
    }
  }

  const candidatePath = `/${segments.join('/')}`;
  const upperMethod = method.toUpperCase() as HttpMethod;

  const isAllowed = ALLOWED_BFF_ROUTES.some(
    (rule) => rule.methods.includes(upperMethod) && rule.pattern.test(candidatePath),
  );

  return isAllowed ? candidatePath : null;
}

interface RouteContext {
  readonly params: Promise<{ readonly path: string[] }>;
}

async function handleBff(req: NextRequest, context: RouteContext): Promise<NextResponse> {
  const { path } = await context.params;
  const upstreamPath = resolveAllowedPath(path, req.method);

  if (!upstreamPath) {
    return NextResponse.json({ error: 'NOT_FOUND', code: 'NOT_FOUND' }, { status: 404 });
  }

  return forwardBffRequest(req, upstreamPath);
}

export async function GET(req: NextRequest, context: RouteContext) {
  return handleBff(req, context);
}

export async function POST(req: NextRequest, context: RouteContext) {
  return handleBff(req, context);
}

export async function PUT(req: NextRequest, context: RouteContext) {
  return handleBff(req, context);
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  return handleBff(req, context);
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  return handleBff(req, context);
}
