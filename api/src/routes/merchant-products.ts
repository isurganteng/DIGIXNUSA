import type { FastifyInstance } from 'fastify';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { one, query, withTransaction } from '../db.js';
import { AppError } from '../errors.js';
import { assertPriceAccess, assertProductAccess, assertStoreAccess } from '../lib/access.js';
import { getPagination, uuidPattern, validate } from '../lib/http.js';

const productIdParam = z.object({ productId: z.string().regex(uuidPattern) });
const imageParam = z.object({
  productId: z.string().regex(uuidPattern),
  imageId: z.string().regex(uuidPattern),
});
const priceIdParam = z.object({ priceId: z.string().regex(uuidPattern) });

const priceTypeEnum = z.enum(['RETAIL', 'WHOLESALE', 'PROMO', 'SPECIAL']);

const priceInputSchema = z.object({
  priceType: priceTypeEnum,
  amount: z.number().nonnegative(),
  currency: z.string().length(3).default('IDR'),
  minimumQuantity: z.number().positive().default(1),
  validFrom: z.coerce.date().optional(),
  validTo: z.coerce.date().nullish(),
  isActive: z.boolean().default(true),
});

const listProductsQuery = z.object({
  storeId: z.string().regex(uuidPattern).optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED']).optional(),
  q: z.string().trim().max(150).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const productCreateSchema = z.object({
  storeId: z.string().regex(uuidPattern),
  categoryId: z.string().regex(uuidPattern).nullish(),
  sku: z.string().trim().max(64).nullish(),
  productName: z.string().trim().min(2).max(200),
  description: z.string().max(5000).nullish(),
  unit: z.string().trim().max(30).nullish(),
  status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED']).default('DRAFT'),
  prices: z.array(priceInputSchema).max(10).optional(),
});

const productUpdateSchema = z
  .object({
    categoryId: z.string().regex(uuidPattern).nullish(),
    sku: z.string().trim().max(64).nullish(),
    productName: z.string().trim().min(2).max(200).optional(),
    description: z.string().max(5000).nullish(),
    unit: z.string().trim().max(30).nullish(),
    status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED']).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided',
  });

const imageCreateSchema = z.object({
  imageUrl: z.string().url().max(1000),
  altText: z.string().trim().max(255).nullish(),
  sortOrder: z.number().int().min(0).max(1000).default(0),
  isPrimary: z.boolean().default(false),
});

const priceUpdateSchema = z
  .object({
    priceType: priceTypeEnum.optional(),
    amount: z.number().nonnegative().optional(),
    currency: z.string().length(3).optional(),
    minimumQuantity: z.number().positive().optional(),
    validFrom: z.coerce.date().optional(),
    validTo: z.coerce.date().nullish(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided',
  });

async function fetchProductDetail(productId: string) {
  const product = await one(
    `SELECT p.*, s.store_name, s.slug AS store_slug, s.market_id,
            c.category_name
       FROM products p
       JOIN stores s ON s.store_id = p.store_id
       LEFT JOIN product_categories c ON c.category_id = p.category_id
      WHERE p.product_id = $1`,
    [productId],
  );
  if (!product) throw AppError.notFound('Product not found');

  const [images, prices, history] = await Promise.all([
    query(
      `SELECT image_id, image_url, alt_text, sort_order, is_primary
         FROM product_images WHERE product_id = $1
        ORDER BY is_primary DESC, sort_order`,
      [productId],
    ),
    query(
      `SELECT price_id, price_type, amount, currency, minimum_quantity,
              valid_from, valid_to, is_active
         FROM product_prices WHERE product_id = $1
        ORDER BY price_type, valid_from DESC`,
      [productId],
    ),
    query(
      `SELECT history_id, price_id, price_type, old_amount, new_amount,
              changed_by, changed_at
         FROM product_price_history WHERE product_id = $1
        ORDER BY changed_at DESC LIMIT 100`,
      [productId],
    ),
  ]);

  return { ...product, images: images.rows, prices: prices.rows, priceHistory: history.rows };
}

export async function merchantProductRoutes(app: FastifyInstance): Promise<void> {
  const guard = { preHandler: [app.requireRole('MERCHANT', 'ADMIN')] };

  app.get(
    '/merchant/products',
    { ...guard, schema: { tags: ['merchant'], summary: 'List products of managed stores' } },
    async (request) => {
      const filters = validate(listProductsQuery, request.query);
      const { limit, offset, page } = getPagination(filters);
      const isAdmin = request.user.role === 'ADMIN';

      const params: unknown[] = [];
      const conditions: string[] = ['p.deleted_at IS NULL'];

      if (!isAdmin) {
        params.push(request.user.sub);
        conditions.push(`EXISTS (
          SELECT 1 FROM store_merchants sm
          JOIN merchants me ON me.merchant_id = sm.merchant_id
          WHERE sm.store_id = p.store_id
            AND me.user_id = $${params.length}
            AND sm.end_at IS NULL)`);
      }
      if (filters.storeId) {
        params.push(filters.storeId);
        conditions.push(`p.store_id = $${params.length}`);
      }
      if (filters.status) {
        params.push(filters.status);
        conditions.push(`p.status = $${params.length}`);
      }
      if (filters.q) {
        params.push(`%${filters.q}%`);
        conditions.push(`p.product_name ILIKE $${params.length}`);
      }

      params.push(limit, offset);
      const result = await query(
        `SELECT p.product_id, p.store_id, p.category_id, p.sku, p.product_name,
                p.description, p.unit, p.status, p.created_at, p.updated_at,
                s.store_name, s.slug AS store_slug,
                (SELECT pi.image_url FROM product_images pi
                  WHERE pi.product_id = p.product_id
                  ORDER BY pi.is_primary DESC, pi.sort_order LIMIT 1) AS image_url,
                (SELECT pp.amount FROM product_prices pp
                  WHERE pp.product_id = p.product_id
                    AND pp.price_type = 'RETAIL' AND pp.is_active
                  ORDER BY pp.valid_from DESC LIMIT 1) AS retail_price,
                count(*) OVER() AS total_count
           FROM products p
           JOIN stores s ON s.store_id = p.store_id
          WHERE ${conditions.join(' AND ')}
          ORDER BY p.updated_at DESC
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

  app.get(
    '/merchant/products/:productId',
    { ...guard, schema: { tags: ['merchant'], summary: 'Managed product detail' } },
    async (request) => {
      const { productId } = validate(productIdParam, request.params);
      await assertProductAccess(productId, request.user);
      return fetchProductDetail(productId);
    },
  );

  app.post(
    '/merchant/products',
    { ...guard, schema: { tags: ['merchant'], summary: 'Create a product for a managed store' } },
    async (request) => {
      const body = validate(productCreateSchema, request.body);
      await assertStoreAccess(body.storeId, request.user);

      const productId = await withTransaction(async (client: PoolClient) => {
        const inserted = await client.query<{ product_id: string }>(
          `INSERT INTO products
              (store_id, category_id, sku, product_name, description, unit, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING product_id`,
          [
            body.storeId,
            body.categoryId ?? null,
            body.sku ?? null,
            body.productName,
            body.description ?? null,
            body.unit ?? null,
            body.status,
          ],
        );
        const id = inserted.rows[0]!.product_id;

        for (const price of body.prices ?? []) {
          await client.query(
            `INSERT INTO product_prices
                (product_id, price_type, amount, currency, minimum_quantity,
                 valid_from, valid_to, is_active)
             VALUES ($1, $2, $3, $4, $5, COALESCE($6, now()), $7, $8)`,
            [
              id,
              price.priceType,
              price.amount,
              price.currency,
              price.minimumQuantity,
              price.validFrom ?? null,
              price.validTo ?? null,
              price.isActive,
            ],
          );
        }
        return id;
      });

      return fetchProductDetail(productId);
    },
  );

  app.patch(
    '/merchant/products/:productId',
    { ...guard, schema: { tags: ['merchant'], summary: 'Update a managed product' } },
    async (request) => {
      const { productId } = validate(productIdParam, request.params);
      const body = validate(productUpdateSchema, request.body);
      await assertProductAccess(productId, request.user);

      const mapping: Record<string, string> = {
        categoryId: 'category_id',
        sku: 'sku',
        productName: 'product_name',
        description: 'description',
        unit: 'unit',
        status: 'status',
      };
      const sets: string[] = [];
      const params: unknown[] = [];
      for (const [key, column] of Object.entries(mapping)) {
        if (key in body) {
          params.push((body as Record<string, unknown>)[key]);
          sets.push(`${column} = $${params.length}`);
        }
      }
      params.push(productId);
      await query(
        `UPDATE products SET ${sets.join(', ')}, updated_at = now()
          WHERE product_id = $${params.length}`,
        params,
      );
      return fetchProductDetail(productId);
    },
  );

  app.delete(
    '/merchant/products/:productId',
    { ...guard, schema: { tags: ['merchant'], summary: 'Archive a managed product' } },
    async (request) => {
      const { productId } = validate(productIdParam, request.params);
      await assertProductAccess(productId, request.user);
      await query(
        `UPDATE products
            SET status = 'ARCHIVED', deleted_at = now(), updated_at = now()
          WHERE product_id = $1`,
        [productId],
      );
      return { productId, status: 'ARCHIVED' };
    },
  );

  // -------------------------------------------------------------------------
  // Images
  // -------------------------------------------------------------------------
  app.post(
    '/merchant/products/:productId/images',
    { ...guard, schema: { tags: ['merchant'], summary: 'Add a product image' } },
    async (request) => {
      const { productId } = validate(productIdParam, request.params);
      const body = validate(imageCreateSchema, request.body);
      await assertProductAccess(productId, request.user);

      return withTransaction(async (client) => {
        if (body.isPrimary) {
          await client.query(
            `UPDATE product_images SET is_primary = FALSE WHERE product_id = $1`,
            [productId],
          );
        }
        const inserted = await client.query(
          `INSERT INTO product_images (product_id, image_url, alt_text, sort_order, is_primary)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING *`,
          [productId, body.imageUrl, body.altText ?? null, body.sortOrder, body.isPrimary],
        );
        return inserted.rows[0];
      });
    },
  );

  app.delete(
    '/merchant/products/:productId/images/:imageId',
    { ...guard, schema: { tags: ['merchant'], summary: 'Delete a product image' } },
    async (request) => {
      const { productId, imageId } = validate(imageParam, request.params);
      await assertProductAccess(productId, request.user);
      const result = await query(
        `DELETE FROM product_images
          WHERE image_id = $1 AND product_id = $2
          RETURNING image_id`,
        [imageId, productId],
      );
      if (result.rowCount === 0) throw AppError.notFound('Image not found');
      return { imageId, deleted: true };
    },
  );

  // -------------------------------------------------------------------------
  // Prices
  // -------------------------------------------------------------------------
  app.get(
    '/merchant/products/:productId/prices',
    { ...guard, schema: { tags: ['merchant'], summary: 'List product prices' } },
    async (request) => {
      const { productId } = validate(productIdParam, request.params);
      await assertProductAccess(productId, request.user);
      const result = await query(
        `SELECT price_id, price_type, amount, currency, minimum_quantity,
                valid_from, valid_to, is_active, created_at, updated_at
           FROM product_prices
          WHERE product_id = $1
          ORDER BY price_type, valid_from DESC`,
        [productId],
      );
      return { data: result.rows };
    },
  );

  app.post(
    '/merchant/products/:productId/prices',
    { ...guard, schema: { tags: ['merchant'], summary: 'Add a product price' } },
    async (request) => {
      const { productId } = validate(productIdParam, request.params);
      const body = validate(priceInputSchema, request.body);
      await assertProductAccess(productId, request.user);

      const created = await one(
        `INSERT INTO product_prices
            (product_id, price_type, amount, currency, minimum_quantity,
             valid_from, valid_to, is_active)
         VALUES ($1, $2, $3, $4, $5, COALESCE($6, now()), $7, $8)
         RETURNING *`,
        [
          productId,
          body.priceType,
          body.amount,
          body.currency,
          body.minimumQuantity,
          body.validFrom ?? null,
          body.validTo ?? null,
          body.isActive,
        ],
      );
      return created;
    },
  );

  app.patch(
    '/merchant/prices/:priceId',
    { ...guard, schema: { tags: ['merchant'], summary: 'Update a price (audited)' } },
    async (request) => {
      const { priceId } = validate(priceIdParam, request.params);
      const body = validate(priceUpdateSchema, request.body);
      await assertPriceAccess(priceId, request.user);

      const mapping: Record<string, string> = {
        priceType: 'price_type',
        amount: 'amount',
        currency: 'currency',
        minimumQuantity: 'minimum_quantity',
        validFrom: 'valid_from',
        validTo: 'valid_to',
        isActive: 'is_active',
      };
      const sets: string[] = [];
      const params: unknown[] = [];
      for (const [key, column] of Object.entries(mapping)) {
        if (key in body) {
          params.push((body as Record<string, unknown>)[key]);
          sets.push(`${column} = $${params.length}`);
        }
      }
      params.push(priceId);
      const updated = await one(
        `UPDATE product_prices SET ${sets.join(', ')}, updated_at = now()
          WHERE price_id = $${params.length}
          RETURNING *`,
        params,
      );
      if (!updated) throw AppError.notFound('Price not found');
      return updated;
    },
  );

  app.delete(
    '/merchant/prices/:priceId',
    { ...guard, schema: { tags: ['merchant'], summary: 'Deactivate a price' } },
    async (request) => {
      const { priceId } = validate(priceIdParam, request.params);
      await assertPriceAccess(priceId, request.user);
      const updated = await one(
        `UPDATE product_prices SET is_active = FALSE, updated_at = now()
          WHERE price_id = $1
          RETURNING *`,
        [priceId],
      );
      if (!updated) throw AppError.notFound('Price not found');
      return updated;
    },
  );

  app.get(
    '/merchant/products/:productId/price-history',
    { ...guard, schema: { tags: ['merchant'], summary: 'Audit trail of price changes' } },
    async (request) => {
      const { productId } = validate(productIdParam, request.params);
      await assertProductAccess(productId, request.user);
      const result = await query(
        `SELECT history_id, price_id, price_type, old_amount, new_amount,
                changed_by, changed_at
           FROM product_price_history
          WHERE product_id = $1
          ORDER BY changed_at DESC
          LIMIT 200`,
        [productId],
      );
      return { data: result.rows };
    },
  );
}
