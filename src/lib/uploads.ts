import path from 'path';

/**
 * Multi-tenant Scoped Uploads
 * Requirement: Scope uploads to uploads/{workspace_id}/
 */
export function getTenantUploadDirectory(workspaceId: string): string {
  if (!workspaceId) throw new Error('workspaceId is required for upload scoping');
  // Sanitize workspaceId to prevent directory traversal
  const safeId = workspaceId.replace(/[^a-zA-Z0-9_-]/g, '');
  return path.posix.join('uploads', safeId);
}

export function getTenantUploadFilePath(workspaceId: string, originalFilename: string): string {
  const dir = getTenantUploadDirectory(workspaceId);
  const ext = path.extname(originalFilename).toLowerCase();
  const safeName = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}${ext}`;
  return path.posix.join(dir, safeName);
}
