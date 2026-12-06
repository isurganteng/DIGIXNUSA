import { AppError } from '../errors.js';
import { one } from '../db.js';
import type { AuthUser } from './roles.js';

export async function assertStoreAccess(storeId: string, user: AuthUser): Promise<void> {
  if (user.role === 'ADMIN') return;

  const row = await one<{ ok: number }>(
    `SELECT 1 AS ok
       FROM store_merchants sm
       JOIN merchants m ON m.merchant_id = sm.merchant_id
       JOIN stores s   ON s.store_id = sm.store_id
      WHERE sm.store_id = $1
        AND m.user_id = $2
        AND sm.end_at IS NULL
        AND s.deleted_at IS NULL
      LIMIT 1`,
    [storeId, user.sub],
  );

  if (!row) {
    throw AppError.forbidden('You are not an active merchant of this store');
  }
}

export async function assertProductAccess(productId: string, user: AuthUser): Promise<void> {
  const row = await one<{ store_id: string }>(
    `SELECT store_id FROM products WHERE product_id = $1 AND deleted_at IS NULL`,
    [productId],
  );
  if (!row) throw AppError.notFound('Product not found');
  await assertStoreAccess(row.store_id, user);
}

export async function assertPriceAccess(priceId: string, user: AuthUser): Promise<void> {
  const row = await one<{ store_id: string }>(
    `SELECT p.store_id
       FROM product_prices pp
       JOIN products p ON p.product_id = pp.product_id
      WHERE pp.price_id = $1`,
    [priceId],
  );
  if (!row) throw AppError.notFound('Price not found');
  await assertStoreAccess(row.store_id, user);
}

export async function assertStoreChannelAccess(
  storeChannelId: string,
  user: AuthUser,
): Promise<void> {
  const row = await one<{ store_id: string }>(
    `SELECT store_id FROM store_ordering_channels WHERE store_channel_id = $1`,
    [storeChannelId],
  );
  if (!row) throw AppError.notFound('Store ordering channel not found');
  await assertStoreAccess(row.store_id, user);
}

export function canManageStore(user: AuthUser): boolean {
  return user.role === 'ADMIN' || user.role === 'MERCHANT';
}
