-- Migration 0001: Multi-tenant schema setup and backfill
BEGIN;

-- 1. Create enums if they do not already exist
DO $$ BEGIN
  CREATE TYPE "workspace_status" AS ENUM ('active', 'suspended', 'trial');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "user_role" AS ENUM ('super_admin', 'owner', 'editor');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 2. Create workspaces table
CREATE TABLE IF NOT EXISTS "workspaces" (
  "id" text PRIMARY KEY NOT NULL,
  "subdomain" varchar(30) NOT NULL UNIQUE,
  "name" text NOT NULL,
  "custom_domain" varchar(255) UNIQUE,
  "status" "workspace_status" DEFAULT 'active' NOT NULL,
  "plan" varchar(50) DEFAULT 'starter' NOT NULL,
  "settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "workspaces_subdomain_idx" ON "workspaces" ("subdomain");
CREATE UNIQUE INDEX IF NOT EXISTS "workspaces_custom_domain_idx" ON "workspaces" ("custom_domain");
CREATE INDEX IF NOT EXISTS "workspaces_status_idx" ON "workspaces" ("status");

-- 3. Seed Workspace #1 for the existing site
INSERT INTO "workspaces" (
  "id",
  "subdomain",
  "name",
  "custom_domain",
  "status",
  "plan",
  "settings"
) VALUES (
  'ws_default_adventure',
  'adventure',
  'Watch My Adventure Goa',
  'adventure.watchmydigital.com',
  'active',
  'enterprise',
  jsonb_build_object(
    'theme', jsonb_build_object(
      'primaryColor', '#f59e0b',
      'secondaryColor', '#10b981',
      'accentColor', '#6366f1',
      'backgroundColor', '#09090b',
      'textColor', '#f4f4f5',
      'fontSans', 'Outfit, sans-serif',
      'fontHeading', 'Playfair Display, serif',
      'logoUrl', '/logo.png'
    ),
    'contact', jsonb_build_object(
      'email', 'bookings@watchmyadventure.com',
      'phone', '+91 9876543210',
      'whatsapp', '+91 9876543210',
      'address', 'Calangute, North Goa, 403516'
    ),
    'features', jsonb_build_object(
      'tours', true,
      'casino', true,
      'reviews', true,
      'gallery', true,
      'cinematicShowcase', true,
      'onlineBooking', true
    )
  )
) ON CONFLICT ("id") DO NOTHING;

-- 4. Create users table (replacing single-user admin)
CREATE TABLE IF NOT EXISTS "users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" text REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "email" varchar(255) NOT NULL,
  "password_hash" text NOT NULL,
  "name" text NOT NULL,
  "role" "user_role" DEFAULT 'editor' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "users_workspace_id_idx" ON "users" ("workspace_id");
CREATE UNIQUE INDEX IF NOT EXISTS "users_workspace_email_unique_idx" ON "users" ("workspace_id", "email");

-- Insert Super Admin (workspace_id = NULL)
INSERT INTO "users" ("email", "password_hash", "name", "role")
VALUES (
  'superadmin@watchmydigital.com',
  'scrypt:51741b7d722ff5c2e71d19436a94bffd$d4f5e8fa6cf176ae303b872e984103cd2925ef934036630faa48ae17cb94a1a1b42ec2ca1288eac336f860c9f8977e403bf4d464b808e5406394bd488bb9b89c',
  'Master Admin',
  'super_admin'
) ON CONFLICT DO NOTHING;

-- Insert Workspace #1 Owner
INSERT INTO "users" ("workspace_id", "email", "password_hash", "name", "role")
VALUES (
  'ws_default_adventure',
  'admin@watchmyadventure.com',
  'scrypt:97a20c4c3bac7c64a847340b132be485$49cfb01f2e853dee34a60c66d26f80abf06ba9ef7cd50970d81837d9e62e3030c00aa2cd1cdbc6ab25866bb9fb3b971d4195b664ce9b35604d2b44e908b699c8',
  'Adventure Admin',
  'owner'
) ON CONFLICT DO NOTHING;

-- Impersonation audit logs table
CREATE TABLE IF NOT EXISTS "impersonation_audit_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "super_admin_id" uuid NOT NULL REFERENCES "users"("id"),
  "target_workspace_id" text NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "action" varchar(50) NOT NULL,
  "ip_address" varchar(45),
  "user_agent" text,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "audit_logs_workspace_idx" ON "impersonation_audit_logs" ("target_workspace_id");
CREATE INDEX IF NOT EXISTS "audit_logs_admin_idx" ON "impersonation_audit_logs" ("super_admin_id");

-- 5. Backfill content tables with workspace_id NOT NULL and indexes
DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY[
    'app_users',
    'login_logs',
    'tours',
    'bookings',
    'casino_venues',
    'casino_packages',
    'reviews',
    'hero_slides',
    'gallery_items'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = tbl) THEN
      EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS "workspace_id" text;', tbl);
      EXECUTE format('UPDATE %I SET "workspace_id" = %L WHERE "workspace_id" IS NULL;', tbl, 'ws_default_adventure');
      EXECUTE format('ALTER TABLE %I ALTER COLUMN "workspace_id" SET NOT NULL;', tbl);
      
      BEGIN
        EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE;', tbl, tbl || '_workspace_id_fk');
      EXCEPTION WHEN duplicate_object THEN null;
      END;

      EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I ("workspace_id");', tbl || '_workspace_id_idx', tbl);
    END IF;
  END LOOP;
END $$;

-- 6. Migrate cinematic_showcase
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'cinematic_showcase') THEN
    ALTER TABLE "cinematic_showcase" ADD COLUMN IF NOT EXISTS "workspace_id" text;
    UPDATE "cinematic_showcase" SET "workspace_id" = 'ws_default_adventure' WHERE "workspace_id" IS NULL;
    ALTER TABLE "cinematic_showcase" ALTER COLUMN "workspace_id" SET NOT NULL;
    BEGIN
      ALTER TABLE "cinematic_showcase" ADD CONSTRAINT "cinematic_showcase_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE;
    EXCEPTION WHEN duplicate_object THEN null;
    END;
    CREATE UNIQUE INDEX IF NOT EXISTS "cinematic_showcase_workspace_idx" ON "cinematic_showcase" ("workspace_id");
  END IF;
END $$;

-- 7. Change unique constraints to composite (workspace_id, slug)
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'tours') THEN
    ALTER TABLE "tours" DROP CONSTRAINT IF EXISTS "tours_slug_unique";
    CREATE UNIQUE INDEX IF NOT EXISTS "tours_workspace_slug_idx" ON "tours" ("workspace_id", "slug");
  END IF;

  IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'casino_venues') THEN
    ALTER TABLE "casino_venues" DROP CONSTRAINT IF EXISTS "casino_venues_slug_unique";
    CREATE UNIQUE INDEX IF NOT EXISTS "casino_venues_workspace_slug_idx" ON "casino_venues" ("workspace_id", "slug");
  END IF;
END $$;

COMMIT;
