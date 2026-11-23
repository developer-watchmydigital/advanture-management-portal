import { NextResponse } from 'next/server';
import { getWorkspaceContext } from '@/lib/workspaceContext';
import { getAuthenticatedUser, createHostOnlyCookieHeader } from '@/lib/auth';
import { impersonateWorkspace } from '@/lib/workspaceManager';

export async function POST(request: Request) {
  try {
    const workspace = await getWorkspaceContext();
    const user = await getAuthenticatedUser(workspace.id);

    if (user?.role !== 'super_admin') {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Super Admin access required to impersonate.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { targetWorkspaceId } = body;

    if (!targetWorkspaceId) {
      return NextResponse.json({ success: false, error: 'targetWorkspaceId is required' }, { status: 400 });
    }

    const ip = request.headers.get('x-forwarded-for') || '127.0.0.1';
    const userAgent = request.headers.get('user-agent') || 'Browser';

    const { token, workspace: targetWs } = await impersonateWorkspace(
      user.userId,
      targetWorkspaceId,
      ip,
      userAgent
    );

    const response = NextResponse.json({
      success: true,
      message: `Now impersonating workspace "${targetWs.name}"`,
      targetWorkspace: targetWs,
    });

    // Attach impersonation session token as Host-Only cookie
    response.headers.set('Set-Cookie', createHostOnlyCookieHeader(token));
    return response;
  } catch (err: any) {
    console.error('API /api/admin/impersonate error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}
