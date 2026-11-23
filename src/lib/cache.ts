/**
 * Multi-tenant Scoped Cache Keys
 * Requirement: Cache keys to ws:{id}:*
 */
export function getTenantCacheKey(workspaceId: string, key: string): string {
  if (!workspaceId) throw new Error('workspaceId is required for cache key scoping');
  return `ws:${workspaceId}:${key}`;
}
