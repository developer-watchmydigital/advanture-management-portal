import { NextResponse } from 'next/server';
import { signJWT, createHostOnlyCookieHeader } from '@/lib/auth';

export async function POST() {
  const masterEmail = process.env.MASTER_ADMIN_EMAIL || 'superadmin@watchmydigital.com';

  const superAdminToken = signJWT({
    userId: 'usr_super_admin_master',
    email: masterEmail,
    name: 'Master Super Admin',
    role: 'super_admin',
    workspaceId: null,
    isImpersonating: false,
  });

  const response = NextResponse.json({
    success: true,
    message: 'Exited impersonation successfully. Restored Master Super Admin session.',
  });

  response.headers.set('Set-Cookie', createHostOnlyCookieHeader(superAdminToken));
  return response;
}
