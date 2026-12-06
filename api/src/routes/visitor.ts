import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { one, query, withTransaction } from '../db.js';
import { AppError } from '../errors.js';
import { getPagination, uuidPattern, validate } from '../lib/http.js';
import { enqueueNotification, notificationTemplates } from '../lib/notifications.js';

const e164 = /^\+[1-9][0-9]{7,14}$/;

const profileUpdateSchema = z
  .object({
    fullName: z.string().trim().min(2).max(150).optional(),
    phoneNumber: z.string().regex(e164, 'Gunakan format E.164').nullish(),
    displayName: z.string().trim().max(120).nullish(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Minimal satu field harus diisi.',
  });

const consentSchema = z.object({
  channel: z.enum(['WHATSAPP', 'EMAIL', 'SMS']),
  status: z.enum(['GRANTED', 'REVOKED']),
  source: z.string().trim().max(50).optional(),
  textVersion: z.string().trim().max(30).optional(),
});

const claimSchema = z
  .object({
    storeId: z.string().regex(uuidPattern),
    productId: z.string().regex(uuidPattern).nullish(),
    channelId: z.string().regex(uuidPattern),
    externalOrderRef: z.string().trim().max(120).nullish(),
    proofReference: z.string().trim().max(1000).nullish(),
  })
  .refine(
    (value) =>
      (value.externalOrderRef && value.externalOrderRef.length > 0) ||
      (value.proofReference && value.proofReference.length > 0),
    { message: 'Isi nomor pesanan atau unggah bukti pembelian.' },
  );

const reviewSchema = z.object({
  verificationId: z.string().regex(uuidPattern),
  rating: z.number().int().min(1).max(5),
  reviewText: z.string().trim().max(5000).nullish(),
  target: z.enum(['STORE', 'PRODUCT']).default('STORE'),
});

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export async function visitorRoutes(app: FastifyInstance): Promise<void> {
  const guard = { preHandler: [app.requireRole('VISITOR', 'ADMIN')] };

  // -------------------------------------------------------------------------
  // Profile
  // -------------------------------------------------------------------------
  app.get(
    '/visitor/profile',
    { ...guard, schema: { tags: ['visitor'], summary: 'Visitor profile and contact data' } },
    async (request) => {
      const profile = await one(
        `SELECT u.user_id, u.email, u.full_name, u.role, u.status, u.created_at,
                vp.phone_number, vp.phone_verified_at, vp.display_name
           FROM users u
           LEFT JOIN visitor_profiles vp ON vp.user_id = u.user_id
          WHERE u.user_id = $1 AND u.deleted_at IS NULL`,
        [request.user.sub],
      );
      if (!profile) throw AppError.notFound('Profil tidak ditemukan.');
      return profile;
    },
  );

  app.patch(
    '/visitor/profile',
    { ...guard, schema: { tags: ['visitor'], summary: 'Update visitor profile' } },
    async (request) => {
      const body = validate(profileUpdateSchema, request.body);
      const userId = request.user.sub;

      await withTransaction(async (client) => {
        if (body.fullName !== undefined) {
          await client.query(
            `UPDATE users SET full_name = $1, updated_at = now() WHERE user_id = $2`,
            [body.fullName, userId],
          );
        }

        await client.query(
          `INSERT INTO visitor_profiles (user_id) VALUES ($1)
           ON CONFLICT (user_id) DO NOTHING`,
          [userId],
        );

        if (body.phoneNumber !== undefined) {
          await client.query(
            `UPDATE visitor_profiles SET phone_number = $1, updated_at = now()
              WHERE user_id = $2`,
            [body.phoneNumber, userId],
          );
        }
        if (body.displayName !== undefined) {
          await client.query(
            `UPDATE visitor_profiles SET display_name = $1, updated_at = now()
              WHERE user_id = $2`,
            [body.displayName, userId],
          );
        }
      });

      return one(
        `SELECT u.user_id, u.email, u.full_name, vp.phone_number, vp.display_name,
                vp.phone_verified_at
           FROM users u
           LEFT JOIN visitor_profiles vp ON vp.user_id = u.user_id
          WHERE u.user_id = $1`,
        [userId],
      );
    },
  );

  // -------------------------------------------------------------------------
  // Marketing consent
  // -------------------------------------------------------------------------
  app.get(
    '/visitor/consents',
    { ...guard, schema: { tags: ['visitor'], summary: 'Consent history per channel' } },
    async (request) => {
      const result = await query(
        `SELECT consent_id, channel, consent_status, consent_text_version,
                consented_at, revoked_at, source
           FROM marketing_consents
          WHERE user_id = $1
          ORDER BY consented_at DESC`,
        [request.user.sub],
      );
      return { data: result.rows };
    },
  );

  app.post(
    '/visitor/consents',
    { ...guard, schema: { tags: ['visitor'], summary: 'Grant or revoke marketing consent' } },
    async (request) => {
      const body = validate(consentSchema, request.body);
      const created = await one(
        `INSERT INTO marketing_consents
            (user_id, channel, consent_status, consent_text_version, revoked_at, source)
         VALUES ($1, $2, $3, $4,
                 CASE WHEN $5 THEN now() ELSE NULL END,
                 $6)
         RETURNING consent_id, channel, consent_status, consent_text_version,
                   consented_at, revoked_at, source`,
        [
          request.user.sub,
          body.channel,
          body.status,
          body.textVersion ?? '2026-12-v1',
          body.status === 'REVOKED',
          body.source ?? 'account',
        ],
      );
      return created;
    },
  );

  // -------------------------------------------------------------------------
  // Purchase claims
  // -------------------------------------------------------------------------
  app.get(
    '/visitor/purchase-verifications',
    { ...guard, schema: { tags: ['visitor'], summary: 'Visitor purchase claims' } },
    async (request) => {
      const filters = validate(listQuery, request.query);
      const { limit, offset, page } = getPagination(filters);

      const result = await query(
        `SELECT pv.verification_id, pv.external_order_ref, pv.verification_method,
                pv.proof_reference, pv.verification_status, pv.verified_at,
                pv.created_at,
                s.store_id, s.store_name, s.slug AS store_slug,
                p.product_id, p.product_name,
                oc.channel_name, oc.channel_type,
                (SELECT r.review_id FROM reviews r
                  WHERE r.verification_id = pv.verification_id
                  LIMIT 1) AS review_id,
                count(*) OVER() AS total_count
           FROM purchase_verifications pv
           JOIN stores s ON s.store_id = pv.store_id
           JOIN ordering_channels oc ON oc.channel_id = pv.channel_id
           LEFT JOIN products p ON p.product_id = pv.product_id
          WHERE pv.user_id = $1
          ORDER BY pv.created_at DESC
          LIMIT $2 OFFSET $3`,
        [request.user.sub, limit, offset],
      );

      const total = result.rows[0]?.total_count ? Number(result.rows[0].total_count) : 0;
      return {
        data: result.rows.map(({ total_count: _ignored, ...row }) => row),
        meta: { page, limit, total },
      };
    },
  );

  app.post(
    '/visitor/purchase-verifications',
    { ...guard, schema: { tags: ['visitor'], summary: 'Submit a purchase proof for verification' } },
    async (request) => {
      const body = validate(claimSchema, request.body);

      const store = await one<{ store_id: string; store_name: string }>(
        `SELECT store_id, store_name FROM stores WHERE store_id = $1 AND deleted_at IS NULL`,
        [body.storeId],
      );
      if (!store) throw AppError.notFound('Toko tidak ditemukan.');

      if (body.productId) {
        const product = await one<{ store_id: string }>(
          `SELECT store_id FROM products WHERE product_id = $1 AND deleted_at IS NULL`,
          [body.productId],
        );
        if (!product) throw AppError.notFound('Produk tidak ditemukan.');
        if (product.store_id !== body.storeId) {
          throw AppError.validation('Produk tidak berasal dari toko yang dipilih.');
        }
      }

      const channel = await one<{ channel_id: string }>(
        `SELECT channel_id FROM ordering_channels
          WHERE channel_id = $1 AND status = 'ACTIVE'`,
        [body.channelId],
      );
      if (!channel) throw AppError.validation('Kanal pemesanan tidak valid.');

      const created = await one(
        `INSERT INTO purchase_verifications
            (user_id, store_id, product_id, channel_id, external_order_ref,
             verification_method, proof_reference, verification_status)
         VALUES ($1, $2, $3, $4, $5, 'MANUAL_ADMIN', $6, 'PENDING')
         RETURNING verification_id, external_order_ref, proof_reference,
                   verification_status, created_at`,
        [
          request.user.sub,
          body.storeId,
          body.productId ?? null,
          body.channelId,
          body.externalOrderRef ?? null,
          body.proofReference ?? null,
        ],
      );

      const template = notificationTemplates.claimReceived(store.store_name);
      await enqueueNotification({
        channel: 'EMAIL',
        recipient: request.user.email,
        template: 'claim_received',
        subject: template.subject,
        body: template.body,
        payload: { verificationId: created && (created as { verification_id?: string }).verification_id },
      }).catch((error) => {
        request.log.error({ err: error }, 'Failed to enqueue claim notification');
      });

      return created;
    },
  );

  // -------------------------------------------------------------------------
  // Reviews
  // -------------------------------------------------------------------------
  app.get(
    '/visitor/reviews',
    { ...guard, schema: { tags: ['visitor'], summary: 'Reviews written by the visitor' } },
    async (request) => {
      const filters = validate(listQuery, request.query);
      const { limit, offset, page } = getPagination(filters);

      const result = await query(
        `SELECT r.review_id, r.rating, r.review_text, r.moderation_status,
                r.moderation_notes, r.published_at, r.created_at,
                r.store_id, s.store_name,
                r.product_id, p.product_name,
                count(*) OVER() AS total_count
           FROM reviews r
           LEFT JOIN stores s ON s.store_id = r.store_id
           LEFT JOIN products p ON p.product_id = r.product_id
          WHERE r.user_id = $1
          ORDER BY r.created_at DESC
          LIMIT $2 OFFSET $3`,
        [request.user.sub, limit, offset],
      );

      const total = result.rows[0]?.total_count ? Number(result.rows[0].total_count) : 0;
      return {
        data: result.rows.map(({ total_count: _ignored, ...row }) => row),
        meta: { page, limit, total },
      };
    },
  );

  app.post(
    '/visitor/reviews',
    { ...guard, schema: { tags: ['visitor'], summary: 'Write a review from a verified purchase' } },
    async (request) => {
      const body = validate(reviewSchema, request.body);

      const verification = await one<{
        verification_id: string;
        user_id: string;
        store_id: string;
        product_id: string | null;
        verification_status: string;
      }>(
        `SELECT verification_id, user_id, store_id, product_id, verification_status
           FROM purchase_verifications
          WHERE verification_id = $1`,
        [body.verificationId],
      );

      if (!verification) throw AppError.notFound('Verifikasi pembelian tidak ditemukan.');
      if (verification.user_id !== request.user.sub) {
        throw AppError.forbidden('Verifikasi ini bukan milik Anda.');
      }
      if (verification.verification_status !== 'VERIFIED') {
        throw AppError.validation('Pembelian belum diverifikasi oleh admin.');
      }

      const existing = await one<{ review_id: string }>(
        `SELECT review_id FROM reviews WHERE verification_id = $1 LIMIT 1`,
        [body.verificationId],
      );
      if (existing) throw AppError.conflict('Ulasan untuk pembelian ini sudah ada.');

      if (body.target === 'PRODUCT' && !verification.product_id) {
        throw AppError.validation('Verifikasi ini tidak memiliki produk untuk diulas.');
      }

      const storeId = body.target === 'STORE' ? verification.store_id : null;
      const productId = body.target === 'PRODUCT' ? verification.product_id : null;

      const created = await one(
        `INSERT INTO reviews
            (user_id, store_id, product_id, verification_id, rating, review_text,
             moderation_status)
         VALUES ($1, $2, $3, $4, $5, $6, 'PENDING')
         RETURNING review_id, rating, review_text, moderation_status, created_at`,
        [
          request.user.sub,
          storeId,
          productId,
          body.verificationId,
          body.rating,
          body.reviewText ?? null,
        ],
      );
      return created;
    },
  );
}
