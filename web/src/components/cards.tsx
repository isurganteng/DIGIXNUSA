import Link from 'next/link';
import { ArrowUpRight, MapPin, Store as StoreIcon } from 'lucide-react';
import type { Market, ProductSummary, StoreSummary } from '@/lib/api';
import { formatCurrency, formatNumber, initials, toneFor } from '@/lib/format';
import { SafeImage } from '@/components/safe-image';

export function ProductCard({ product }: { product: ProductSummary }) {
  const promo = product.promo_price;
  const retail = product.retail_price;
  const mainPrice = promo ?? retail;

  return (
    <Link href={`/products/${product.product_id}`} className="product-card">
      <div className={`thumb tone-${toneFor(product.product_name)}`}>
        <span className="thumb-initials">{initials(product.product_name)}</span>
        <SafeImage src={product.image_url} alt={product.product_name} className="thumb-image" />
        {product.category_name ? <span className="thumb-chip">{product.category_name}</span> : null}
        {promo ? <span className="badge badge-promo">Promo</span> : null}
      </div>
      <div className="product-body">
        <span className="product-store">{product.store_name}</span>
        <h3>{product.product_name}</h3>
        <div className="price-row">
          <strong>{formatCurrency(mainPrice)}</strong>
          {promo && retail ? <span className="old-price">{formatCurrency(retail)}</span> : null}
          {product.unit ? <span className="unit">/ {product.unit}</span> : null}
        </div>
      </div>
    </Link>
  );
}

export function StoreCard({ store }: { store: StoreSummary }) {
  return (
    <Link href={`/stores/${store.slug}`} className="store-card">
      <div className={`store-avatar tone-${toneFor(store.store_name)}`}>
        {initials(store.store_name)}
        <SafeImage src={store.logo_url} alt={store.store_name} className="avatar-image" />
      </div>
      <div className="store-body">
        <h3>{store.store_name}</h3>
        <span className="store-meta">
          <MapPin size={13} />
          {store.market_name}
          {store.unit_code ? ` · ${store.unit_code}` : ''}
        </span>
        <div className="store-foot">
          <span>{formatNumber(store.product_count)} produk</span>
          {store.min_retail_price ? (
            <span>Mulai {formatCurrency(store.min_retail_price)}</span>
          ) : null}
        </div>
      </div>
      <ArrowUpRight size={18} className="card-arrow" />
    </Link>
  );
}

export function MarketCard({ market }: { market: Market }) {
  return (
    <Link href={`/markets/${market.slug}`} className="market-card">
      <div className="market-card-top">
        <span className="market-icon">
          <StoreIcon size={20} />
        </span>
        <span className="badge badge-soft">{formatNumber(market.store_count)} toko</span>
      </div>
      <h3>{market.name}</h3>
      <p>
        <MapPin size={14} />
        {[market.city, market.province].filter(Boolean).join(', ') || 'Lokasi belum diisi'}
      </p>
      <span className="market-link">
        Lihat denah & toko <ArrowUpRight size={14} />
      </span>
    </Link>
  );
}
