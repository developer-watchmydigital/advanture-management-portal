CREATE TYPE "public"."user_role" AS ENUM('super_admin', 'owner', 'editor');--> statement-breakpoint
CREATE TYPE "public"."workspace_status" AS ENUM('active', 'suspended', 'trial');--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" text,
	"email" varchar(255) NOT NULL,
	"password_hash" text NOT NULL,
	"name" text NOT NULL,
	"role" "user_role" DEFAULT 'editor' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_users" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"display_name" text NOT NULL,
	"email" text,
	"phone" varchar(20),
	"photo_url" text,
	"login_method" varchar(20) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"last_login_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"user_id" text,
	"tour_id" text,
	"tour_title" text NOT NULL,
	"date" varchar(50) NOT NULL,
	"guest_count" integer DEFAULT 1 NOT NULL,
	"customer_name" text NOT NULL,
	"customer_phone" varchar(25) NOT NULL,
	"pickup_location" text,
	"special_requirements" text,
	"status" varchar(25) DEFAULT 'pending' NOT NULL,
	"payment_mode" varchar(25) DEFAULT 'cod',
	"payment_status" varchar(25) DEFAULT 'pending',
	"amount" integer NOT NULL,
	"advance_paid" integer DEFAULT 0,
	"balance_due" integer DEFAULT 0,
	"razorpay_order_id" text,
	"razorpay_payment_id" text,
	"razorpay_signature" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "casino_packages" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"venue_id" text NOT NULL,
	"name" text NOT NULL,
	"price" integer NOT NULL,
	"original_price" integer,
	"otpc_worth" integer DEFAULT 0,
	"liquor_type_label" text,
	"drink_categories" jsonb,
	"access_tags" jsonb,
	"age_range" varchar(50),
	"image" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "casino_venues" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"slug" varchar(100) NOT NULL,
	"name" text NOT NULL,
	"location" text NOT NULL,
	"effective_date" text,
	"tagline" text,
	"image" text,
	"general_inclusions" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cinematic_showcase" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"video_url" text NOT NULL,
	"badge" text,
	"title" text NOT NULL,
	"subtitle" text NOT NULL,
	"activities" jsonb,
	"stats" jsonb,
	"preview_card" jsonb,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gallery_items" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"tour_slug" varchar(100),
	"tour_title" text,
	"image" text NOT NULL,
	"media_type" varchar(10) DEFAULT 'image',
	"span_class" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hero_slides" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"title" text NOT NULL,
	"subtitle" text NOT NULL,
	"badge" text,
	"media_type" varchar(10) NOT NULL,
	"media_url" text NOT NULL,
	"cta_text" text,
	"cta_link" text,
	"sort_order" integer DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE "impersonation_audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"super_admin_id" uuid NOT NULL,
	"target_workspace_id" text NOT NULL,
	"action" varchar(50) NOT NULL,
	"ip_address" varchar(45),
	"user_agent" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "login_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" text NOT NULL,
	"user_id" text,
	"user_name" text NOT NULL,
	"user_email" text,
	"user_phone" varchar(20),
	"login_method" varchar(20) NOT NULL,
	"has_booked" boolean DEFAULT false NOT NULL,
	"timestamp" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reviews" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"author" text NOT NULL,
	"avatar" text,
	"tour_name" text NOT NULL,
	"rating" integer NOT NULL,
	"comment" text NOT NULL,
	"date" varchar(50) NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tours" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"slug" varchar(100) NOT NULL,
	"title" text NOT NULL,
	"tagline" text,
	"price" integer NOT NULL,
	"original_price" integer NOT NULL,
	"discount" varchar(20),
	"duration" varchar(100) NOT NULL,
	"rating" numeric(3, 2) DEFAULT '4.90',
	"review_count" integer DEFAULT 0,
	"hero_media" text NOT NULL,
	"thumbnails" jsonb NOT NULL,
	"media_gallery" jsonb,
	"videos" jsonb,
	"description" text NOT NULL,
	"places_covered" jsonb NOT NULL,
	"tour_route" text,
	"timings" varchar(100),
	"inclusions" jsonb NOT NULL,
	"exclusions" jsonb,
	"itinerary" jsonb,
	"is_featured" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" text PRIMARY KEY NOT NULL,
	"subdomain" varchar(30) NOT NULL,
	"name" text NOT NULL,
	"custom_domain" varchar(255),
	"status" "workspace_status" DEFAULT 'active' NOT NULL,
	"plan" varchar(50) DEFAULT 'starter' NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "workspaces_subdomain_unique" UNIQUE("subdomain"),
	CONSTRAINT "workspaces_custom_domain_unique" UNIQUE("custom_domain")
);
--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_users" ADD CONSTRAINT "app_users_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "casino_packages" ADD CONSTRAINT "casino_packages_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "casino_packages" ADD CONSTRAINT "casino_packages_venue_id_casino_venues_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."casino_venues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "casino_venues" ADD CONSTRAINT "casino_venues_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cinematic_showcase" ADD CONSTRAINT "cinematic_showcase_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gallery_items" ADD CONSTRAINT "gallery_items_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hero_slides" ADD CONSTRAINT "hero_slides_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "impersonation_audit_logs" ADD CONSTRAINT "impersonation_audit_logs_super_admin_id_users_id_fk" FOREIGN KEY ("super_admin_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "impersonation_audit_logs" ADD CONSTRAINT "impersonation_audit_logs_target_workspace_id_workspaces_id_fk" FOREIGN KEY ("target_workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "login_logs" ADD CONSTRAINT "login_logs_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tours" ADD CONSTRAINT "tours_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "users_workspace_id_idx" ON "users" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_workspace_email_unique_idx" ON "users" USING btree ("workspace_id","email");--> statement-breakpoint
CREATE INDEX "app_users_workspace_id_idx" ON "app_users" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "app_users_ws_phone_idx" ON "app_users" USING btree ("workspace_id","phone");--> statement-breakpoint
CREATE INDEX "bookings_workspace_id_idx" ON "bookings" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "bookings_ws_customer_phone_idx" ON "bookings" USING btree ("workspace_id","customer_phone");--> statement-breakpoint
CREATE INDEX "casino_packages_workspace_id_idx" ON "casino_packages" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "casino_packages_venue_idx" ON "casino_packages" USING btree ("venue_id");--> statement-breakpoint
CREATE INDEX "casino_venues_workspace_id_idx" ON "casino_venues" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "casino_venues_workspace_slug_idx" ON "casino_venues" USING btree ("workspace_id","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "cinematic_showcase_workspace_idx" ON "cinematic_showcase" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "gallery_items_workspace_id_idx" ON "gallery_items" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "hero_slides_workspace_id_idx" ON "hero_slides" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "audit_logs_workspace_idx" ON "impersonation_audit_logs" USING btree ("target_workspace_id");--> statement-breakpoint
CREATE INDEX "audit_logs_admin_idx" ON "impersonation_audit_logs" USING btree ("super_admin_id");--> statement-breakpoint
CREATE INDEX "login_logs_workspace_id_idx" ON "login_logs" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "reviews_workspace_id_idx" ON "reviews" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "tours_workspace_id_idx" ON "tours" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tours_workspace_slug_idx" ON "tours" USING btree ("workspace_id","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "workspaces_subdomain_idx" ON "workspaces" USING btree ("subdomain");--> statement-breakpoint
CREATE UNIQUE INDEX "workspaces_custom_domain_idx" ON "workspaces" USING btree ("custom_domain");--> statement-breakpoint
CREATE INDEX "workspaces_status_idx" ON "workspaces" USING btree ("status");