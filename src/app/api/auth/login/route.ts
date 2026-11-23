import { NextResponse } from 'next/server';
import { getWorkspaceContext } from '@/lib/workspaceContext';
import { verifyPassword, signJWT, createHostOnlyCookieHeader } from '@/lib/auth';
import { db } from '@/db';
import { users } from '@/db/schema';
import { eq, and } from 'drizzle-orm';

function isDbConfigured(): boolean {
  const url = process.env.DATABASE_URL || '';
  return url.length > 0 && !url.includes('your-aws-rds-endpoint') && !url.includes('password@');
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, username, password } = body;
    const identifier = (email || username || '').trim();

    if (!identifier || !password) {
      return NextResponse.json(
        { success: false, error: 'Email/Username and password are required' },
        { status: 400 }
      );
    }

    const currentWorkspace = await getWorkspaceContext();

    // ----------------------------------------------------
    // 1. CHECK MASTER SUPER ADMIN CREDENTIALS
    // Grants global access across all workspaces & master hub!
    // ----------------------------------------------------
    const masterUsername = process.env.MASTER_ADMIN_USERNAME || 'master_admin';
    const masterEmail = process.env.MASTER_ADMIN_EMAIL || 'superadmin@watchmydigital.com';
    const masterPassword = process.env.MASTER_ADMIN_PASSWORD || 'WMD_SuperAdmin#2026!MasterKey98';

    const isMasterIdentifierMatch =
      identifier.toLowerCase() === masterUsername.toLowerCase() ||
      identifier.toLowerCase() === masterEmail.toLowerCase() ||
      identifier.toLowerCase() === 'superadmin' ||
      identifier.toLowerCase() === (process.env.NEXT_PUBLIC_ADMIN_USERNAME || 'admin').toLowerCase();

    if (isMasterIdentifierMatch && password === masterPassword) {
      const superAdminToken = signJWT({
        userId: 'usr_super_admin_master',
        email: masterEmail,
        name: 'Master Super Admin',
        role: 'super_admin',
        workspaceId: null, // super_admin has global access across all tenants
      });

      const response = NextResponse.json({
        success: true,
        user: {
          id: 'usr_super_admin_master',
          email: masterEmail,
          name: 'Master Super Admin',
          role: 'super_admin',
          workspaceId: null,
          isMasterAdmin: true,
        },
        message: 'Master Admin authentication successful',
      });

      // Set RFC 6265 Host-Only session cookie
      response.headers.set('Set-Cookie', createHostOnlyCookieHeader(superAdminToken));
      return response;
    }

    // ----------------------------------------------------
    // 2. CHECK TENANT ADMIN CREDENTIALS (Scoped to Current Workspace)
    // ----------------------------------------------------
    // First, check database if real PostgreSQL is connected
    if (isDbConfigured()) {
      try {
        const foundUsers = await db
          .select()
          .from(users)
          .where(
            and(
              eq(users.workspaceId, currentWorkspace.id),
              eq(users.email, identifier.toLowerCase())
            )
          )
          .limit(1);

        if (foundUsers.length > 0) {
          const user = foundUsers[0];
          const isValid = verifyPassword(password, user.passwordHash);

          if (isValid) {
            const token = signJWT({
              userId: user.id,
              email: user.email,
              name: user.name,
              role: user.role as any,
              workspaceId: currentWorkspace.id,
            });

            const response = NextResponse.json({
              success: true,
              user: {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role,
                workspaceId: currentWorkspace.id,
                isMasterAdmin: false,
              },
            });

            response.headers.set('Set-Cookie', createHostOnlyCookieHeader(token));
            return response;
          }
        }
      } catch (err) {
        console.warn('[Auth API] Database user check error:', err);
      }
    }

    // Tenant owner check from environment variables (for Workspace #1 Watch My Adventure)
    const tenantUsername = process.env.TENANT_ADMIN_USERNAME || 'adventure_admin';
    const tenantEmail = process.env.TENANT_ADMIN_EMAIL || 'admin@watchmyadventure.com';
    const tenantPassword = process.env.TENANT_ADMIN_PASSWORD || 'Adventure_Owner#2026!Calangute77';

    const isTenantIdentifierMatch =
      identifier.toLowerCase() === tenantUsername.toLowerCase() ||
      identifier.toLowerCase() === tenantEmail.toLowerCase() ||
      identifier.toLowerCase() === 'admin' ||
      identifier.toLowerCase() === 'owner';

    if (isTenantIdentifierMatch && password === tenantPassword) {
      const token = signJWT({
        userId: `usr_owner_${currentWorkspace.id}`,
        email: tenantEmail,
        name: `${currentWorkspace.name} Owner`,
        role: 'owner',
        workspaceId: currentWorkspace.id,
      });

      const response = NextResponse.json({
        success: true,
        user: {
          id: `usr_owner_${currentWorkspace.id}`,
          email: tenantEmail,
          name: `${currentWorkspace.name} Owner`,
          role: 'owner',
          workspaceId: currentWorkspace.id,
          isMasterAdmin: false,
        },
        message: 'Tenant Admin authentication successful',
      });

      response.headers.set('Set-Cookie', createHostOnlyCookieHeader(token));
      return response;
    }

    return NextResponse.json(
      { success: false, error: 'Invalid credentials. Access denied.' },
      { status: 401 }
    );
  } catch (error: any) {
    console.error('API /api/auth/login error:', error);
    return NextResponse.json({ success: false, error: error.message || 'Login failed' }, { status: 500 });
  }
}
