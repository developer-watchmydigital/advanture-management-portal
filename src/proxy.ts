import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { workspaces } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { DEFAULT_WORKSPACE } from '@/lib/workspaceContext';

export interface CachedWorkspace {
  id: string;
  subdomain: string;
  name: string;
  customDomain: string | null;
  status: 'active' | 'suspended' | 'trial';
  plan: string;
  settings: any;
}

interface CacheEntry {
  data: CachedWorkspace | null;
  expiresAt: number;
}

// 60-second in-memory TTL lookup cache
const WORKSPACE_CACHE = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 60 * 1000;

export const RESERVED_SUBDOMAINS = new Set(['www', 'admin', 'api', 'app', 'mail']);

// In-memory fallback registry for development & when running without active DB connection
const IN_MEMORY_WORKSPACES: Map<string, CachedWorkspace> = new Map([
  [
    'adventure',
    {
      id: DEFAULT_WORKSPACE.id,
      subdomain: DEFAULT_WORKSPACE.subdomain,
      name: DEFAULT_WORKSPACE.name,
      customDomain: 'adventure.watchmydigital.com',
      status: DEFAULT_WORKSPACE.status,
      plan: DEFAULT_WORKSPACE.plan,
      settings: DEFAULT_WORKSPACE.settings,
    },
  ],
]);

export function registerInMemoryWorkspace(ws: CachedWorkspace) {
  IN_MEMORY_WORKSPACES.set(ws.subdomain.toLowerCase(), ws);
  if (ws.customDomain) {
    IN_MEMORY_WORKSPACES.set(ws.customDomain.toLowerCase(), ws);
  }
  WORKSPACE_CACHE.delete(`sub:${ws.subdomain.toLowerCase()}`);
  if (ws.customDomain) {
    WORKSPACE_CACHE.delete(`dom:${ws.customDomain.toLowerCase()}`);
  }
}

export function invalidateWorkspaceCache(key: string) {
  WORKSPACE_CACHE.delete(key.toLowerCase());
}

function isDbConfigured(): boolean {
  const url = process.env.DATABASE_URL || '';
  return url.length > 0 && !url.includes('your-aws-rds-endpoint') && !url.includes('password@');
}

async function resolveWorkspace(query: { subdomain?: string; customDomain?: string }): Promise<CachedWorkspace | null> {
  const cacheKey = query.subdomain
    ? `sub:${query.subdomain.toLowerCase()}`
    : `dom:${query.customDomain!.toLowerCase()}`;

  const cached = WORKSPACE_CACHE.get(cacheKey);
  const now = Date.now();

  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  // 1. Try real Postgres DB if configured
  if (isDbConfigured()) {
    try {
      let result: CachedWorkspace[] = [];
      if (query.subdomain) {
        result = await db
          .select({
            id: workspaces.id,
            subdomain: workspaces.subdomain,
            name: workspaces.name,
            customDomain: workspaces.customDomain,
            status: workspaces.status,
            plan: workspaces.plan,
            settings: workspaces.settings,
          })
          .from(workspaces)
          .where(eq(workspaces.subdomain, query.subdomain.toLowerCase()))
          .limit(1);
      } else if (query.customDomain) {
        result = await db
          .select({
            id: workspaces.id,
            subdomain: workspaces.subdomain,
            name: workspaces.name,
            customDomain: workspaces.customDomain,
            status: workspaces.status,
            plan: workspaces.plan,
            settings: workspaces.settings,
          })
          .from(workspaces)
          .where(eq(workspaces.customDomain, query.customDomain.toLowerCase()))
          .limit(1);
      }

      if (result.length > 0) {
        WORKSPACE_CACHE.set(cacheKey, { data: result[0], expiresAt: now + CACHE_TTL_MS });
        return result[0];
      }
    } catch (err) {
      console.warn('[TenantResolution] Postgres lookup error, checking memory registry:', err);
    }
  }

  // 2. Fallback to in-memory store
  const lookupKey = (query.subdomain || query.customDomain || '').toLowerCase();
  const memoryWs = IN_MEMORY_WORKSPACES.get(lookupKey) || null;

  WORKSPACE_CACHE.set(cacheKey, { data: memoryWs, expiresAt: now + CACHE_TTL_MS });
  return memoryWs;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. Ignore static assets, images, favicon
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api/health') ||
    pathname.includes('.')
  ) {
    return NextResponse.next();
  }

  // 2. Read Host header
  const rawHost = request.headers.get('x-forwarded-host') || request.headers.get('host') || '';
  const hostname = rawHost.split(':')[0].toLowerCase();

  const isLocalhost = hostname === 'localhost' || hostname.endsWith('.localhost');
  const isBaseDomain = hostname.endsWith('.watchmydigital.com') || hostname === 'watchmydigital.com';

  let extractedSubdomain: string | null = null;
  let customDomain: string | null = null;

  if (isLocalhost) {
    extractedSubdomain = hostname === 'localhost' ? 'adventure' : hostname.replace('.localhost', '');
  } else if (isBaseDomain) {
    extractedSubdomain = hostname === 'watchmydigital.com' ? 'www' : hostname.replace('.watchmydigital.com', '');
  } else {
    // Custom domain (e.g. watchmyadventure.com)
    customDomain = hostname;
  }

  // 3. Dedicated master admin subdomain handling (admin.watchmydigital.com)
  if (extractedSubdomain === 'admin') {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-is-master-admin-domain', 'true');
    requestHeaders.set('x-workspace-id', 'master');
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // www defaults to primary workspace
  if (extractedSubdomain === 'www') {
    extractedSubdomain = 'adventure';
  }

  // 4. Resolve Workspace
  const workspace = await resolveWorkspace(
    extractedSubdomain ? { subdomain: extractedSubdomain } : { customDomain: customDomain! }
  );

  // 5. Tenant Not Found -> 404
  if (!workspace) {
    return new NextResponse(
      JSON.stringify({
        error: 'Tenant Not Found',
        message: `No active workspace found for domain "${hostname}".`,
        statusCode: 404,
      }),
      { status: 404, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // 6. Suspended Tenant -> 403 Forbidden
  if (workspace.status === 'suspended') {
    return new NextResponse(
      JSON.stringify({
        error: 'Workspace Suspended',
        message: 'This workspace is currently suspended. Please contact support.',
        statusCode: 403,
      }),
      { status: 403, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // 7. Attach Workspace to Request Context
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-workspace-id', workspace.id);
  requestHeaders.set('x-workspace-subdomain', workspace.subdomain);
  requestHeaders.set('x-workspace-name', encodeURIComponent(workspace.name));
  requestHeaders.set('x-workspace-status', workspace.status);
  requestHeaders.set('x-workspace-plan', workspace.plan);
  requestHeaders.set('x-workspace-settings', JSON.stringify(workspace.settings));

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export default proxy;

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
