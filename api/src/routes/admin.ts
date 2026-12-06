import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { one, query, withTransaction } from '../db.js';
import { AppError } from '../errors.js';
import { getPagination, uuidPattern, validate } from '../lib/http.js';
import { slugify, uniqueSlug } from '../lib/slug.js';

const userIdParam = z.object({ userId: z.string().regex(uuidPattern) });
const storeIdParam = z.object({ storeId: z.string().regex(uuidPattern) });

const userCreateSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(200),
  fullName: z.string().trim().max(150).nullish(),
  role: z.enum(['ADMIN', 'MERCHANT', 'VISITOR', 'OPERATOR']).default('VISITOR'),
});

const userListQuery = z.object({
  role: z.enum(['ADMIN', 'MERCHANT', 'VISITOR', 'OPERATOR']).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']).optional(),
  q: z.string().trim().max(150).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const userStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']),
});

const merchanteCreateSchema = z.object({
  userId: z.string().regex(uuidPattern),
  merchantName: z.string().trim().min(2).max(150),
  phoneNumber: z
    .string()
    .regex(/^\+[1-9][0-9]{7,14}$/)
    .nullish(),
  identityStatus: z.enum(['PENDING', 'VERIFIED', 'REJECTED']).default('PENDING'),
});

const storeCreateSchema = z.object({
  marketId: z.string().regex(uuidPattern),
  unitId: z.string().regex(uuidPattern).nullish(),
  storeName: z.string().trim().min(2).max(150),
  slug: z.string().trim().min(2).max(160).optional(),
  description: z.string().max(5000).nullish(),
  status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE', 'SUSPENDED', 'ARCHIVED']).default('DRAFT'),
  merchantId: z.string().regex(uuidPattern).nullish(),
});

const storeListQuery = z.object({
  status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE', 'SUSPENDED', 'ARCHIVED']).optional(),
  q: z.string().trim().max(150).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const reviewIdParam = z.object({ reviewId: z.string().regex(uuidPattern) });
const verificationIdParam = z.object({ verificationId: z.string().regex(uuidPattern) });

const moderationSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  notes: z.string().trim().max(2000).nullish(),
});

const reviewListQuery = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
  q: z.string().trim().max(150).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
});

const verificationListQuery = z.object({
  status: z.enum(['PENDING', 'VERIFIED', 'REJECTED']).optional(),
  q: z.string().trim().max(150).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
});

const verificationActionSchema = z.object({
  status: z.enum(['VERIFIED', 'REJECTED']),
});

export async function adminRoutes(app: FastifyInstance): Promise<void> {
  const guard = { preHandler: [app.requireRole('ADMIN')] };

  // -------------------------------------------------------------------------
  // Dashboard summary
  // -------------------------------------------------------------------------
  app.get(
    '/admin/stats',
    { ...guard, schema: { tags: ['admin'], summary: 'Dashboard counters and recent activity' } },
    async () => {
      const counts = await one<Record<string, string>>(
        `SELECT
            (SELECT count(*) FROM users WHERE deleted_at IS NULL)                          AS users_total,
            (SELECT count(*) FROM users WHERE deleted_at IS NULL AND role = 'ADMIN')       AS users_admins,
            (SELECT count(*) FROM users WHERE deleted_at IS NULL AND role = 'MERCHANT')    AS users_merchants,
            (SELECT count(*) FROM users WHERE deleted_at IS NULL AND role = 'VISITOR')     AS users_visitors,
            (SELECT count(*) FROM users WHERE deleted_at IS NULL AND role = 'OPERATOR')    AS users_operators,
            (SELECT count(*) FROM stores WHERE deleted_at IS NULL)                          AS stores_total,
            (SELECT count(*) FROM stores WHERE deleted_at IS NULL AND status = 'ACTIVE')    AS stores_active,
            (SELECT count(*) FROM stores WHERE deleted_at IS NULL AND status = 'DRAFT')     AS stores_draft,
            (SELECT count(*) FROM stores WHERE deleted_at IS NULL AND status = 'SUSPENDED') AS stores_suspended,
            (SELECT count(*) FROM products WHERE deleted_at IS NULL)                        AS products_total,
            (SELECT count(*) FROM products WHERE deleted_at IS NULL AND status = 'ACTIVE')  AS products_active,
            (SELECT count(*) FROM markets WHERE deleted_at IS NULL)                         AS markets_total,
            (SELECT count(*) FROM markets WHERE deleted_at IS NULL AND status = 'ACTIVE')   AS markets_active,
            (SELECT count(*) FROM merchants)                                                AS merchants_total,
            (SELECT count(*) FROM merchants WHERE identity_status = 'VERIFIED')             AS merchants_verified,
            (SELECT count(*) FROM merchants WHERE identity_status = 'PENDING')              AS merchants_pending,
            (SELECT count(*) FROM reviews WHERE moderation_status = 'PENDING')              AS reviews_pending,
            (SELECT count(*) FROM reviews WHERE moderation_status = 'APPROVED')             AS reviews_approved,
            (SELECT count(*) FROM purchase_verifications WHERE verification_status = 'PENDING') AS verifications_pending,
            (SELECT count(*) FROM purchase_verifications WHERE verification_status = 'VERIFIED') AS verifications_verified,
            (SELECT count(*) FROM store_subscriptions WHERE status = 'ACTIVE')              AS catalog_subscriptions_active,
            (SELECT count(*) FROM store_internet_subscriptions WHERE status = 'ACTIVE')     AS internet_subscriptions_active`,
      );

      const recentStores = await query(
        `SELECT s.store_id, s.store_name, s.slug, s.status, s.created_at,
                m.name AS market_name, u.unit_code,
                (SELECT count(*) FROM products p
                  WHERE p.store_id = s.store_id AND p.deleted_at IS NULL) AS product_count
           FROM stores s
           JOIN markets m ON m.market_id = s.market_id
           LEFT JOIN market_units u ON u.unit_id = s.unit_id
          WHERE s.deleted_at IS NULL
          ORDER BY s.created_at DESC
          LIMIT 5`,
      );

      const recentUsers = await query(
        `SELECT user_id, email, full_name, role, status, created_at
           FROM users
          WHERE deleted_at IS NULL
          ORDER BY created_at DESC
          LIMIT 5`,
      );

      const n = (key: string) => Number(counts?.[key] ?? 0);
      return {
        users: {
          total: n('users_total'),
          admins: n('users_admins'),
          merchants: n('users_merchants'),
          visitors: n('users_visitors'),
          operators: n('users_operators'),
        },
        stores: {
          total: n('stores_total'),
          active: n('stores_active'),
          draft: n('stores_draft'),
          suspended: n('stores_suspended'),
        },
        products: { total: n('products_total'), active: n('products_active') },
        markets: { total: n('markets_total'), active: n('markets_active') },
        merchants: {
          total: n('merchants_total'),
          verified: n('merchants_verified'),
          pending: n('merchants_pending'),
        },
        reviews: {
          pending: n('reviews_pending'),
          approved: n('reviews_approved'),
        },
        verifications: {
          pending: n('verifications_pending'),
          verified: n('verifications_verified'),
        },
        subscriptions: {
          catalogActive: n('catalog_subscriptions_active'),
          internetActive: n('internet_subscriptions_active'),
        },
        recentStores: recentStores.rows,
        recentUsers: recentUsers.rows,
      };
    },
  );


  // -------------------------------------------------------------------------
  // Review moderation
  // -------------------------------------------------------------------------
  app.get(
    '/admin/reviews',
    { ...guard, schema: { tags: ['admin'], summary: 'List reviews for moderation' } },
    async (request) => {
      const filters = validate(reviewListQuery, request.query);
      const { limit, offset, page } = getPagination(filters);

      const params: unknown[] = [];
      const conditions: string[] = ['1 = 1'];
      if (filters.status) {
        params.push(filters.status);
        conditions.push(`r.moderation_status = $${params.length}`);
      }
      if (filters.q) {
        params.push(`%${filters.q}%`);
        conditions.push(
          `(r.review_text ILIKE $${params.length}
            OR u.email ILIKE $${params.length}
            OR u.full_name ILIKE $${params.length}
            OR s.store_name ILIKE $${params.length}
            OR p.product_name ILIKE $${params.length})`,
        );
      }

      params.push(limit, offset);
      const result = await query(
        `SELECT r.review_id, r.rating, r.review_text, r.moderation_status,
                r.moderation_notes, r.moderated_at, r.published_at, r.created_at,
                r.user_id, u.email, u.full_name,
                r.store_id, s.store_name, s.slug AS store_slug,
                r.product_id, p.product_name,
                r.verification_id, pv.verification_status,
                count(*) OVER() AS total_count
           FROM reviews r
           JOIN users u ON u.user_id = r.user_id
           JOIN purchase_verifications pv ON pv.verification_id = r.verification_id
           LEFT JOIN stores s ON s.store_id = r.store_id
           LEFT JOIN products p ON p.product_id = r.product_id
          WHERE ${conditions.join(' AND ')}
          ORDER BY CASE WHEN r.moderation_status = 'PENDING' THEN 0 ELSE 1 END,
                   r.created_at DESC
          LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      );

      const total = result.rows[0]?.total_count ? Number(result.rows[0].total_count) : 0;
      return {
        data: result.rows.map(({ total_count: _ignored, ...row }) => row),
        meta: { page, limit, total },
      };
    },
  );

  app.patch(
    '/admin/reviews/:reviewId/moderate',
    { ...guard, schema: { tags: ['admin'], summary: 'Approve or reject a review' } },
    async (request) => {
      const { reviewId } = validate(reviewIdParam, request.params);
      const body = validate(moderationSchema, request.body);

      const updated = await one(
        `UPDATE reviews
            SET moderation_status = $1,
                moderation_notes = $2,
                moderated_by = $3,
                moderated_at = now(),
                updated_at = now()
          WHERE review_id = $4
          RETURNING review_id, rating, moderation_status, moderation_notes,
                    moderated_by, moderated_at, published_at`,
        [body.status, body.notes ?? null, request.user.sub, reviewId],
      );
      if (!updated) throw AppError.notFound('Review not found');
      return updated;
    },
  );

  // -------------------------------------------------------------------------
  // Purchase verification
  // -------------------------------------------------------------------------
  app.get(
    '/admin/purchase-verifications',
    { ...guard, schema: { tags: ['admin'], summary: 'List purchase verifications' } },
    async (request) => {
      const filters = validate(verificationListQuery, request.query);
      const { limit, offset, page } = getPagination(filters);

      const params: unknown[] = [];
      const conditions: string[] = ['1 = 1'];
      if (filters.status) {
        params.push(filters.status);
        conditions.push(`pv.verification_status = $${params.length}`);
      }
      if (filters.q) {
        params.push(`%${filters.q}%`);
        conditions.push(
          `(pv.external_order_ref ILIKE $${params.length}
            OR u.email ILIKE $${params.length}
            OR u.full_name ILIKE $${params.length}
            OR s.store_name ILIKE $${params.length}
            OR p.product_name ILIKE $${params.length})`,
        );
      }

      params.push(limit, offset);
      const result = await query(
        `SELECT pv.verification_id, pv.external_order_ref, pv.verification_method,
                pv.proof_reference, pv.verification_status, pv.verified_at,
                pv.created_at,
                u.user_id, u.email, u.full_name,
                s.store_id, s.store_name, s.slug AS store_slug,
                p.product_id, p.product_name,
                oc.channel_name, oc.channel_type,
                v.email AS verified_by_email,
                count(*) OVER() AS total_count
           FROM purchase_verifications pv
           JOIN users u ON u.user_id = pv.user_id
           JOIN stores s ON s.store_id = pv.store_id
           JOIN ordering_channels oc ON oc.channel_id = pv.channel_id
           LEFT JOIN products p ON p.product_id = pv.product_id
           LEFT JOIN users v ON v.user_id = pv.verified_by
          WHERE ${conditions.join(' AND ')}
          ORDER BY CASE WHEN pv.verification_status = 'PENDING' THEN 0 ELSE 1 END,
                   pv.created_at DESC
          LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      );

      const total = result.rows[0]?.total_count ? Number(result.rows[0].total_count) : 0;
      return {
        data: result.rows.map(({ total_count: _ignored, ...row }) => row),
        meta: { page, limit, total },
      };
    },
  );

  app.patch(
    '/admin/purchase-verifications/:verificationId',
    { ...guard, schema: { tags: ['admin'], summary: 'Verify or reject a purchase proof' } },
    async (request) => {
      const { verificationId } = validate(verificationIdParam, request.params);
      const body = validate(verificationActionSchema, request.body);

      const updated = await one(
        `UPDATE purchase_verifications
            SET verification_status = $1,
                verified_by = $2,
                verified_at = now(),
                updated_at = now()
          WHERE verification_id = $3
          RETURNING verification_id, verification_status, verified_by, verified_at`,
        [body.status, request.user.sub, verificationId],
      );
      if (!updated) throw AppError.notFound('Purchase verification not found');
      return updated;
    },
  );

  // -------------------------------------------------------------------------
  // Users
  // -------------------------------------------------------------------------
  app.get(
    '/admin/users',
    { ...guard, schema: { tags: ['admin'], summary: 'List users' } },
    async (request) => {
      const filters = validate(userListQuery, request.query);
      const { limit, offset, page } = getPagination(filters);

      const params: unknown[] = [];
      const conditions: string[] = ['deleted_at IS NULL'];
      if (filters.role) {
        params.push(filters.role);
        conditions.push(`role = $${params.length}`);
      }
      if (filters.status) {
        params.push(filters.status);
        conditions.push(`status = $${params.length}`);
      }
      if (filters.q) {
        params.push(`%${filters.q}%`);
        conditions.push(`(email ILIKE $${params.length} OR full_name ILIKE $${params.length})`);
      }

      params.push(limit, offset);
      const result = await query(
        `SELECT user_id, email, full_name, role, status, email_verified_at,
                created_at, count(*) OVER() AS total_count
           FROM users
          WHERE ${conditions.join(' AND ')}
          ORDER BY created_at DESC
          LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      );

      const total = result.rows[0]?.total_count ? Number(result.rows[0].total_count) : 0;
      return {
        data: result.rows.map(({ total_count: _ignored, ...row }) => row),
        meta: { page, limit, total },
      };
    },
  );

  app.post(
    '/admin/users',
    { ...guard, schema: { tags: ['admin'], summary: 'Create a user' } },
    async (request) => {
      const body = validate(userCreateSchema, request.body);
      const created = await one(
        `INSERT INTO users (email, password_hash, full_name, role, status)
         VALUES ($1, crypt($2, gen_salt('bf')), $3, $4, 'ACTIVE')
         RETURNING user_id, email, full_name, role, status, created_at`,
        [body.email, body.password, body.fullName ?? null, body.role],
      );
      return created;
    },
  );

  app.patch(
    '/admin/users/:userId/status',
    { ...guard, schema: { tags: ['admin'], summary: 'Change a user status' } },
    async (request) => {
      const { userId } = validate(userIdParam, request.params);
      const body = validate(userStatusSchema, request.body);
      const updated = await one(
        `UPDATE users SET status = $1, updated_at = now()
          WHERE user_id = $2 AND deleted_at IS NULL
          RETURNING user_id, email, full_name, role, status, updated_at`,
        [body.status, userId],
      );
      if (!updated) throw AppError.notFound('User not found');
      return updated;
    },
  );

  // -------------------------------------------------------------------------
  // Merchants
  // -------------------------------------------------------------------------
  app.get(
    '/admin/merchants',
    { ...guard, schema: { tags: ['admin'], summary: 'List merchant profiles' } },
    async () => {
      const result = await query(
        `SELECT me.merchant_id, me.user_id, me.merchant_name, me.phone_number,
                me.identity_status, me.status, u.email, u.full_name,
                (SELECT count(*) FROM store_merchants sm
                  WHERE sm.merchant_id = me.merchant_id AND sm.end_at IS NULL) AS store_count
           FROM merchants me
           JOIN users u ON u.user_id = me.user_id
          ORDER BY me.merchant_name`,
      );
      return { data: result.rows };
    },
  );

  app.post(
    '/admin/merchants',
    { ...guard, schema: { tags: ['admin'], summary: 'Create a merchant profile for a user' } },
    async (request) => {
      const body = validate(merchanteCreateSchema, request.body);
      const created = await one(
        `INSERT INTO merchants (user_id, merchant_name, phone_number, identity_status, status)
         VALUES ($1, $2, $3, $4, 'ACTIVE')
         RETURNING *`,
        [body.userId, body.merchantName, body.phoneNumber ?? null, body.identityStatus],
      );
      return created;
    },
  );

  // -------------------------------------------------------------------------
  // Stores
  // -------------------------------------------------------------------------
  app.get(
    '/admin/stores',
    { ...guard, schema: { tags: ['admin'], summary: 'List stores with subscription state' } },
    async (request) => {
      const filters = validate(storeListQuery, request.query);
      const { limit, offset, page } = getPagination(filters);

      const params: unknown[] = [];
      const conditions: string[] = ['s.deleted_at IS NULL'];
      if (filters.status) {
        params.push(filters.status);
        conditions.push(`s.status = $${params.length}`);
      }
      if (filters.q) {
        params.push(`%${filters.q}%`);
        conditions.push(`s.store_name ILIKE $${params.length}`);
      }

      params.push(limit, offset);
      const result = await query(
        `SELECT s.store_id, s.store_name, s.slug, s.status, s.market_id,
                m.name AS market_name, u.unit_code, s.created_at, s.published_at,
                (SELECT count(*) FROM products p
                  WHERE p.store_id = s.store_id AND p.deleted_at IS NULL) AS product_count,
                (SELECT ss.status FROM store_subscriptions ss
                  WHERE ss.store_id = s.store_id
                  ORDER BY ss.start_at DESC LIMIT 1) AS subscription_status,
                count(*) OVER() AS total_count
           FROM stores s
           JOIN markets m ON m.market_id = s.market_id
           LEFT JOIN market_units u ON u.unit_id = s.unit_id
          WHERE ${conditions.join(' AND ')}
          ORDER BY s.created_at DESC
          LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      );

      const total = result.rows[0]?.total_count ? Number(result.rows[0].total_count) : 0;
      return {
        data: result.rows.map(({ total_count: _ignored, ...row }) => row),
        meta: { page, limit, total },
      };
    },
  );

  app.post(
    '/admin/stores',
    { ...guard, schema: { tags: ['admin'], summary: 'Create a store and optionally assign a merchant' } },
    async (request) => {
      const body = validate(storeCreateSchema, request.body);
      const baseSlug = slugify(body.slug ?? body.storeName);

      const storeId = await withTransaction(async (client) => {
        let created: { store_id: string } | null = null;
        for (let attempt = 0; attempt < 20; attempt += 1) {
          const candidate = uniqueSlug(baseSlug, attempt);
          try {
            const inserted = await client.query<{ store_id: string }>(
              `INSERT INTO stores
                  (market_id, unit_id, store_name, slug, description, status, published_at)
               VALUES ($1, $2, $3, $4, $5, $6,
                       CASE WHEN $6 = 'ACTIVE' THEN now() ELSE NULL END)
               RETURNING store_id`,
              [
                body.marketId,
                body.unitId ?? null,
                body.storeName,
                candidate,
                body.description ?? null,
                body.status,
              ],
            );
            created = inserted.rows[0]!;
            break;
          } catch (error) {
            if ((error as { code?: string }).code === '23505') continue;
            throw error;
          }
        }
        if (!created) throw AppError.conflict('Could not allocate a unique store slug');

        if (body.merchantId) {
          await client.query(
            `INSERT INTO store_merchants (store_id, merchant_id, role, is_primary)
             VALUES ($1, $2, 'OWNER', TRUE)`,
            [created.store_id, body.merchantId],
          );
        }
        return created.store_id;
      });

      const store = await one(
        `SELECT s.*, m.name AS market_name, u.unit_code
           FROM stores s
           JOIN markets m ON m.market_id = s.market_id
           LEFT JOIN market_units u ON u.unit_id = s.unit_id
          WHERE s.store_id = $1`,
        [storeId],
      );
      return store;
    },
  );

  app.patch(
    '/admin/stores/:storeId/status',
    { ...guard, schema: { tags: ['admin'], summary: 'Change a store status' } },
    async (request) => {
      const { storeId } = validate(storeIdParam, request.params);
      const body = validate(
        z.object({ status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE', 'SUSPENDED', 'ARCHIVED']) }),
        request.body,
      );
      const updated = await one(
        `UPDATE stores
            SET status = $1,
                published_at = CASE WHEN $1 = 'ACTIVE' THEN COALESCE(published_at, now())
                                    ELSE published_at END,
                updated_at = now()
          WHERE store_id = $2 AND deleted_at IS NULL
          RETURNING *`,
        [body.status, storeId],
      );
      if (!updated) throw AppError.notFound('Store not found');
      return updated;
    },
  );
}
