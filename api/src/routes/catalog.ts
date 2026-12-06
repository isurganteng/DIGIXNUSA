import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { one, query } from '../db.js';
import { AppError } from '../errors.js';
import { getPagination, uuidPattern, validate } from '../lib/http.js';

const listStoresQuery = z.object({
  q: z.string().trim().max(150).optional(),
  marketId: z.string().regex(uuidPattern).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const listProductsQuery = z.object({
  q: z.string().trim().max(150).optional(),
  storeSlug: z.string().trim().max(180).optional(),
  categoryId: z.string().regex(uuidPattern).optional(),
  marketId: z.string().regex(uuidPattern).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const slugParam = z.object({ slug: z.string().trim().min(1).max(180) });
const productParam = z.object({ productId: z.string().regex(uuidPattern) });
const mapQuery = z.object({
  floorId: z.string().regex(uuidPattern).optional(),
});

export async function catalogRoutes(app: FastifyInstance): Promise<void> {
  // -------------------------------------------------------------------------
  // Ordering channels (public master data for purchase claims)
  // -------------------------------------------------------------------------
  app.get(
    '/catalog/channels',
    { schema: { tags: ['catalog'], summary: 'List active ordering channels' } },
    async () => {
      const result = await query(
        `SELECT channel_id, channel_code, channel_name, channel_type
           FROM ordering_channels
          WHERE status = 'ACTIVE'
          ORDER BY channel_name`,
      );
      return { data: result.rows };
    },
  );

  // -------------------------------------------------------------------------
  // Categories
  // -------------------------------------------------------------------------
  app.get(
    '/catalog/categories',
    { schema: { tags: ['catalog'], summary: 'List active product categories' } },
    async () => {
      const result = await query(
        `SELECT category_id, parent_category_id, category_name, slug, sort_order
           FROM product_categories
          WHERE status = 'ACTIVE' AND deleted_at IS NULL
          ORDER BY sort_order, category_name`,
      );
      return { data: result.rows };
    },
  );

  // -------------------------------------------------------------------------
  // Markets
  // -------------------------------------------------------------------------
  app.get(
    '/catalog/markets',
    { schema: { tags: ['catalog'], summary: 'List active markets' } },
    async () => {
      const result = await query(
        `SELECT m.market_id, m.name, m.slug, m.address, m.city, m.province,
                (SELECT count(*)
                   FROM stores s
                  WHERE s.market_id = m.market_id
                    AND s.status = 'ACTIVE'
                    AND s.deleted_at IS NULL) AS store_count
           FROM markets m
          WHERE m.status = 'ACTIVE' AND m.deleted_at IS NULL
          ORDER BY m.name`,
      );
      return { data: result.rows };
    },
  );

  app.get(
    '/catalog/markets/:slug',
    { schema: { tags: ['catalog'], summary: 'Market detail with floors and map versions' } },
    async (request) => {
      const { slug } = validate(slugParam, request.params);
      const market = await one(
        `SELECT market_id, name, slug, address, city, province, status
           FROM markets
          WHERE slug = $1 AND deleted_at IS NULL`,
        [slug],
      );
      if (!market) throw AppError.notFound('Market not found');

      const floors = await query(
        `SELECT f.floor_id, f.floor_name, f.level_no, f.description, f.sort_order,
                COALESCE(
                  (SELECT json_agg(json_build_object(
                            'mapId', mm.map_id,
                            'mapName', mm.map_name,
                            'mapVersion', mm.map_version,
                            'mapAssetUrl', mm.map_asset_url,
                            'coordinateSystem', mm.coordinate_system,
                            'isActive', mm.is_active
                          ) ORDER BY mm.map_version)
                     FROM market_maps mm
                    WHERE mm.floor_id = f.floor_id),
                  '[]'::json) AS maps,
                (SELECT count(*) FROM market_units u WHERE u.floor_id = f.floor_id) AS unit_count
           FROM market_floors f
          WHERE f.market_id = $1
          ORDER BY f.sort_order, f.level_no`,
        [market.market_id],
      );

      return { ...market, floors: floors.rows };
    },
  );

  app.get(
    '/catalog/markets/:slug/map',
    { schema: { tags: ['catalog'], summary: 'Floor-plan units with polygon geometry' } },
    async (request) => {
      const { slug } = validate(slugParam, request.params);
      const filters = validate(mapQuery, request.query);

      const market = await one<{ market_id: string; name: string }>(
        `SELECT market_id, name FROM markets WHERE slug = $1 AND deleted_at IS NULL`,
        [slug],
      );
      if (!market) throw AppError.notFound('Market not found');

      const params: unknown[] = [market.market_id];
      let floorFilter = '';
      if (filters.floorId) {
        params.push(filters.floorId);
        floorFilter = ` AND f.floor_id = $${params.length}`;
      }

      const result = await query(
        `SELECT f.floor_id, f.floor_name, f.level_no,
                mm.map_id, mm.map_name, mm.map_version, mm.map_asset_url, mm.coordinate_system,
                u.unit_id, u.unit_code, u.unit_name, u.unit_type, u.status, u.area_sqm,
                CASE WHEN g.boundary_geom IS NOT NULL
                     THEN ST_AsGeoJSON(g.boundary_geom)::jsonb END AS geometry
           FROM market_floors f
           LEFT JOIN market_maps mm
             ON mm.floor_id = f.floor_id AND mm.is_active
           LEFT JOIN market_units u
             ON u.floor_id = f.floor_id
           LEFT JOIN market_unit_geometries g
             ON g.unit_id = u.unit_id
            AND g.map_id = mm.map_id
            AND g.valid_to IS NULL
          WHERE f.market_id = $1${floorFilter}
          ORDER BY f.sort_order, f.level_no, u.unit_code`,
        params,
      );

      const floors = new Map<string, Record<string, unknown>>();
      for (const row of result.rows) {
        const key = row.floor_id as string;
        let floor = floors.get(key);
        if (!floor) {
          floor = {
            floorId: row.floor_id,
            floorName: row.floor_name,
            levelNo: row.level_no,
            map: row.map_id
              ? {
                  mapId: row.map_id,
                  mapName: row.map_name,
                  mapVersion: row.map_version,
                  mapAssetUrl: row.map_asset_url,
                  coordinateSystem: row.coordinate_system,
                }
              : null,
            units: [],
          };
          floors.set(key, floor);
        }
        if (row.unit_id) {
          (floor.units as unknown[]).push({
            unitId: row.unit_id,
            unitCode: row.unit_code,
            unitName: row.unit_name,
            unitType: row.unit_type,
            status: row.status,
            areaSqm: row.area_sqm,
            geometry: row.geometry,
          });
        }
      }

      return { marketId: market.market_id, marketName: market.name, floors: [...floors.values()] };
    },
  );

  // -------------------------------------------------------------------------
  // Stores
  // -------------------------------------------------------------------------
  app.get(
    '/catalog/stores',
    { schema: { tags: ['catalog'], summary: 'Search published stores' } },
    async (request) => {
      const filters = validate(listStoresQuery, request.query);
      const { limit, offset, page } = getPagination(filters);

      const params: unknown[] = [];
      const conditions: string[] = [
        `s.status = 'ACTIVE'`,
        `s.deleted_at IS NULL`,
        `m.deleted_at IS NULL`,
      ];

      if (filters.q) {
        params.push(`%${filters.q}%`);
        conditions.push(`(s.store_name ILIKE $${params.length} OR s.description ILIKE $${params.length})`);
      }
      if (filters.marketId) {
        params.push(filters.marketId);
        conditions.push(`s.market_id = $${params.length}`);
      }

      params.push(limit, offset);
      const result = await query(
        `SELECT s.store_id, s.store_name, s.slug, s.description, s.logo_url, s.status,
                s.market_id, m.name AS market_name, m.slug AS market_slug,
                u.unit_code,
                (SELECT count(*)
                   FROM products p
                  WHERE p.store_id = s.store_id
                    AND p.status = 'ACTIVE'
                    AND p.deleted_at IS NULL) AS product_count,
                (SELECT min(pp.amount)
                   FROM product_prices pp
                   JOIN products p ON p.product_id = pp.product_id
                  WHERE p.store_id = s.store_id
                    AND p.status = 'ACTIVE'
                    AND pp.price_type = 'RETAIL'
                    AND pp.is_active) AS min_retail_price,
                count(*) OVER() AS total_count
           FROM stores s
           JOIN markets m ON m.market_id = s.market_id
           LEFT JOIN market_units u ON u.unit_id = s.unit_id
          WHERE ${conditions.join(' AND ')}
          ORDER BY s.store_name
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
    '/catalog/stores/:slug',
    { schema: { tags: ['catalog'], summary: 'Published store detail' } },
    async (request) => {
      const { slug } = validate(slugParam, request.params);

      const store = await one(
        `SELECT s.store_id, s.store_name, s.slug, s.description, s.logo_url, s.status,
                s.published_at, s.market_id,
                m.name AS market_name, m.slug AS market_slug, m.address AS market_address,
                m.city, m.province,
                u.unit_id, u.unit_code, u.unit_name,
                f.floor_id, f.floor_name, f.level_no
           FROM stores s
           JOIN markets m ON m.market_id = s.market_id
           LEFT JOIN market_units u ON u.unit_id = s.unit_id
           LEFT JOIN market_floors f ON f.floor_id = u.floor_id
          WHERE s.slug = $1
            AND s.status = 'ACTIVE'
            AND s.deleted_at IS NULL`,
        [slug],
      );
      if (!store) throw AppError.notFound('Store not found');

      const channels = await query(
        `SELECT soc.store_channel_id, soc.route_type, soc.bot_flow_code,
                soc.destination_number, soc.external_url, soc.priority,
                oc.channel_id, oc.channel_code, oc.channel_name, oc.channel_type,
                so.operator_id, so.operator_name
           FROM store_ordering_channels soc
           JOIN ordering_channels oc ON oc.channel_id = soc.channel_id
           LEFT JOIN service_operators so ON so.operator_id = soc.operator_id
          WHERE soc.store_id = $1
            AND soc.is_active
            AND oc.status = 'ACTIVE'
          ORDER BY soc.priority`,
        [store.store_id],
      );

      return {
        ...store,
        orderingChannels: channels.rows.map((row) => ({
          ...row,
          redirectUrl:
            row.external_url ??
            (row.destination_number
              ? `https://wa.me/${String(row.destination_number).replace(/[^0-9]/g, '')}`
              : null),
        })),
      };
    },
  );

  // -------------------------------------------------------------------------
  // Products
  // -------------------------------------------------------------------------
  app.get(
    '/catalog/products',
    { schema: { tags: ['catalog'], summary: 'Search published products' } },
    async (request) => {
      const filters = validate(listProductsQuery, request.query);
      const { limit, offset, page } = getPagination(filters);

      const params: unknown[] = [];
      const conditions: string[] = [
        `p.status = 'ACTIVE'`,
        `p.deleted_at IS NULL`,
        `s.status = 'ACTIVE'`,
        `s.deleted_at IS NULL`,
      ];

      if (filters.q) {
        params.push(`%${filters.q}%`);
        conditions.push(
          `(p.product_name ILIKE $${params.length}
            OR p.description ILIKE $${params.length}
            OR s.store_name ILIKE $${params.length})`,
        );
      }
      if (filters.storeSlug) {
        params.push(filters.storeSlug);
        conditions.push(`s.slug = $${params.length}`);
      }
      if (filters.categoryId) {
        params.push(filters.categoryId);
        conditions.push(`p.category_id = $${params.length}`);
      }
      if (filters.marketId) {
        params.push(filters.marketId);
        conditions.push(`s.market_id = $${params.length}`);
      }

      params.push(limit, offset);
      const result = await query(
        `SELECT p.product_id, p.product_name, p.sku, p.unit, p.description,
                s.store_id, s.store_name, s.slug AS store_slug, s.logo_url,
                c.category_id, c.category_name,
                (SELECT pi.image_url FROM product_images pi
                  WHERE pi.product_id = p.product_id
                  ORDER BY pi.is_primary DESC, pi.sort_order
                  LIMIT 1) AS image_url,
                (SELECT pp.amount FROM product_prices pp
                  WHERE pp.product_id = p.product_id
                    AND pp.price_type = 'RETAIL' AND pp.is_active
                  ORDER BY pp.valid_from DESC LIMIT 1) AS retail_price,
                (SELECT pp.amount FROM product_prices pp
                  WHERE pp.product_id = p.product_id
                    AND pp.price_type = 'PROMO' AND pp.is_active
                  ORDER BY pp.valid_from DESC LIMIT 1) AS promo_price,
                (SELECT pp.currency FROM product_prices pp
                  WHERE pp.product_id = p.product_id AND pp.is_active
                  ORDER BY pp.valid_from DESC LIMIT 1) AS currency,
                count(*) OVER() AS total_count
           FROM products p
           JOIN stores s ON s.store_id = p.store_id
           LEFT JOIN product_categories c ON c.category_id = p.category_id
          WHERE ${conditions.join(' AND ')}
          ORDER BY p.created_at DESC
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
    '/catalog/products/:productId',
    { schema: { tags: ['catalog'], summary: 'Product detail with prices and reviews' } },
    async (request) => {
      const { productId } = validate(productParam, request.params);

      const product = await one(
        `SELECT p.product_id, p.product_name, p.sku, p.unit, p.description, p.status,
                p.created_at, p.updated_at,
                s.store_id, s.store_name, s.slug AS store_slug, s.logo_url,
                s.description AS store_description,
                m.market_id, m.name AS market_name, m.slug AS market_slug,
                c.category_id, c.category_name, c.slug AS category_slug,
                u.unit_code, f.floor_name
           FROM products p
           JOIN stores s ON s.store_id = p.store_id
           JOIN markets m ON m.market_id = s.market_id
           LEFT JOIN market_units u ON u.unit_id = s.unit_id
           LEFT JOIN market_floors f ON f.floor_id = u.floor_id
           LEFT JOIN product_categories c ON c.category_id = p.category_id
          WHERE p.product_id = $1
            AND p.status = 'ACTIVE'
            AND p.deleted_at IS NULL
            AND s.deleted_at IS NULL`,
        [productId],
      );
      if (!product) throw AppError.notFound('Product not found');

      const [images, prices, reviews] = await Promise.all([
        query(
          `SELECT image_id, image_url, alt_text, sort_order, is_primary
             FROM product_images
            WHERE product_id = $1
            ORDER BY is_primary DESC, sort_order`,
          [productId],
        ),
        query(
          `SELECT price_id, price_type, amount, currency, minimum_quantity,
                  valid_from, valid_to, is_active
             FROM product_prices
            WHERE product_id = $1 AND is_active
            ORDER BY price_type, valid_from DESC`,
          [productId],
        ),
        one(
          `SELECT count(*)::int AS review_count,
                  COALESCE(round(avg(rating)::numeric, 2), 0) AS average_rating
             FROM reviews
            WHERE product_id = $1
              AND moderation_status = 'APPROVED'
              AND published_at IS NOT NULL`,
          [productId],
        ),
      ]);

      return {
        ...product,
        images: images.rows,
        prices: prices.rows,
        reviews: reviews ?? { review_count: 0, average_rating: 0 },
      };
    },
  );
}
