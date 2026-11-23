import { db } from '@/db';
import {
  tours as toursTable,
  bookings as bookingsTable,
  casinoVenues as casinoVenuesTable,
  casinoPackages as casinoPackagesTable,
  reviews as reviewsTable,
  heroSlides as heroSlidesTable,
  cinematicShowcase as cinematicShowcaseTable,
  galleryItems as galleryItemsTable,
  appUsers as appUsersTable,
  loginLogs as loginLogsTable,
} from '@/db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { INITIAL_TOURS } from '@/data/initialTours';
import { INITIAL_BOOKINGS } from '@/data/initialBookings';
import { INITIAL_REVIEWS } from '@/data/initialReviews';
import { INITIAL_HERO_SLIDES } from '@/data/initialHeroSlides';
import { INITIAL_CINEMATIC_DATA } from '@/data/initialCinematic';
import { INITIAL_GALLERY_ITEMS } from '@/data/initialGallery';
import { INITIAL_CASINO_VENUES } from '@/data/initialCasinoTariffs';

function isDbConfigured(): boolean {
  const url = process.env.DATABASE_URL || '';
  return url.length > 0 && !url.includes('your-aws-rds-endpoint') && !url.includes('password@');
}

// In-memory tenant data store for development & fallback
const inMemoryTenantStore = new Map<string, {
  tours: any[];
  bookings: any[];
  reviews: any[];
  heroSlides: any[];
  cinematic: any;
  galleryItems: any[];
  casinoVenues: any[];
  appUsers: any[];
  loginLogs: any[];
}>();

export function getTenantFallbackStore(workspaceId: string) {
  if (!inMemoryTenantStore.has(workspaceId)) {
    inMemoryTenantStore.set(workspaceId, {
      tours: INITIAL_TOURS.map(t => ({ ...t, workspaceId })),
      bookings: INITIAL_BOOKINGS.map(b => ({ ...b, workspaceId })),
      reviews: INITIAL_REVIEWS.map(r => ({ ...r, workspaceId })),
      heroSlides: INITIAL_HERO_SLIDES.map(s => ({ ...s, workspaceId })),
      cinematic: { ...INITIAL_CINEMATIC_DATA, workspaceId, id: `sc_${workspaceId}` },
      galleryItems: INITIAL_GALLERY_ITEMS.map(g => ({ ...g, workspaceId })),
      casinoVenues: INITIAL_CASINO_VENUES.map(c => ({ ...c, workspaceId })),
      appUsers: [],
      loginLogs: [],
    });
  }
  return inMemoryTenantStore.get(workspaceId)!;
}

/**
 * Tenant-scoped Database client.
 * Enforces workspace_id automatically on ALL reads, writes, updates, and deletes.
 * Never accepts workspace_id from client input.
 */
export function getTenantDb(workspaceId: string) {
  if (!workspaceId) {
    throw new Error('Tenant DB Error: workspaceId is required to instantiate tenant-scoped client.');
  }

  const fallback = getTenantFallbackStore(workspaceId);

  return {
    workspaceId,

    // ----------------------------------------------------
    // TOURS SCOPED CRUD
    // ----------------------------------------------------
    tours: {
      async findMany() {
        if (isDbConfigured()) {
          try {
            return await db.select().from(toursTable).where(eq(toursTable.workspaceId, workspaceId));
          } catch (e) {
            console.warn('[TenantDb] DB read failed, falling back to memory store', e);
          }
        }
        return fallback.tours;
      },

      async findBySlug(slug: string) {
        if (isDbConfigured()) {
          try {
            const rows = await db
              .select()
              .from(toursTable)
              .where(and(eq(toursTable.workspaceId, workspaceId), eq(toursTable.slug, slug)))
              .limit(1);
            return rows[0] || null;
          } catch (e) {
            console.warn('[TenantDb] DB read failed, falling back to memory store', e);
          }
        }
        return fallback.tours.find(t => t.slug === slug) || null;
      },

      async insert(data: any) {
        const item = {
          ...data,
          workspaceId, // strictly enforced, overrides any client payload
          id: data.id || `tour-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        fallback.tours = [item, ...fallback.tours];

        if (isDbConfigured()) {
          try {
            await db.insert(toursTable).values(item);
          } catch (e) {
            console.warn('[TenantDb] DB insert failed', e);
          }
        }
        return item;
      },

      async update(id: string, updates: any) {
        const sanitized = { ...updates };
        delete sanitized.workspaceId; // Prevent changing tenant boundary

        const idx = fallback.tours.findIndex(t => t.id === id && t.workspaceId === workspaceId);
        if (idx >= 0) {
          fallback.tours[idx] = { ...fallback.tours[idx], ...sanitized, updatedAt: new Date() };
        }

        if (isDbConfigured()) {
          try {
            await db
              .update(toursTable)
              .set({ ...sanitized, updatedAt: new Date() })
              .where(and(eq(toursTable.workspaceId, workspaceId), eq(toursTable.id, id)));
          } catch (e) {
            console.warn('[TenantDb] DB update failed', e);
          }
        }
        return fallback.tours[idx] || null;
      },

      async delete(id: string) {
        fallback.tours = fallback.tours.filter(t => !(t.id === id && t.workspaceId === workspaceId));

        if (isDbConfigured()) {
          try {
            await db
              .delete(toursTable)
              .where(and(eq(toursTable.workspaceId, workspaceId), eq(toursTable.id, id)));
          } catch (e) {
            console.warn('[TenantDb] DB delete failed', e);
          }
        }
        return { success: true, id };
      },
    },

    // ----------------------------------------------------
    // BOOKINGS SCOPED CRUD
    // ----------------------------------------------------
    bookings: {
      async findMany() {
        if (isDbConfigured()) {
          try {
            return await db
              .select()
              .from(bookingsTable)
              .where(eq(bookingsTable.workspaceId, workspaceId))
              .orderBy(desc(bookingsTable.createdAt));
          } catch (e) {
            console.warn('[TenantDb] DB read failed, falling back to memory store', e);
          }
        }
        return fallback.bookings;
      },

      async insert(data: any) {
        const item = {
          ...data,
          workspaceId, // strictly enforced
          id: data.id || `BK-${Math.floor(100000 + Math.random() * 900000)}`,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        fallback.bookings = [item, ...fallback.bookings];

        if (isDbConfigured()) {
          try {
            await db.insert(bookingsTable).values(item);
          } catch (e) {
            console.warn('[TenantDb] DB insert failed', e);
          }
        }
        return item;
      },

      async update(id: string, updates: any) {
        const sanitized = { ...updates };
        delete sanitized.workspaceId;

        const idx = fallback.bookings.findIndex(b => b.id === id && b.workspaceId === workspaceId);
        if (idx >= 0) {
          fallback.bookings[idx] = { ...fallback.bookings[idx], ...sanitized, updatedAt: new Date() };
        }

        if (isDbConfigured()) {
          try {
            await db
              .update(bookingsTable)
              .set({ ...sanitized, updatedAt: new Date() })
              .where(and(eq(bookingsTable.workspaceId, workspaceId), eq(bookingsTable.id, id)));
          } catch (e) {
            console.warn('[TenantDb] DB update failed', e);
          }
        }
        return fallback.bookings[idx] || null;
      },

      async delete(id: string) {
        fallback.bookings = fallback.bookings.filter(b => !(b.id === id && b.workspaceId === workspaceId));

        if (isDbConfigured()) {
          try {
            await db
              .delete(bookingsTable)
              .where(and(eq(bookingsTable.workspaceId, workspaceId), eq(bookingsTable.id, id)));
          } catch (e) {
            console.warn('[TenantDb] DB delete failed', e);
          }
        }
        return { success: true, id };
      },
    },

    // ----------------------------------------------------
    // REVIEWS SCOPED CRUD
    // ----------------------------------------------------
    reviews: {
      async findMany() {
        if (isDbConfigured()) {
          try {
            return await db
              .select()
              .from(reviewsTable)
              .where(eq(reviewsTable.workspaceId, workspaceId));
          } catch (e) {
            console.warn('[TenantDb] DB reviews failed', e);
          }
        }
        return fallback.reviews;
      },

      async insert(data: any) {
        const item = {
          ...data,
          workspaceId,
          id: data.id || `rev-${Date.now()}`,
          createdAt: new Date(),
        };
        fallback.reviews = [item, ...fallback.reviews];
        return item;
      },

      async updateStatus(id: string, status: 'approved' | 'pending') {
        const item = fallback.reviews.find(r => r.id === id && r.workspaceId === workspaceId);
        if (item) item.status = status;
        return item;
      },

      async delete(id: string) {
        fallback.reviews = fallback.reviews.filter(r => !(r.id === id && r.workspaceId === workspaceId));
        return { success: true, id };
      },
    },

    // ----------------------------------------------------
    // HERO SLIDES SCOPED CRUD
    // ----------------------------------------------------
    heroSlides: {
      async findMany() {
        return fallback.heroSlides;
      },
      async update(id: string, updates: any) {
        const idx = fallback.heroSlides.findIndex(s => s.id === id && s.workspaceId === workspaceId);
        if (idx >= 0) {
          fallback.heroSlides[idx] = { ...fallback.heroSlides[idx], ...updates };
        }
        return fallback.heroSlides[idx] || null;
      },
    },

    // ----------------------------------------------------
    // CASINO VENUES & PACKAGES SCOPED CRUD
    // ----------------------------------------------------
    casinoVenues: {
      async findMany() {
        return fallback.casinoVenues;
      },
      async update(id: string, updates: any) {
        const idx = fallback.casinoVenues.findIndex(c => c.id === id && c.workspaceId === workspaceId);
        if (idx >= 0) {
          fallback.casinoVenues[idx] = { ...fallback.casinoVenues[idx], ...updates };
        }
        return fallback.casinoVenues[idx] || null;
      },
    },

    // ----------------------------------------------------
    // CINEMATIC SHOWCASE SCOPED CRUD
    // ----------------------------------------------------
    cinematicShowcase: {
      async get() {
        return fallback.cinematic;
      },
      async update(updates: any) {
        fallback.cinematic = { ...fallback.cinematic, ...updates, updatedAt: new Date() };
        return fallback.cinematic;
      },
    },

    // ----------------------------------------------------
    // GALLERY SCOPED CRUD
    // ----------------------------------------------------
    galleryItems: {
      async findMany() {
        return fallback.galleryItems;
      },
      async insert(item: any) {
        const newItem = { ...item, workspaceId, id: `gal-${Date.now()}` };
        fallback.galleryItems = [newItem, ...fallback.galleryItems];
        return newItem;
      },
      async delete(id: string) {
        fallback.galleryItems = fallback.galleryItems.filter(g => !(g.id === id && g.workspaceId === workspaceId));
        return { success: true, id };
      },
    },
  };
}
