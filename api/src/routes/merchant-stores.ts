import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { one, query, withTransaction } from '../db.js';
import { AppError } from '../errors.js';
import { assertStoreAccess, assertStoreChannelAccess } from '../lib/access.js';
import { uuidPattern, validate } from '../lib/http.js';

const storeIdParam = z.object({ storeId: z.string().regex(uuidPattern) });
const channelIdParam = z.object({ storeChannelId: z.string().regex(uuidPattern) });

const storeUpdateSchema = z
  .object({
    storeName: z.string().trim().min(2).max(150).optional(),
    description: z.string().max(5000).nullish(),
    logoUrl: z.string().url().max(1000).nullish(),
    status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE', 'SUSPENDED', 'ARCHIVED']).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided',
  });

const channelCreateSchema = z.object({
  channelId: z.string().regex(uuidPattern),
  routeType: z.enum(['DIRECT_TO_STORE', 'OPERATOR_JASTIP']).nullish(),
  operatorId: z.string().regex(uuidPattern).nullish(),
  botFlowCode: z.string().trim().max(50).nullish(),
  destinationNumber: z
    .string()
    .regex(/^\+[1-9][0-9]{7,14}$/, 'Use E.164 format, e.g. +6281234567890')
    .nullish(),
  externalUrl: z.string().url().max(1000).nullish(),
  priority: z.number().int().min(0).max(1000).default(0),
  isActive: z.boolean().default(true),
});

const channelUpdateSchema = channelCreateSchema
  .omit({ channelId: true })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided',
  });

export async function merchantStoreRoutes(app: FastifyInstance): Promise<void> {
  const guard = { preHandler: [app.requireRole('MERCHANT', 'ADMIN')] };

  app.get(
    '/merchant/channels',
    { ...guard, schema: { tags: ['merchant'], summary: 'Active ordering channels' } },
    async () => {
      const result = await query(
        `SELECT channel_id, channel_code, channel_name, channel_type, status
           FROM ordering_channels
          WHERE status = 'ACTIVE'
          ORDER BY channel_name`,
      );
      return { data: result.rows };
    },
  );

  app.get(
    '/merchant/operators',
    { ...guard, schema: { tags: ['merchant'], summary: 'Active service operators for Jastip routing' } },
    async () => {
      const result = await query(
        `SELECT operator_id, operator_name, operator_type, contact_name,
                contact_phone, status
           FROM service_operators
          WHERE status = 'ACTIVE'
          ORDER BY operator_name`,
      );
      return { data: result.rows };
    },
  );

  app.get(
    '/merchant/stores',
    { ...guard, schema: { tags: ['merchant'], summary: 'Stores managed by the current user' } },
    async (request) => {
      const isAdmin = request.user.role === 'ADMIN';
      const result = await query(
        `SELECT s.store_id, s.store_name, s.slug, s.description, s.logo_url, s.status,
                s.published_at, s.market_id, m.name AS market_name, m.slug AS market_slug,
                u.unit_code,
                (SELECT count(*) FROM products p
                  WHERE p.store_id = s.store_id AND p.deleted_at IS NULL) AS product_count,
                (SELECT count(*) FROM store_merchants sm
                  WHERE sm.store_id = s.store_id AND sm.end_at IS NULL) AS merchant_count
           FROM stores s
           JOIN markets m ON m.market_id = s.market_id
           LEFT JOIN market_units u ON u.unit_id = s.unit_id
          WHERE s.deleted_at IS NULL
            ${isAdmin ? '' : `AND EXISTS (
                SELECT 1 FROM store_merchants sm
                JOIN merchants me ON me.merchant_id = sm.merchant_id
                WHERE sm.store_id = s.store_id
                  AND me.user_id = $1
                  AND sm.end_at IS NULL)`}
          ORDER BY s.store_name`,
        isAdmin ? [] : [request.user.sub],
      );
      return { data: result.rows };
    },
  );

  app.get(
    '/merchant/stores/:storeId',
    { ...guard, schema: { tags: ['merchant'], summary: 'Managed store detail' } },
    async (request) => {
      const { storeId } = validate(storeIdParam, request.params);
      await assertStoreAccess(storeId, request.user);

      const store = await one(
        `SELECT s.*, m.name AS market_name, m.slug AS market_slug,
                u.unit_code, u.unit_name, f.floor_name
           FROM stores s
           JOIN markets m ON m.market_id = s.market_id
           LEFT JOIN market_units u ON u.unit_id = s.unit_id
           LEFT JOIN market_floors f ON f.floor_id = u.floor_id
          WHERE s.store_id = $1 AND s.deleted_at IS NULL`,
        [storeId],
      );
      if (!store) throw AppError.notFound('Store not found');

      const channels = await query(
        `SELECT soc.*, oc.channel_code, oc.channel_name, oc.channel_type,
                so.operator_name
           FROM store_ordering_channels soc
           JOIN ordering_channels oc ON oc.channel_id = soc.channel_id
           LEFT JOIN service_operators so ON so.operator_id = soc.operator_id
          WHERE soc.store_id = $1
          ORDER BY soc.priority, oc.channel_name`,
        [storeId],
      );

      return { ...store, orderingChannels: channels.rows };
    },
  );

  app.patch(
    '/merchant/stores/:storeId',
    { ...guard, schema: { tags: ['merchant'], summary: 'Update managed store' } },
    async (request) => {
      const { storeId } = validate(storeIdParam, request.params);
      const body = validate(storeUpdateSchema, request.body);
      await assertStoreAccess(storeId, request.user);

      const sets: string[] = [];
      const params: unknown[] = [];
      const push = (column: string, value: unknown) => {
        params.push(value);
        sets.push(`${column} = $${params.length}`);
      };

      if (body.storeName !== undefined) push('store_name', body.storeName);
      if (body.description !== undefined) push('description', body.description);
      if (body.logoUrl !== undefined) push('logo_url', body.logoUrl);
      if (body.status !== undefined) {
        push('status', body.status);
        if (body.status === 'ACTIVE') {
          sets.push(`published_at = COALESCE(published_at, now())`);
        }
      }

      params.push(storeId);
      const updated = await one(
        `UPDATE stores SET ${sets.join(', ')}, updated_at = now()
          WHERE store_id = $${params.length} AND deleted_at IS NULL
          RETURNING *`,
        params,
      );
      if (!updated) throw AppError.notFound('Store not found');
      return updated;
    },
  );

  // -------------------------------------------------------------------------
  // Ordering channels
  // -------------------------------------------------------------------------
  app.get(
    '/merchant/stores/:storeId/ordering-channels',
    { ...guard, schema: { tags: ['merchant'], summary: 'List store ordering channels' } },
    async (request) => {
      const { storeId } = validate(storeIdParam, request.params);
      await assertStoreAccess(storeId, request.user);

      const result = await query(
        `SELECT soc.store_channel_id, soc.store_id, soc.channel_id, soc.operator_id,
                soc.route_type, soc.bot_flow_code, soc.destination_number,
                soc.external_url, soc.is_active, soc.priority,
                oc.channel_code, oc.channel_name, oc.channel_type,
                so.operator_name
           FROM store_ordering_channels soc
           JOIN ordering_channels oc ON oc.channel_id = soc.channel_id
           LEFT JOIN service_operators so ON so.operator_id = soc.operator_id
          WHERE soc.store_id = $1
          ORDER BY soc.priority, oc.channel_name`,
        [storeId],
      );
      return { data: result.rows };
    },
  );

  app.post(
    '/merchant/stores/:storeId/ordering-channels',
    { ...guard, schema: { tags: ['merchant'], summary: 'Add an ordering route to a store' } },
    async (request) => {
      const { storeId } = validate(storeIdParam, request.params);
      const body = validate(channelCreateSchema, request.body);
      await assertStoreAccess(storeId, request.user);

      const created = await one(
        `INSERT INTO store_ordering_channels
            (store_id, channel_id, operator_id, route_type, bot_flow_code,
             destination_number, external_url, is_active, priority)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          storeId,
          body.channelId,
          body.operatorId ?? null,
          body.routeType ?? null,
          body.botFlowCode ?? null,
          body.destinationNumber ?? null,
          body.externalUrl ?? null,
          body.isActive,
          body.priority,
        ],
      );
      return created;
    },
  );

  app.patch(
    '/merchant/ordering-channels/:storeChannelId',
    { ...guard, schema: { tags: ['merchant'], summary: 'Update an ordering route' } },
    async (request) => {
      const { storeChannelId } = validate(channelIdParam, request.params);
      const body = validate(channelUpdateSchema, request.body);
      await assertStoreChannelAccess(storeChannelId, request.user);

      const mapping: Record<string, string> = {
        routeType: 'route_type',
        operatorId: 'operator_id',
        botFlowCode: 'bot_flow_code',
        destinationNumber: 'destination_number',
        externalUrl: 'external_url',
        priority: 'priority',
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
      if (sets.length === 0) throw AppError.badRequest('No updatable fields provided');

      params.push(storeChannelId);
      const updated = await one(
        `UPDATE store_ordering_channels
            SET ${sets.join(', ')}, updated_at = now()
          WHERE store_channel_id = $${params.length}
          RETURNING *`,
        params,
      );
      if (!updated) throw AppError.notFound('Store ordering channel not found');
      return updated;
    },
  );

  app.delete(
    '/merchant/ordering-channels/:storeChannelId',
    { ...guard, schema: { tags: ['merchant'], summary: 'Deactivate an ordering route' } },
    async (request) => {
      const { storeChannelId } = validate(channelIdParam, request.params);
      await assertStoreChannelAccess(storeChannelId, request.user);

      const updated = await withTransaction(async (client) => {
        const result = await client.query(
          `UPDATE store_ordering_channels
              SET is_active = FALSE, updated_at = now()
            WHERE store_channel_id = $1
            RETURNING *`,
          [storeChannelId],
        );
        return result.rows[0] ?? null;
      });
      if (!updated) throw AppError.notFound('Store ordering channel not found');
      return updated;
    },
  );
}
