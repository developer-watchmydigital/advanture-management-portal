import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

const databaseUrl = process.env.DATABASE_URL?.trim() ?? '';

if (!databaseUrl) {
  console.warn(
    '[drizzle.config] DATABASE_URL is not set. Create a .env file or export DATABASE_URL before running drizzle-kit.'
  );
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: databaseUrl,
  },
});