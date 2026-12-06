export const dynamic = 'force-dynamic';

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  BadgeCheck,
  ExternalLink,
  MapPin,
  MessageCircle,
  Package,
  ShieldCheck,
  ShoppingBag,
  Star,
} from 'lucide-react';
import { ApiError, catalog } from '@/lib/api';
import {
  formatCurrency,
  formatNumber,
  initials,
  priceLabel,
  toneFor,
} from '@/lib/format';
import { ProductCard } from '@/components/cards';
import { SafeImage } from '@/components/safe-image';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ productId: string }>;
}): Promise<Metadata> {
  try {
    const { productId } = await params;
    const product = await catalog.product(productId);
    const siteUrl = (process.env.SITE_URL ?? 'http://localhost:3001').replace(/\/+$/, '');
    return {
      title: product.product_name,
      description:
        product.description ??
        `${product.product_name} dari ${product.store_name} di ${product.market_name}.`,
      alternates: { canonical: `${siteUrl}/products/${product.product_id}` },
      openGraph: {
        title: product.product_name,
        description: product.description ?? undefined,
        type: 'website',
      },
    };
  } catch {
    return { title: 'Produk tidak ditemukan' };
  }
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ productId: string }>;
}) {
  const { productId } = await params;

  let product;
  try {
    product = await catalog.product(productId);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  const [store, related] = await Promise.all([
    catalog.store(product.store_slug).catch(() => null),
    catalog.products({ storeSlug: product.store_slug, limit: 4 }),
  ]);

  const retail = product.prices.find((price) => price.price_type === 'RETAIL');
  const promo = product.prices.find((price) => price.price_type === 'PROMO');
  const mainPrice = promo ?? retail ?? product.prices[0];
  const primaryImage =
    product.images.find((image) => image.is_primary)?.image_url ?? product.images[0]?.image_url;
  const reviewCount = Number(product.reviews.review_count ?? 0);
  const rating = Number(product.reviews.average_rating ?? 0);
  const channels = (store?.orderingChannels ?? []).filter((channel) => channel.redirectUrl);
  const siteUrl = (process.env.SITE_URL ?? 'http://localhost:3001').replace(/\/+$/, '');
  const productUrl = `${siteUrl}/products/${product.product_id}`;

  const productJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.product_name,
    description: product.description ?? undefined,
    sku: product.sku ?? undefined,
    category: product.category_name ?? undefined,
    image: primaryImage ? [primaryImage] : undefined,
    url: productUrl,
    brand: { '@type': 'Brand', name: product.store_name },
    offers: mainPrice
      ? {
          '@type': 'Offer',
          price: Number(mainPrice.amount),
          priceCurrency: mainPrice.currency || 'IDR',
          availability: 'https://schema.org/InStock',
          url: productUrl,
          seller: { '@type': 'Store', name: product.store_name },
        }
      : undefined,
    aggregateRating:
      reviewCount > 0
        ? {
            '@type': 'AggregateRating',
            ratingValue: rating,
            reviewCount,
          }
        : undefined,
  };

  return (
    <div className="container page-shell">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/">Beranda</Link>
        <span>/</span>
        <Link href="/products">Katalog</Link>
        <span>/</span>
        <Link href={`/stores/${product.store_slug}`}>{product.store_name}</Link>
        <span>/</span>
        <span>{product.product_name}</span>
      </nav>

      <div className="detail-layout">
        <div className={`detail-media tone-${toneFor(product.product_name)}`}>
          <span className="detail-initials">{initials(product.product_name)}</span>
          <SafeImage src={primaryImage} alt={product.product_name} className="detail-image" />
          {product.category_name ? (
            <span className="detail-category">{product.category_name}</span>
          ) : null}
          {promo ? <span className="badge badge-promo detail-promo">Promo</span> : null}
        </div>

        <div className="detail-info">
          <div className="detail-badges">
            {product.category_name ? <span className="chip">{product.category_name}</span> : null}
            <span className="badge badge-soft">
              <ShieldCheck size={12} /> Katalog terverifikasi
            </span>
          </div>

          <h1>{product.product_name}</h1>

          {reviewCount > 0 ? (
            <div className="rating-line">
              <Star size={15} fill="currentColor" />
              <strong>{rating.toFixed(1)}</strong>
              <span>({formatNumber(reviewCount)} ulasan)</span>
            </div>
          ) : null}

          <div className="price-block">
            <strong className="main-price">{formatCurrency(mainPrice?.amount)}</strong>
            {promo && retail ? (
              <span className="old-price">{formatCurrency(retail.amount)}</span>
            ) : null}
            {product.unit ? <span className="unit">per {product.unit}</span> : null}
          </div>

          <div className="meta-grid">
            <div>
              <span>SKU</span>
              <strong>{product.sku ?? '—'}</strong>
            </div>
            <div>
              <span>Satuan</span>
              <strong>{product.unit ?? '—'}</strong>
            </div>
            <div>
              <span>Pasar</span>
              <strong>{product.market_name}</strong>
            </div>
            <div>
              <span>Unit kios</span>
              <strong>{product.unit_code ?? '—'}</strong>
            </div>
          </div>

          {channels.length > 0 ? (
            <div className="channel-list">
              <span className="channel-label">Pesan melalui</span>
              {channels.map((channel) => (
                <a
                  key={channel.store_channel_id}
                  href={channel.redirectUrl ?? '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`channel-btn channel-${channel.channel_type.toLowerCase()}`}
                >
                  {channel.channel_type === 'WHATSAPP_BOT' ? (
                    <MessageCircle size={17} />
                  ) : (
                    <ShoppingBag size={17} />
                  )}
                  <span>
                    <strong>
                      {channel.route_type === 'OPERATOR_JASTIP'
                        ? 'Pesan via Jastip'
                        : channel.channel_type === 'WHATSAPP_BOT'
                          ? 'Hubungi via WhatsApp'
                          : `Buka ${channel.channel_name}`}
                    </strong>
                    <small>
                      {channel.operator_name ?? channel.channel_name}
                      {channel.bot_flow_code ? ` · ${channel.bot_flow_code}` : ''}
                    </small>
                  </span>
                  <ExternalLink size={14} />
                </a>
              ))}
              <p className="channel-note">
                Transaksi dilakukan langsung dengan toko. DIGIXNUSA hanya
                mengarahkan ke kanal resmi penjual.
              </p>
            </div>
          ) : null}

          <Link href={`/stores/${product.store_slug}`} className="seller-card">
            <div className={`store-avatar tone-${toneFor(product.store_name)}`}>
              {initials(product.store_name)}
            </div>
            <div>
              <span className="tiny-label">Dijual oleh</span>
              <strong>{product.store_name}</strong>
              <span className="store-meta">
                <MapPin size={13} /> {product.market_name}
                {product.unit_code ? ` · ${product.unit_code}` : ''}
              </span>
            </div>
            <BadgeCheck size={18} className="verified-icon" />
          </Link>
        </div>
      </div>

      <section className="detail-section">
        <h2>Deskripsi produk</h2>
        <p>{product.description ?? 'Penjual belum menambahkan deskripsi produk.'}</p>
      </section>

      <section className="detail-section">
        <h2>Daftar harga</h2>
        <div className="table-card">
          <table className="price-table">
            <thead>
              <tr>
                <th>Tipe harga</th>
                <th>Harga</th>
                <th>Minimum</th>
                <th>Berlaku</th>
              </tr>
            </thead>
            <tbody>
              {product.prices.map((price) => (
                <tr key={price.price_id}>
                  <td>
                    <span className={`price-type price-${price.price_type.toLowerCase()}`}>
                      {priceLabel(price.price_type)}
                    </span>
                  </td>
                  <td>
                    <strong>{formatCurrency(price.amount)}</strong>
                  </td>
                  <td>{formatNumber(price.minimum_quantity)}</td>
                  <td>{price.valid_to ? `s.d. ${price.valid_to.slice(0, 10)}` : 'Aktif'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {related.data.filter((item) => item.product_id !== product.product_id).length > 0 ? (
        <section className="detail-section">
          <div className="section-head compact">
            <div>
              <h2>Produk lain dari {product.store_name}</h2>
            </div>
            <Link href={`/stores/${product.store_slug}`} className="section-link">
              Lihat toko <ArrowLeft size={14} className="flip" />
            </Link>
          </div>
          <div className="product-grid">
            {related.data
              .filter((item) => item.product_id !== product.product_id)
              .slice(0, 3)
              .map((item) => (
                <ProductCard key={item.product_id} product={item} />
              ))}
          </div>
        </section>
      ) : null}

      <p className="detail-footnote">
        <Package size={14} /> Harga dan ketersediaan dapat berubah. Konfirmasi
        stok langsung ke penjual sebelum membeli.
      </p>
    </div>
  );
}
