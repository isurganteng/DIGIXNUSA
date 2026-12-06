import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { closePool } from './db.js';

let app: FastifyInstance;
let token: string;

before(async () => {
  app = await buildApp();
});

after(async () => {
  await app.close();
  await closePool();
});

test('health check reports ok', async () => {
  const response = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(response.statusCode, 200);
  const body = response.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.version, '1.2.0');
});

test('login rejects invalid credentials', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email: 'admin@digixnusa.id', password: 'wrong-password' },
  });
  assert.equal(response.statusCode, 401);
  assert.equal(response.json().error, 'UNAUTHORIZED');
});

test('login returns a JWT for the seeded merchant', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email: 'merchant@digixnusa.id', password: 'Merchant#12345' },
  });
  assert.equal(response.statusCode, 200);
  const body = response.json();
  assert.ok(body.token);
  assert.equal(body.user.role, 'MERCHANT');
  token = body.token;
});

test('catalog lists published products', async () => {
  const response = await app.inject({ method: 'GET', url: '/api/v1/catalog/products?limit=5' });
  assert.equal(response.statusCode, 200);
  const body = response.json();
  assert.ok(Array.isArray(body.data));
  assert.equal(body.meta.limit, 5);
});

test('catalog exposes product detail with prices', async () => {
  const list = await app.inject({ method: 'GET', url: '/api/v1/catalog/products?limit=1' });
  const productId = list.json().data[0]?.product_id;
  assert.ok(productId, 'seed data must contain at least one active product');

  const response = await app.inject({ method: 'GET', url: `/api/v1/catalog/products/${productId}` });
  assert.equal(response.statusCode, 200);
  const body = response.json();
  assert.ok(Array.isArray(body.prices));
  assert.ok(body.prices.length > 0);
});

test('catalog market map returns polygon geometry', async () => {
  const response = await app.inject({
    method: 'GET',
    url: '/api/v1/catalog/markets/pasar-digital-nusantara/map',
  });
  assert.equal(response.statusCode, 200);
  const body = response.json();
  const unit = body.floors?.[0]?.units?.[0];
  assert.ok(unit?.geometry, 'expected a kiosk polygon in the demo map');
});

test('merchant endpoints require authentication', async () => {
  const response = await app.inject({ method: 'GET', url: '/api/v1/merchant/stores' });
  assert.equal(response.statusCode, 401);
});

test('merchant sees its own store', async () => {
  const response = await app.inject({
    method: 'GET',
    url: '/api/v1/merchant/stores',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(response.statusCode, 200);
  const body = response.json();
  assert.ok(Array.isArray(body.data));
  assert.ok(body.data.length >= 1);
});

test('merchant cannot access admin endpoints', async () => {
  const response = await app.inject({
    method: 'GET',
    url: '/api/v1/admin/users',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(response.statusCode, 403);
});

test('merchant can read managed stores and routing master data', async () => {
  const headers = { authorization: `Bearer ${token}` };
  const [stores, channels, operators] = await Promise.all([
    app.inject({ method: 'GET', url: '/api/v1/merchant/stores', headers }),
    app.inject({ method: 'GET', url: '/api/v1/merchant/channels', headers }),
    app.inject({ method: 'GET', url: '/api/v1/merchant/operators', headers }),
  ]);

  assert.equal(stores.statusCode, 200);
  assert.ok(stores.json().data.length >= 1);
  assert.equal(channels.statusCode, 200);
  assert.ok(channels.json().data.length >= 1);
  assert.equal(operators.statusCode, 200);
  assert.ok(Array.isArray(operators.json().data));
});

test('upload endpoint requires authentication', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/api/v1/merchant/uploads',
  });
  assert.equal(response.statusCode, 401);
});

test('admin can list reviews and purchase verifications', async () => {
  const login = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email: 'admin@digixnusa.id', password: 'Admin#12345' },
  });
  const adminToken = login.json().token as string;
  const headers = { authorization: `Bearer ${adminToken}` };

  const [reviews, verifications] = await Promise.all([
    app.inject({ method: 'GET', url: '/api/v1/admin/reviews', headers }),
    app.inject({ method: 'GET', url: '/api/v1/admin/purchase-verifications', headers }),
  ]);

  assert.equal(reviews.statusCode, 200);
  assert.ok(reviews.json().data.length >= 2);
  assert.equal(verifications.statusCode, 200);
  assert.ok(verifications.json().data.length >= 3);
});

test('admin can list subscriptions and invoices', async () => {
  const login = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email: 'admin@digixnusa.id', password: 'Admin#12345' },
  });
  const adminToken = login.json().token as string;
  const headers = { authorization: `Bearer ${adminToken}` };

  const [catalogSubs, internetSubs, catalogInvoices, internetInvoices] = await Promise.all([
    app.inject({ method: 'GET', url: '/api/v1/admin/catalog-subscriptions', headers }),
    app.inject({ method: 'GET', url: '/api/v1/admin/internet-subscriptions', headers }),
    app.inject({ method: 'GET', url: '/api/v1/admin/catalog-invoices', headers }),
    app.inject({ method: 'GET', url: '/api/v1/admin/internet-invoices', headers }),
  ]);

  assert.equal(catalogSubs.statusCode, 200);
  assert.ok(catalogSubs.json().data.length >= 1);
  assert.equal(internetSubs.statusCode, 200);
  assert.ok(internetSubs.json().data.length >= 1);
  assert.equal(catalogInvoices.statusCode, 200);
  assert.ok(catalogInvoices.json().data.length >= 1);
  assert.equal(internetInvoices.statusCode, 200);
  assert.ok(internetInvoices.json().data.length >= 1);
});

test('visitor can register, claim a purchase and submit a review', async () => {
  const suffix = Date.now();
  const email = `visitor+${suffix}@example.com`;

  const register = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email,
      password: 'Visitor#12345',
      fullName: 'Visitor Test',
      phoneNumber: '+6281200000123',
      marketingOptIn: true,
    },
  });
  assert.equal(register.statusCode, 200);
  const visitorToken = register.json().token as string;
  assert.ok(visitorToken);

  const visitorHeaders = { authorization: `Bearer ${visitorToken}` };

  const profile = await app.inject({
    method: 'GET',
    url: '/api/v1/visitor/profile',
    headers: visitorHeaders,
  });
  assert.equal(profile.statusCode, 200);
  assert.equal(profile.json().email, email);

  const consent = await app.inject({
    method: 'POST',
    url: '/api/v1/visitor/consents',
    headers: visitorHeaders,
    payload: { channel: 'EMAIL', status: 'GRANTED' },
  });
  assert.equal(consent.statusCode, 200);

  const stores = await app.inject({ method: 'GET', url: '/api/v1/catalog/stores?limit=1' });
  const storeId = stores.json().data[0].store_id as string;
  const channels = await app.inject({ method: 'GET', url: '/api/v1/catalog/channels' });
  const channelId = channels.json().data[0].channel_id as string;

  const claim = await app.inject({
    method: 'POST',
    url: '/api/v1/visitor/purchase-verifications',
    headers: visitorHeaders,
    payload: {
      storeId,
      channelId,
      externalOrderRef: `TEST-${suffix}`,
      proofReference: 'https://example.com/proof.jpg',
    },
  });
  assert.equal(claim.statusCode, 200);
  const verificationId = claim.json().verification_id as string;

  const adminLogin = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email: 'admin@digixnusa.id', password: 'Admin#12345' },
  });
  const adminHeaders = { authorization: `Bearer ${adminLogin.json().token as string}` };

  const verify = await app.inject({
    method: 'PATCH',
    url: `/api/v1/admin/purchase-verifications/${verificationId}`,
    headers: adminHeaders,
    payload: { status: 'VERIFIED' },
  });
  assert.equal(verify.statusCode, 200);

  const review = await app.inject({
    method: 'POST',
    url: '/api/v1/visitor/reviews',
    headers: visitorHeaders,
    payload: {
      verificationId,
      rating: 5,
      reviewText: 'Pelayanan baik dan cepat.',
      target: 'STORE',
    },
  });
  assert.equal(review.statusCode, 200);
  assert.equal(review.json().moderation_status, 'PENDING');

  const duplicate = await app.inject({
    method: 'POST',
    url: '/api/v1/visitor/reviews',
    headers: visitorHeaders,
    payload: { verificationId, rating: 4, target: 'STORE' },
  });
  assert.equal(duplicate.statusCode, 409);
});

test('notifications are queued for visitor activity', async () => {
  const adminLogin = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email: 'admin@digixnusa.id', password: 'Admin#12345' },
  });
  const adminHeaders = { authorization: `Bearer ${adminLogin.json().token as string}` };

  const response = await app.inject({
    method: 'GET',
    url: '/api/v1/admin/notifications?limit=100',
    headers: adminHeaders,
  });
  assert.equal(response.statusCode, 200);
  const rows = response.json().data as Array<{ recipient: string; status: string }>;
  assert.ok(rows.length >= 1);
  assert.ok(rows.some((row) => row.recipient.includes('visitor+')));
});

test('admin dashboard stats summarize catalog data', async () => {
  const login = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email: 'admin@digixnusa.id', password: 'Admin#12345' },
  });
  assert.equal(login.statusCode, 200);
  const adminToken = login.json().token as string;

  const response = await app.inject({
    method: 'GET',
    url: '/api/v1/admin/stats',
    headers: { authorization: `Bearer ${adminToken}` },
  });
  assert.equal(response.statusCode, 200);
  const body = response.json();
  assert.ok(body.users.total >= 3);
  assert.ok(body.stores.total >= 1);
  assert.ok(body.products.total >= 2);
  assert.ok(Array.isArray(body.recentStores));
  assert.ok(Array.isArray(body.recentUsers));
});
