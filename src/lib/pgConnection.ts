import type { PoolConfig } from 'pg';

/**
 * Builds pg Pool options for local Postgres and AWS RDS.
 * Strips sslmode from the URL so node-pg does not upgrade require → verify-full
 * (see pg-connection-string v2+); TLS is controlled via Pool.ssl instead.
 */
export function getPgPoolConfig(
  connectionString: string
): Pick<PoolConfig, 'connectionString' | 'ssl'> {
  const trimmed = connectionString.trim();
  if (!trimmed) {
    return { connectionString: '', ssl: false };
  }

  let sanitizedUrl = trimmed;
  let sslModeFromUrl: string | null = null;

  try {
    const normalized = trimmed.replace(/^postgres:\/\//, 'postgresql://');
    const url = new URL(normalized);
    sslModeFromUrl = url.searchParams.get('sslmode');
    url.searchParams.delete('sslmode');
    url.searchParams.delete('uselibpqcompat');
    sanitizedUrl = url.toString().replace(/^postgresql:\/\//, 'postgres://');
  } catch {
    sanitizedUrl = trimmed;
  }

  const hostMatch = trimmed.match(/@([^/:?]+)/);
  const host = hostMatch?.[1] ?? '';

  const wantsSsl =
    (sslModeFromUrl !== null && !/^disable$/i.test(sslModeFromUrl)) ||
    /\.rds\.amazonaws\.com$/i.test(host) ||
    process.env.NODE_ENV === 'production';

  return {
    connectionString: sanitizedUrl,
    ssl: wantsSsl ? { rejectUnauthorized: false } : false,
  };
}