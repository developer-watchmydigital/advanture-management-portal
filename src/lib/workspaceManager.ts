import { db } from '@/db';
import {
  workspaces,
  users,
  impersonationAuditLogs,
  tours,
  casinoVenues,
  casinoPackages,
  heroSlides,
  galleryItems,
  reviews,
  cinematicShowcase,
  Workspace,
  WorkspaceSettings,
} from '@/db/schema';
import { eq } from 'drizzle-orm';
import { hashPassword, signJWT } from './auth';
import { RESERVED_SUBDOMAINS, registerInMemoryWorkspace, invalidateWorkspaceCache } from '@/proxy';
import { DEFAULT_WORKSPACE } from './workspaceContext';
import { INITIAL_TOURS } from '@/data/initialTours';
import { INITIAL_CASINO_VENUES } from '@/data/initialCasinoTariffs';
import { INITIAL_HERO_SLIDES } from '@/data/initialHeroSlides';
import { INITIAL_GALLERY_ITEMS } from '@/data/initialGallery';
import { INITIAL_REVIEWS } from '@/data/initialReviews';
import { INITIAL_CINEMATIC_DATA } from '@/data/initialCinematic';
import { getTenantFallbackStore } from './tenantDb';

const SUBDOMAIN_REGEX = /^[a-z0-9-]{3,30}$/;

function isDbConfigured(): boolean {
  const url = process.env.DATABASE_URL || '';
  return url.length > 0 && !url.includes('your-aws-rds-endpoint') && !url.includes('password@');
}

// In-memory workspace registry for fallback & fast access
export const inMemoryWorkspaces = new Map<string, Workspace>([
  [
    DEFAULT_WORKSPACE.id,
    {
      id: DEFAULT_WORKSPACE.id,
      subdomain: DEFAULT_WORKSPACE.subdomain,
      name: DEFAULT_WORKSPACE.name,
      customDomain: 'adventure.watchmydigital.com',
      status: DEFAULT_WORKSPACE.status,
      plan: DEFAULT_WORKSPACE.plan,
      settings: DEFAULT_WORKSPACE.settings,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ],
]);

export const inMemoryAuditLogs: any[] = [];

export interface CreateWorkspaceInput {
  subdomain: string;
  name: string;
  customDomain?: string;
  plan?: string;
  ownerEmail: string;
  ownerPassword: string;
  ownerName: string;
  settings?: WorkspaceSettings;
}

export async function listAllWorkspaces(): Promise<Workspace[]> {
  if (isDbConfigured()) {
    try {
      return await db.select().from(workspaces);
    } catch (e) {
      console.warn('[WorkspaceManager] Failed to read from DB, returning in-memory:', e);
    }
  }
  return Array.from(inMemoryWorkspaces.values());
}

export async function createWorkspaceTransaction(input: CreateWorkspaceInput): Promise<{
  workspace: Workspace;
  owner: { id: string; email: string; name: string };
}> {
  const subdomain = input.subdomain.trim().toLowerCase();

  // 1. Validate subdomain regex: ^[a-z0-9-]{3,30}$
  if (!SUBDOMAIN_REGEX.test(subdomain)) {
    throw new Error(
      `Invalid subdomain "${subdomain}". Must be 3-30 lowercase alphanumeric characters or hyphens only.`
    );
  }

  // 2. Validate not reserved
  if (RESERVED_SUBDOMAINS.has(subdomain)) {
    throw new Error(`Subdomain "${subdomain}" is reserved by the system.`);
  }

  // 3. Validate not already taken
  const existingList = await listAllWorkspaces();
  if (existingList.some(w => w.subdomain.toLowerCase() === subdomain)) {
    throw new Error(`Subdomain "${subdomain}" is already taken.`);
  }
  if (input.customDomain && existingList.some(w => w.customDomain?.toLowerCase() === input.customDomain?.toLowerCase())) {
    throw new Error(`Custom domain "${input.customDomain}" is already in use.`);
  }

  const workspaceId = `ws_${subdomain}`;
  const now = new Date();

  const newWorkspace: Workspace = {
    id: workspaceId,
    subdomain,
    name: input.name.trim(),
    customDomain: input.customDomain?.trim() || null,
    status: 'active',
    plan: input.plan || 'starter',
    settings: input.settings || {
      theme: {
        primaryColor: '#f59e0b',
        secondaryColor: '#10b981',
        accentColor: '#6366f1',
        backgroundColor: '#09090b',
        textColor: '#f4f4f5',
        fontSans: 'Outfit, sans-serif',
        fontHeading: 'Playfair Display, serif',
        logoUrl: '/logo.png',
      },
      contact: {
        email: input.ownerEmail,
        phone: '+91 9876543210',
        whatsapp: '+91 9876543210',
        address: 'Goa, India',
      },
      features: {
        tours: true,
        casino: true,
        reviews: true,
        gallery: true,
        cinematicShowcase: true,
        onlineBooking: true,
      },
    },
    createdAt: now,
    updatedAt: now,
  };

  const ownerId = `usr_${Date.now()}`;
  const passwordHash = hashPassword(input.ownerPassword);
  const ownerUser = {
    id: ownerId,
    workspaceId,
    email: input.ownerEmail.toLowerCase(),
    passwordHash,
    name: input.ownerName,
    role: 'owner' as const,
    createdAt: now,
    updatedAt: now,
  };

  // 4. Execute atomic transaction in PostgreSQL if configured
  if (isDbConfigured()) {
    try {
      await db.transaction(async (tx) => {
        // Insert workspace
        await tx.insert(workspaces).values(newWorkspace);

        // Insert owner user
        await tx.insert(users).values(ownerUser);

        // Clone default content templates for this tenant
        for (const t of INITIAL_TOURS) {
          await tx.insert(tours).values({
            ...t,
            id: `tour_${subdomain}_${t.slug}`,
            workspaceId,
            rating: t.rating ? String(t.rating) : '4.90',
            createdAt: now,
            updatedAt: now,
          });
        }

        for (const v of INITIAL_CASINO_VENUES) {
          const newVenueId = `venue_${subdomain}_${v.slug}`;
          await tx.insert(casinoVenues).values({
            id: newVenueId,
            workspaceId,
            slug: v.slug,
            name: v.name,
            location: v.location,
            effectiveDate: v.effectiveDate,
            tagline: v.tagline,
            image: v.image,
            generalInclusions: v.generalInclusions,
            createdAt: now,
          });

          for (const pkg of v.packages) {
            await tx.insert(casinoPackages).values({
              id: `pkg_${subdomain}_${pkg.id}`,
              workspaceId,
              venueId: newVenueId,
              name: pkg.name,
              price: pkg.price,
              originalPrice: pkg.originalPrice,
              otpcWorth: pkg.otpcWorth,
              liquorTypeLabel: pkg.liquorTypeLabel,
              drinkCategories: pkg.drinkCategories,
              accessTags: pkg.accessTags,
              ageRange: pkg.ageRange,
              image: pkg.image,
              createdAt: now,
            });
          }
        }

        for (const s of INITIAL_HERO_SLIDES) {
          await tx.insert(heroSlides).values({
            ...s,
            id: `slide_${subdomain}_${s.id}`,
            workspaceId,
          });
        }

        for (const g of INITIAL_GALLERY_ITEMS) {
          await tx.insert(galleryItems).values({
            ...g,
            id: `gal_${subdomain}_${g.id}`,
            workspaceId,
            createdAt: now,
          });
        }

        for (const r of INITIAL_REVIEWS) {
          await tx.insert(reviews).values({
            ...r,
            id: `rev_${subdomain}_${r.id}`,
            workspaceId,
            createdAt: now,
          });
        }

        await tx.insert(cinematicShowcase).values({
          id: `sc_${workspaceId}`,
          workspaceId,
          videoUrl: INITIAL_CINEMATIC_DATA.videoUrl,
          badge: INITIAL_CINEMATIC_DATA.badge,
          title: INITIAL_CINEMATIC_DATA.title,
          subtitle: INITIAL_CINEMATIC_DATA.subtitle,
          activities: INITIAL_CINEMATIC_DATA.activities,
          stats: INITIAL_CINEMATIC_DATA.stats,
          previewCard: INITIAL_CINEMATIC_DATA.previewCard,
          updatedAt: now,
        });
      });
    } catch (e) {
      console.error('[WorkspaceManager] Transaction failed:', e);
      throw e;
    }
  }

  // Also seed fallback in-memory store so it works offline/sandbox
  inMemoryWorkspaces.set(workspaceId, newWorkspace);
  registerInMemoryWorkspace({
    id: newWorkspace.id,
    subdomain: newWorkspace.subdomain,
    name: newWorkspace.name,
    customDomain: newWorkspace.customDomain,
    status: newWorkspace.status,
    plan: newWorkspace.plan,
    settings: newWorkspace.settings,
  });

  // Seed tenant store
  const store = getTenantFallbackStore(workspaceId);
  store.tours = INITIAL_TOURS.map(t => ({ ...t, id: `tour_${subdomain}_${t.slug}`, workspaceId }));
  store.casinoVenues = INITIAL_CASINO_VENUES.map(v => ({ ...v, workspaceId }));
  store.heroSlides = INITIAL_HERO_SLIDES.map(s => ({ ...s, workspaceId }));
  store.galleryItems = INITIAL_GALLERY_ITEMS.map(g => ({ ...g, workspaceId }));
  store.reviews = INITIAL_REVIEWS.map(r => ({ ...r, workspaceId }));
  store.cinematic = { ...INITIAL_CINEMATIC_DATA, id: `sc_${workspaceId}`, workspaceId };

  return {
    workspace: newWorkspace,
    owner: { id: ownerId, email: input.ownerEmail, name: input.ownerName },
  };
}

export async function setWorkspaceStatus(workspaceId: string, status: 'active' | 'suspended' | 'trial'): Promise<Workspace> {
  const ws = inMemoryWorkspaces.get(workspaceId);
  if (!ws) {
    throw new Error(`Workspace ${workspaceId} not found`);
  }
  ws.status = status;
  ws.updatedAt = new Date();

  if (isDbConfigured()) {
    try {
      await db.update(workspaces).set({ status, updatedAt: new Date() }).where(eq(workspaces.id, workspaceId));
    } catch (e) {
      console.warn('[WorkspaceManager] Status update DB failed:', e);
    }
  }

  invalidateWorkspaceCache(`sub:${ws.subdomain.toLowerCase()}`);
  if (ws.customDomain) invalidateWorkspaceCache(`dom:${ws.customDomain.toLowerCase()}`);

  return ws;
}

export async function deleteWorkspace(workspaceId: string): Promise<boolean> {
  if (workspaceId === DEFAULT_WORKSPACE.id) {
    throw new Error('Cannot delete primary template workspace.');
  }

  const ws = inMemoryWorkspaces.get(workspaceId);
  if (ws) {
    invalidateWorkspaceCache(`sub:${ws.subdomain.toLowerCase()}`);
    if (ws.customDomain) invalidateWorkspaceCache(`dom:${ws.customDomain.toLowerCase()}`);
    inMemoryWorkspaces.delete(workspaceId);
  }

  if (isDbConfigured()) {
    try {
      await db.delete(workspaces).where(eq(workspaces.id, workspaceId));
    } catch (e) {
      console.warn('[WorkspaceManager] Delete DB failed:', e);
    }
  }

  return true;
}

export async function impersonateWorkspace(
  superAdminId: string,
  targetWorkspaceId: string,
  ip = '127.0.0.1',
  userAgent = 'MasterAdmin'
): Promise<{ token: string; workspace: Workspace }> {
  const ws = inMemoryWorkspaces.get(targetWorkspaceId) || (await listAllWorkspaces()).find(w => w.id === targetWorkspaceId);
  if (!ws) {
    throw new Error(`Target workspace "${targetWorkspaceId}" does not exist.`);
  }

  // 1. Audit log
  const auditEntry = {
    id: `audit_${Date.now()}`,
    superAdminId,
    targetWorkspaceId,
    action: 'start_impersonation',
    ipAddress: ip,
    userAgent,
    createdAt: new Date(),
  };

  inMemoryAuditLogs.unshift(auditEntry);

  if (isDbConfigured()) {
    try {
      await db.insert(impersonationAuditLogs).values({
        id: crypto.randomUUID(),
        superAdminId,
        targetWorkspaceId,
        action: 'start_impersonation',
        ipAddress: ip,
        userAgent,
        createdAt: new Date(),
      });
    } catch (e) {
      console.warn('[WorkspaceManager] Impersonation audit log insert failed:', e);
    }
  }

  // 2. Issue scoped impersonation JWT retaining super_admin authority
  const token = signJWT({
    userId: superAdminId,
    email: 'superadmin@watchmydigital.com',
    name: `Master Admin (Impersonating ${ws.name})`,
    role: 'super_admin',
    workspaceId: ws.id,
    isImpersonating: true,
    impersonatedBy: superAdminId,
  });

  return { token, workspace: ws };
}
