import {
  pgTable,
  text,
  varchar,
  integer,
  numeric,
  boolean,
  timestamp,
  jsonb,
  uuid,
  pgEnum,
  index,
  uniqueIndex
} from 'drizzle-orm/pg-core';

// ----------------------------------------------------
// ENUMS
// ----------------------------------------------------
export const workspaceStatusEnum = pgEnum('workspace_status', [
  'active',
  'suspended',
  'trial'
]);

export const userRoleEnum = pgEnum('user_role', [
  'super_admin',
  'owner',
  'editor'
]);

// ----------------------------------------------------
// 1. WORKSPACES (TENANTS) TABLE
// ----------------------------------------------------
export interface WorkspaceSettings {
  theme?: {
    primaryColor?: string;     // e.g. '#f59e0b'
    secondaryColor?: string;   // e.g. '#10b981'
    accentColor?: string;      // e.g. '#6366f1'
    backgroundColor?: string;  // e.g. '#09090b'
    textColor?: string;        // e.g. '#f4f4f5'
    fontSans?: string;         // e.g. 'Outfit, sans-serif'
    fontHeading?: string;      // e.g. 'Playfair Display, serif'
    logoUrl?: string;
    faviconUrl?: string;
  };
  contact?: {
    email?: string;
    phone?: string;
    whatsapp?: string;
    address?: string;
    socialLinks?: {
      instagram?: string;
      facebook?: string;
      youtube?: string;
      twitter?: string;
    };
  };
  features?: {
    tours?: boolean;
    casino?: boolean;
    reviews?: boolean;
    gallery?: boolean;
    cinematicShowcase?: boolean;
    onlineBooking?: boolean;
  };
}

export const workspaces = pgTable('workspaces', {
  id: text('id').primaryKey(),
  subdomain: varchar('subdomain', { length: 30 }).notNull().unique(),
  name: text('name').notNull(),
  customDomain: varchar('custom_domain', { length: 255 }).unique(),
  status: workspaceStatusEnum('status').default('active').notNull(),
  plan: varchar('plan', { length: 50 }).default('starter').notNull(),
  settings: jsonb('settings').$type<WorkspaceSettings>().default({}).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  uniqueIndex('workspaces_subdomain_idx').on(table.subdomain),
  uniqueIndex('workspaces_custom_domain_idx').on(table.customDomain),
  index('workspaces_status_idx').on(table.status),
]);

export type Workspace = typeof workspaces.$inferSelect;
export type NewWorkspace = typeof workspaces.$inferInsert;

// ----------------------------------------------------
// 2. USERS & RBAC TABLE
// ----------------------------------------------------
export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  workspaceId: text('workspace_id').references(() => workspaces.id, { onDelete: 'cascade' }), // NULL for super_admin
  email: varchar('email', { length: 255 }).notNull(),
  passwordHash: text('password_hash').notNull(),
  name: text('name').notNull(),
  role: userRoleEnum('role').default('editor').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  index('users_workspace_id_idx').on(table.workspaceId),
  uniqueIndex('users_workspace_email_unique_idx').on(table.workspaceId, table.email),
]);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

// Backward-compatibility alias
export const adminUsers = users;

// ----------------------------------------------------
// 3. IMPERSONATION & AUDIT LOGS
// ----------------------------------------------------
export const impersonationAuditLogs = pgTable('impersonation_audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  superAdminId: uuid('super_admin_id').references(() => users.id).notNull(),
  targetWorkspaceId: text('target_workspace_id').references(() => workspaces.id, { onDelete: 'cascade' }).notNull(),
  action: varchar('action', { length: 50 }).notNull(), // 'start_impersonation' | 'stop_impersonation'
  ipAddress: varchar('ip_address', { length: 45 }),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('audit_logs_workspace_idx').on(table.targetWorkspaceId),
  index('audit_logs_admin_idx').on(table.superAdminId),
]);

// ----------------------------------------------------
// 4. REGISTERED APP USERS (End-customer logins)
// ----------------------------------------------------
export const appUsers = pgTable('app_users', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').references(() => workspaces.id, { onDelete: 'cascade' }).notNull(),
  displayName: text('display_name').notNull(),
  email: text('email'),
  phone: varchar('phone', { length: 20 }),
  photoUrl: text('photo_url'),
  loginMethod: varchar('login_method', { length: 20 }).notNull(), // 'email' | 'phone' | 'google'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  lastLoginAt: timestamp('last_login_at').defaultNow(),
}, (table) => [
  index('app_users_workspace_id_idx').on(table.workspaceId),
  index('app_users_ws_phone_idx').on(table.workspaceId, table.phone),
]);

// ----------------------------------------------------
// 5. USER LOGIN LOGS
// ----------------------------------------------------
export const loginLogs = pgTable('login_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  workspaceId: text('workspace_id').references(() => workspaces.id, { onDelete: 'cascade' }).notNull(),
  userId: text('user_id'),
  userName: text('user_name').notNull(),
  userEmail: text('user_email'),
  userPhone: varchar('user_phone', { length: 20 }),
  loginMethod: varchar('login_method', { length: 20 }).notNull(),
  hasBooked: boolean('has_booked').default(false).notNull(),
  timestamp: timestamp('timestamp').defaultNow().notNull(),
}, (table) => [
  index('login_logs_workspace_id_idx').on(table.workspaceId),
]);

// ----------------------------------------------------
// 6. TOURS TABLE
// ----------------------------------------------------
export const tours = pgTable('tours', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').references(() => workspaces.id, { onDelete: 'cascade' }).notNull(),
  slug: varchar('slug', { length: 100 }).notNull(),
  title: text('title').notNull(),
  tagline: text('tagline'),
  price: integer('price').notNull(),
  originalPrice: integer('original_price').notNull(),
  discount: varchar('discount', { length: 20 }),
  duration: varchar('duration', { length: 100 }).notNull(),
  rating: numeric('rating', { precision: 3, scale: 2 }).default('4.90'),
  reviewCount: integer('review_count').default(0),
  heroMedia: text('hero_media').notNull(),
  thumbnails: jsonb('thumbnails').$type<[string, string, string]>().notNull(),
  mediaGallery: jsonb('media_gallery').$type<string[]>(),
  videos: jsonb('videos').$type<string[]>(),
  description: text('description').notNull(),
  placesCovered: jsonb('places_covered').$type<string[]>().notNull(),
  tourRoute: text('tour_route'),
  timings: varchar('timings', { length: 100 }),
  inclusions: jsonb('inclusions').$type<string[]>().notNull(),
  exclusions: jsonb('exclusions').$type<string[]>(),
  itinerary: jsonb('itinerary').$type<Array<{
    id?: string;
    time?: string;
    title: string;
    description: string;
    photo?: string;
  }>>(),
  isFeatured: boolean('is_featured').default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  index('tours_workspace_id_idx').on(table.workspaceId),
  uniqueIndex('tours_workspace_slug_idx').on(table.workspaceId, table.slug),
]);

// ----------------------------------------------------
// 7. BOOKINGS & PAYMENTS TABLE
// ----------------------------------------------------
export const bookings = pgTable('bookings', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').references(() => workspaces.id, { onDelete: 'cascade' }).notNull(),
  userId: text('user_id'),
  tourId: text('tour_id'),
  tourTitle: text('tour_title').notNull(),
  date: varchar('date', { length: 50 }).notNull(),
  guestCount: integer('guest_count').default(1).notNull(),
  customerName: text('customer_name').notNull(),
  customerPhone: varchar('customer_phone', { length: 25 }).notNull(),
  pickupLocation: text('pickup_location'),
  specialRequirements: text('special_requirements'),
  status: varchar('status', { length: 25 }).default('pending').notNull(),
  paymentMode: varchar('payment_mode', { length: 25 }).default('cod'),
  paymentStatus: varchar('payment_status', { length: 25 }).default('pending'),
  amount: integer('amount').notNull(),
  advancePaid: integer('advance_paid').default(0),
  balanceDue: integer('balance_due').default(0),
  razorpayOrderId: text('razorpay_order_id'),
  razorpayPaymentId: text('razorpay_payment_id'),
  razorpaySignature: text('razorpay_signature'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  index('bookings_workspace_id_idx').on(table.workspaceId),
  index('bookings_ws_customer_phone_idx').on(table.workspaceId, table.customerPhone),
]);

// ----------------------------------------------------
// 8. CASINO VENUES & PACKAGES TABLES
// ----------------------------------------------------
export const casinoVenues = pgTable('casino_venues', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').references(() => workspaces.id, { onDelete: 'cascade' }).notNull(),
  slug: varchar('slug', { length: 100 }).notNull(),
  name: text('name').notNull(),
  location: text('location').notNull(),
  effectiveDate: text('effective_date'),
  tagline: text('tagline'),
  image: text('image'),
  generalInclusions: jsonb('general_inclusions').$type<string[]>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('casino_venues_workspace_id_idx').on(table.workspaceId),
  uniqueIndex('casino_venues_workspace_slug_idx').on(table.workspaceId, table.slug),
]);

export const casinoPackages = pgTable('casino_packages', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').references(() => workspaces.id, { onDelete: 'cascade' }).notNull(),
  venueId: text('venue_id').references(() => casinoVenues.id, { onDelete: 'cascade' }).notNull(),
  name: text('name').notNull(),
  price: integer('price').notNull(),
  originalPrice: integer('original_price'),
  otpcWorth: integer('otpc_worth').default(0),
  liquorTypeLabel: text('liquor_type_label'),
  drinkCategories: jsonb('drink_categories').$type<Array<{
    category: string;
    items: string[];
  }>>(),
  accessTags: jsonb('access_tags').$type<string[]>(),
  ageRange: varchar('age_range', { length: 50 }),
  image: text('image'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('casino_packages_workspace_id_idx').on(table.workspaceId),
  index('casino_packages_venue_idx').on(table.venueId),
]);

// ----------------------------------------------------
// 9. REVIEWS TABLE
// ----------------------------------------------------
export const reviews = pgTable('reviews', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').references(() => workspaces.id, { onDelete: 'cascade' }).notNull(),
  author: text('author').notNull(),
  avatar: text('avatar'),
  tourName: text('tour_name').notNull(),
  rating: integer('rating').notNull(),
  comment: text('comment').notNull(),
  date: varchar('date', { length: 50 }).notNull(),
  status: varchar('status', { length: 20 }).default('pending').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('reviews_workspace_id_idx').on(table.workspaceId),
]);

// ----------------------------------------------------
// 10. HERO SLIDES TABLE
// ----------------------------------------------------
export const heroSlides = pgTable('hero_slides', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').references(() => workspaces.id, { onDelete: 'cascade' }).notNull(),
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull(),
  badge: text('badge'),
  mediaType: varchar('media_type', { length: 10 }).notNull(),
  mediaUrl: text('media_url').notNull(),
  ctaText: text('cta_text'),
  ctaLink: text('cta_link'),
  sortOrder: integer('sort_order').default(0),
}, (table) => [
  index('hero_slides_workspace_id_idx').on(table.workspaceId),
]);

// ----------------------------------------------------
// 11. CINEMATIC SHOWCASE CMS TABLE
// ----------------------------------------------------
export const cinematicShowcase = pgTable('cinematic_showcase', {
  id: text('id').primaryKey(), // 'sc_{workspaceId}'
  workspaceId: text('workspace_id').references(() => workspaces.id, { onDelete: 'cascade' }).notNull(),
  videoUrl: text('video_url').notNull(),
  badge: text('badge'),
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull(),
  activities: jsonb('activities').$type<string[]>(),
  stats: jsonb('stats').$type<{
    toursCompleted: string;
    happyExplorers: string;
    safetyRating: string;
  }>(),
  previewCard: jsonb('preview_card').$type<{
    title: string;
    location: string;
    image: string;
  }>(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  uniqueIndex('cinematic_showcase_workspace_idx').on(table.workspaceId),
]);

// ----------------------------------------------------
// 12. GALLERY ITEMS TABLE
// ----------------------------------------------------
export const galleryItems = pgTable('gallery_items', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').references(() => workspaces.id, { onDelete: 'cascade' }).notNull(),
  tourSlug: varchar('tour_slug', { length: 100 }),
  tourTitle: text('tour_title'),
  image: text('image').notNull(),
  mediaType: varchar('media_type', { length: 10 }).default('image'),
  spanClass: text('span_class'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('gallery_items_workspace_id_idx').on(table.workspaceId),
]);
