import 'dotenv/config';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

function safeDatabaseTarget(url: string): string {
  try {
    const normalized = url.replace(/^postgres:\/\//, 'postgresql://');
    const parsed = new URL(normalized);
    const db = parsed.pathname.replace(/^\//, '') || '(default)';
    const port = parsed.port || '5432';
    return `${parsed.hostname}:${port}/${db}`;
  } catch {
    return '(invalid DATABASE_URL)';
  }
}

function poolSsl(url: string): false | { rejectUnauthorized: boolean } {
  if (/sslmode=(require|verify-full|verify-ca)/i.test(url)) {
    return { rejectUnauthorized: false };
  }
  if (process.env.NODE_ENV === 'production') {
    return { rejectUnauthorized: false };
  }
  return false;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim() ?? '';
  const migrationsFolder = resolve(process.cwd(), 'drizzle');

  if (!databaseUrl) {
    console.error('[db:migrate] Failed: DATABASE_URL is missing.');
    console.error('[db:migrate] Ensure .env exists in the project root or export DATABASE_URL.');
    process.exit(1);
  }

  const sqlFiles = readdirSync(migrationsFolder).filter((name) => name.endsWith('.sql'));
  if (sqlFiles.length === 0) {
    console.warn(`[db:migrate] No .sql files in ${migrationsFolder}`);
  } else {
    console.log(`[db:migrate] Found ${sqlFiles.length} migration file(s) in drizzle/`);
  }

  const target = safeDatabaseTarget(databaseUrl);
  console.log(`[db:migrate] Target: ${target}`);

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: poolSsl(databaseUrl),
  });

  try {
    const conn = await pool.query<{ db: string; user: string }>(
      'SELECT current_database() AS db, current_user AS user'
    );
    const { db: databaseName, user } = conn.rows[0];
    console.log(`[db:migrate] Connected as "${user}" to database "${databaseName}"`);

    const db = drizzle(pool);
    console.log('[db:migrate] Running migrations...');
    await migrate(db, { migrationsFolder });

    const applied = await pool.query<{ id: number; hash: string; created_at: string }>(
      'SELECT id, hash, created_at FROM drizzle.__drizzle_migrations ORDER BY id'
    );

    if (applied.rows.length === 0) {
      console.log('[db:migrate] Success: no pending migrations (schema up to date or journal empty).');
    } else {
      console.log(`[db:migrate] Success: ${applied.rows.length} migration(s) recorded:`);
      for (const row of applied.rows) {
        console.log(`  - id=${row.id} hash=${row.hash} at=${row.created_at}`);
      }
    }

    const tables = await pool.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`
    );
    console.log(`[db:migrate] Public tables (${tables.rows.length}): ${tables.rows.map((r) => r.tablename).join(', ') || '(none)'}`);
  } catch (error) {
    console.error('[db:migrate] Failed.');
    if (error instanceof Error) {
      console.error(`[db:migrate] Error: ${error.message}`);
      const cause = (error as Error & { cause?: unknown }).cause;
      if (cause instanceof Error) {
        console.error(`[db:migrate] Cause: ${cause.message}`);
      } else if (cause) {
        console.error('[db:migrate] Cause:', cause);
      }
      if (error.stack) {
        console.error(error.stack);
      }
    } else {
      console.error(error);
    }
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();