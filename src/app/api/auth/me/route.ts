import { NextResponse } from 'next/server';
import { getWorkspaceContext } from '@/lib/workspaceContext';
import { getAuthenticatedUser } from '@/lib/auth';

export async function GET() {
  try {
    const workspace = await getWorkspaceContext();
    const user = await getAuthenticatedUser(workspace.id);

    return NextResponse.json({
      success: true,
      workspace,
      user,
      isAuthenticated: !!user,
      isMasterAdmin: user?.role === 'super_admin' || Boolean(user?.impersonatedBy),
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
