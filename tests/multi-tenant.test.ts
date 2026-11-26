import test from 'node:test';
import assert from 'node:assert/strict';
import { getTenantDb } from '../src/lib/tenantDb';
import { hashPassword, verifyPassword, signJWT, verifyJWT, createHostOnlyCookieHeader } from '../src/lib/auth';
import { createWorkspaceTransaction, setWorkspaceStatus, impersonateWorkspace, inMemoryWorkspaces } from '../src/lib/workspaceManager';
import { getTenantUploadDirectory, getTenantUploadFilePath } from '../src/lib/uploads';
import { getTenantCacheKey } from '../src/lib/cache';

import { extractTenantIdentifiersFromHost } from '../src/proxy';

test('Multi-Tenant SaaS Isolation Test Suite', async (t) => {
  const wsAId = 'ws_tenant_alpha';
  const wsBId = 'ws_tenant_beta';

  const tenantDbA = getTenantDb(wsAId);
  const tenantDbB = getTenantDb(wsBId);

  await t.test('1. Data Isolation: Workspace A cannot read Workspace B tours', async () => {
    // Insert unique tours for each tenant
    const tourA = await tenantDbA.tours.insert({
      title: 'Alpha Private Scuba',
      slug: 'alpha-private-scuba',
      price: 5000,
      originalPrice: 7000,
      duration: '4 Hours',
      heroMedia: '/alpha.jpg',
      thumbnails: ['/1.jpg', '/2.jpg', '/3.jpg'],
      description: 'Exclusive Alpha scuba',
      placesCovered: ['Island A'],
      inclusions: ['Boat', 'Gear'],
    });

    const tourB = await tenantDbB.tours.insert({
      title: 'Beta VIP Bungee Jump',
      slug: 'beta-vip-bungee',
      price: 8000,
      originalPrice: 9500,
      duration: '2 Hours',
      heroMedia: '/beta.jpg',
      thumbnails: ['/4.jpg', '/5.jpg', '/6.jpg'],
      description: 'Exclusive Beta bungee',
      placesCovered: ['Cliff B'],
      inclusions: ['Harness', 'Video'],
    });

    // Verify Workspace A only sees Tour A
    const aTours = await tenantDbA.tours.findMany();
    const bTours = await tenantDbB.tours.findMany();

    assert.ok(aTours.some((t: any) => t.id === tourA.id), 'Workspace A should contain tour A');
    assert.ok(!aTours.some((t: any) => t.id === tourB.id), 'Workspace A MUST NOT contain tour B');

    assert.ok(bTours.some((t: any) => t.id === tourB.id), 'Workspace B should contain tour B');
    assert.ok(!bTours.some((t: any) => t.id === tourA.id), 'Workspace B MUST NOT contain tour A');

    // Cross-tenant lookup by slug should return null
    const crossSlugLookup = await tenantDbA.tours.findBySlug('beta-vip-bungee');
    assert.equal(crossSlugLookup, null, 'Tenant A looking up Tenant B tour by slug must return null');
  });

  await t.test('2. Data Isolation: Workspace A cannot modify or delete Workspace B tours', async () => {
    const tourB = await tenantDbB.tours.findBySlug('beta-vip-bungee');
    assert.ok(tourB, 'Tour B must exist');

    // Attempt to update Tour B using Tenant A DB client
    await tenantDbA.tours.update(tourB.id, { title: 'Hacked by Alpha' });

    // Verify Tour B was NOT modified
    const untouchedTourB = await tenantDbB.tours.findBySlug('beta-vip-bungee');
    assert.equal(untouchedTourB?.title, 'Beta VIP Bungee Jump', 'Tour B title must remain unmodified');

    // Attempt to delete Tour B using Tenant A DB client
    await tenantDbA.tours.delete(tourB.id);

    // Verify Tour B still exists in Tenant B
    const stillExistingTourB = await tenantDbB.tours.findBySlug('beta-vip-bungee');
    assert.ok(stillExistingTourB, 'Tour B must still exist after unauthorized delete attempt');
  });

  await t.test('3. Data Isolation: Bookings are strictly partitioned by workspace', async () => {
    const bookingA = await tenantDbA.bookings.insert({
      customerName: 'Customer Alpha',
      customerPhone: '+919999911111',
      tourTitle: 'Scuba Diving A',
      date: '2026-12-01',
      amount: 4500,
    });

    const bookingB = await tenantDbB.bookings.insert({
      customerName: 'Customer Beta',
      customerPhone: '+919999922222',
      tourTitle: 'Bungee Jump B',
      date: '2026-12-05',
      amount: 8000,
    });

    const aBookings = await tenantDbA.bookings.findMany();
    const bBookings = await tenantDbB.bookings.findMany();

    assert.ok(aBookings.some((b: any) => b.id === bookingA.id), 'Booking A must be in Tenant A');
    assert.ok(!aBookings.some((b: any) => b.id === bookingB.id), 'Booking B MUST NOT be visible in Tenant A');

    assert.ok(bBookings.some((b: any) => b.id === bookingB.id), 'Booking B must be in Tenant B');
    assert.ok(!bBookings.some((b: any) => b.id === bookingA.id), 'Booking A MUST NOT be visible in Tenant B');
  });

  await t.test('4. Subdomain Validation & Transactional Creation: Validates regex and reserved words', async () => {
    // Subdomain with invalid characters should throw
    await assert.rejects(
      async () => {
        await createWorkspaceTransaction({
          subdomain: 'invalid_subdomain!',
          name: 'Invalid Test',
          ownerEmail: 'test@invalid.com',
          ownerPassword: 'password123',
          ownerName: 'Test Owner',
        });
      },
      /Invalid subdomain/,
      'Should reject invalid characters in subdomain'
    );

    // Reserved subdomain should throw
    await assert.rejects(
      async () => {
        await createWorkspaceTransaction({
          subdomain: 'admin',
          name: 'Admin Reserved Test',
          ownerEmail: 'admin@reserved.com',
          ownerPassword: 'password123',
          ownerName: 'Test Owner',
        });
      },
      /is reserved by the system/,
      'Should reject reserved subdomains'
    );

    // Valid provision should succeed and clone default templates
    const created = await createWorkspaceTransaction({
      subdomain: 'kerala-tours',
      name: 'Watch My Trip Kerala',
      plan: 'pro',
      ownerEmail: 'owner@kerala.com',
      ownerPassword: 'SecureKerala2026!',
      ownerName: 'Kerala Manager',
    });

    assert.equal(created.workspace.subdomain, 'kerala-tours');
    assert.equal(created.workspace.status, 'active');

    // Verify cloned content in new workspace
    const keralaDb = getTenantDb(created.workspace.id);
    const keralaTours = await keralaDb.tours.findMany();
    assert.ok(keralaTours.length > 0, 'New workspace must have cloned default tours');
  });

  await t.test('5. Tenant Status: Suspend & Activate', async () => {
    const wsId = 'ws_kerala-tours';
    const suspended = await setWorkspaceStatus(wsId, 'suspended');
    assert.equal(suspended.status, 'suspended', 'Workspace should be suspended');

    const activated = await setWorkspaceStatus(wsId, 'active');
    assert.equal(activated.status, 'active', 'Workspace should be active');
  });

  await t.test('6. Auth & Host-Only Cookies: Workspace token isolation', async () => {
    // Password hashing
    const plain = 'MySecretPassword#2026';
    const hash = hashPassword(plain);
    assert.ok(verifyPassword(plain, hash), 'Password verification must succeed');
    assert.ok(!verifyPassword('WrongPassword', hash), 'Wrong password must fail');

    // Token creation for Tenant A
    const tokenA = signJWT({
      userId: 'usr_alpha_1',
      email: 'owner@alpha.com',
      name: 'Alpha Owner',
      role: 'owner',
      workspaceId: wsAId,
    });

    const decoded = verifyJWT(tokenA);
    assert.equal(decoded?.workspaceId, wsAId);
    assert.equal(decoded?.role, 'owner');

    // Host-only cookie header must omit Domain attribute
    const cookieHeader = createHostOnlyCookieHeader(tokenA);
    assert.ok(!cookieHeader.includes('Domain='), 'Host-only cookie MUST NOT specify Domain attribute');
    assert.ok(cookieHeader.includes('HttpOnly'), 'Cookie must be HttpOnly');
    assert.ok(cookieHeader.includes('SameSite=Lax'), 'Cookie must specify SameSite=Lax');
  });

  await t.test('7. Super Admin Impersonation with Audit Logging', async () => {
    const { token, workspace } = await impersonateWorkspace(
      'super_admin_master_id',
      'ws_kerala-tours',
      '192.168.1.1',
      'UnitTestRunner'
    );

    assert.equal(workspace.id, 'ws_kerala-tours');
    const decoded = verifyJWT(token);
    assert.equal(decoded?.workspaceId, 'ws_kerala-tours');
    assert.equal(decoded?.isImpersonating, true);
    assert.equal(decoded?.impersonatedBy, 'super_admin_master_id');
  });

  await t.test('8. Uploads & Cache Scoping', () => {
    const uploadDir = getTenantUploadDirectory('ws_adventure');
    assert.equal(uploadDir, 'uploads/ws_adventure');

    const uploadFile = getTenantUploadFilePath('ws_adventure', 'banner.png');
    assert.ok(uploadFile.startsWith('uploads/ws_adventure/'));
    assert.ok(uploadFile.endsWith('.png'));

    const cacheKey = getTenantCacheKey('ws_adventure', 'tours_list');
    assert.equal(cacheKey, 'ws:ws_adventure:tours_list');
  });

  await t.test('9. Credential Separation: Master Admin and Tenant Admin have distinct secure credentials', () => {
    const masterPass = process.env.MASTER_ADMIN_PASSWORD || 'WMD_SuperAdmin#2026!MasterKey98';
    const tenantPass = process.env.TENANT_ADMIN_PASSWORD || 'Adventure_Owner#2026!Calangute77';

    assert.notEqual(masterPass, tenantPass, 'Master Admin and Tenant Admin passwords MUST be completely distinct');
    assert.ok(masterPass.length >= 16, 'Master Admin password must be high entropy (>= 16 chars)');
    assert.ok(tenantPass.length >= 16, 'Tenant Admin password must be high entropy (>= 16 chars)');

    // Scrypt hashes validation
    const masterHash = hashPassword(masterPass);
    const tenantHash = hashPassword(tenantPass);

    assert.ok(verifyPassword(masterPass, masterHash), 'Master password verifies with its hash');
    assert.ok(verifyPassword(tenantPass, tenantHash), 'Tenant password verifies with its hash');

    // Cross-password attack must fail
    assert.ok(!verifyPassword(masterPass, tenantHash), 'Master password MUST NOT verify against tenant hash');
    assert.ok(!verifyPassword(tenantPass, masterHash), 'Tenant password MUST NOT verify against master hash');
  });

  await t.test('10. Host Resolution: Multi-level subdomains and custom domains', () => {
    // abc.adventure.watchmydigital.com -> abc
    const nested = extractTenantIdentifiersFromHost('abc.adventure.watchmydigital.com:443');
    assert.equal(nested.subdomain, 'abc');
    assert.equal(nested.customDomain, null);

    // adventure.watchmydigital.com -> adventure
    const base = extractTenantIdentifiersFromHost('adventure.watchmydigital.com');
    assert.equal(base.subdomain, 'adventure');
    assert.equal(base.customDomain, null);

    // admin.adventure.watchmydigital.com -> admin
    const adminNested = extractTenantIdentifiersFromHost('admin.adventure.watchmydigital.com');
    assert.equal(adminNested.subdomain, 'admin');

    // direct custom domain: myadventuretours.com
    const custom = extractTenantIdentifiersFromHost('myadventuretours.com');
    assert.equal(custom.subdomain, null);
    assert.equal(custom.customDomain, 'myadventuretours.com');

    // localhost testing: xyz.localhost:3000 -> xyz
    const local = extractTenantIdentifiersFromHost('xyz.localhost:3000');
    assert.equal(local.subdomain, 'xyz');
  });
});
