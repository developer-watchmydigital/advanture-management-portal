import { NextResponse } from 'next/server';
import { getWorkspaceContext } from '@/lib/workspaceContext';
import { getAuthenticatedUser } from '@/lib/auth';
import {
  listAllWorkspaces,
  createWorkspaceTransaction,
  setWorkspaceStatus,
  deleteWorkspace,
  inMemoryAuditLogs,
} from '@/lib/workspaceManager';

function isSuperAdminUser(user: any): boolean {
  return user?.role === 'super_admin' || Boolean(user?.impersonatedBy);
}

// Master Admin only: GET list of all workspaces and audit logs
export async function GET() {
  try {
    const workspace = await getWorkspaceContext();
    const user = await getAuthenticatedUser(workspace.id);

    if (!isSuperAdminUser(user)) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Super Admin access required.' },
        { status: 403 }
      );
    }

    const allWorkspaces = await listAllWorkspaces();
    return NextResponse.json({
      success: true,
      workspaces: allWorkspaces,
      auditLogs: inMemoryAuditLogs.slice(0, 50),
    });
  } catch (err: any) {
    console.error('API /api/admin/workspaces GET error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

// Master Admin only: POST Create new workspace in a single transaction
export async function POST(request: Request) {
  try {
    const workspace = await getWorkspaceContext();
    const user = await getAuthenticatedUser(workspace.id);

    if (!isSuperAdminUser(user)) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Super Admin access required.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { subdomain, name, customDomain, plan, ownerEmail, ownerPassword, ownerName, settings } = body;

    if (!subdomain || !name || !ownerEmail || !ownerPassword) {
      return NextResponse.json(
        { success: false, error: 'subdomain, name, ownerEmail, and ownerPassword are required.' },
        { status: 400 }
      );
    }

    const result = await createWorkspaceTransaction({
      subdomain,
      name,
      customDomain,
      plan: plan || 'starter',
      ownerEmail,
      ownerPassword,
      ownerName: ownerName || name,
      settings,
    });

    return NextResponse.json({
      success: true,
      workspace: result.workspace,
      owner: result.owner,
      message: `Workspace "${result.workspace.name}" created successfully.`,
    });
  } catch (err: any) {
    console.error('API /api/admin/workspaces POST error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}

// Master Admin only: PATCH Suspend / Activate workspace
export async function PATCH(request: Request) {
  try {
    const workspace = await getWorkspaceContext();
    const user = await getAuthenticatedUser(workspace.id);

    if (!isSuperAdminUser(user)) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Super Admin access required.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { workspaceId, status } = body;

    if (!workspaceId || !['active', 'suspended', 'trial'].includes(status)) {
      return NextResponse.json({ success: false, error: 'Invalid workspaceId or status.' }, { status: 400 });
    }

    const updated = await setWorkspaceStatus(workspaceId, status);
    return NextResponse.json({ success: true, workspace: updated });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}

// Master Admin only: DELETE workspace
export async function DELETE(request: Request) {
  try {
    const workspace = await getWorkspaceContext();
    const user = await getAuthenticatedUser(workspace.id);

    if (!isSuperAdminUser(user)) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Super Admin access required.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const workspaceId = searchParams.get('workspaceId');

    if (!workspaceId) {
      return NextResponse.json({ success: false, error: 'workspaceId required.' }, { status: 400 });
    }

    await deleteWorkspace(workspaceId);
    return NextResponse.json({ success: true, message: `Workspace ${workspaceId} deleted.` });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}
