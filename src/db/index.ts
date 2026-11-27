import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getPgPoolConfig } from '@/lib/pgConnection';
import * as schema from './schema';

const pool = new Pool({
  ...getPgPoolConfig(process.env.DATABASE_URL || ''),
});

export const db = drizzle(pool, { schema });
