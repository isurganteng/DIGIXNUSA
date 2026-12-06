export const dynamic = 'force-dynamic';

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowRight,
  BadgeCheck,
  ExternalLink,
  MapPin,
  MessageCircle,
  Package,
  ShoppingBag,
  Store as StoreIcon,
} from 'lucide-react';
import { ApiError, catalog } from '@/lib/api';
import { formatNumber, initials, toneFor } from '@/lib/format';
import { ProductCard } from '@/components/cards';
import { SafeImage } from '@/components/safe-image';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  try {
    const { slug } = await params;
    const store = await catalog.store(slug);
    const siteUrl = (process.env.SITE_URL ?? 'http://localhost:3001').replace(/\/+$/, '');
    return {
      title: store.store_name,
      description:
        store.description ??
        `${store.store_name} di ${store.market_name}. Lihat produk dan hubungi penjual.`,
      alternates: { canonical: `${siteUrl}/stores/${store.slug}` },
    };
  } catch {
    return { title: 'Toko tidak ditemukan' };
  }
}

export default async function StoreDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let store;
  try {
    store = await catalog.store(slug);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  const products = await catalog.products({ storeSlug: slug, limit: 24 });
  const channels = store.orderingChannels.filter((channel) => channel.redirectUrl);
  const siteUrl = (process.env.SITE_URL ?? 'http://localhost:3001').replace(/\/+$/, '');
  const storeUrl = `${siteUrl}/stores/${store.slug}`;

  const storeJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Store',
    name: store.store_name,
    description: store.description ?? undefined,
    url: storeUrl,
    image: store.logo_url ?? undefined,
    address: {
      '@type': 'PostalAddress',
      streetAddress: store.market_address ?? undefined,
      addressLocality: store.city ?? undefined,
      addressRegion: store.province ?? undefined,
      addressCountry: 'ID',
    },
    containedInPlace: {
      '@type': 'ShoppingCenter',
      name: store.market_name,
    },
  };

  return (
    <div className="container page-shell">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(storeJsonLd) }}
      />
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/">Beranda</Link>
        <span>/</span>
        <Link href="/stores">Toko</Link>
        <span>/</span>
        <span>{store.store_name}</span>
      </nav>

      <section className={`store-hero tone-${toneFor(store.store_name)}`}>
        <div className="store-hero-main">
          <div className={`store-avatar xl tone-${toneFor(store.store_name)}`}>
            {initials(store.store_name)}
            <SafeImage src={store.logo_url} alt={store.store_name} className="avatar-image" />
          </div>
          <div className="store-hero-copy">
            <span className="badge badge-light">
              <BadgeCheck size={13} /> Toko terverifikasi
            </span>
            <h1>{store.store_name}</h1>
            <p className="store-location">
              <MapPin size={15} />
              {store.market_name}
              {store.unit_code ? ` · ${store.unit_code}` : ''}
              {store.floor_name ? ` · ${store.floor_name}` : ''}
            </p>
            <p className="store-desc">
              {store.description ?? 'Penjual belum menambahkan deskripsi toko.'}
            </p>
          </div>
        </div>

        <div className="store-hero-side">
          <div className="store-stat">
            <Package size={18} />
            <div>
              <strong>{formatNumber(products.meta.total)}</strong>
              <span>Produk aktif</span>
            </div>
          </div>
          <Link href={`/markets/${store.market_slug}`} className="store-stat link">
            <StoreIcon size={18} />
            <div>
              <strong>Lihat denah</strong>
              <span>{store.market_name}</span>
            </div>
            <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      {channels.length > 0 ? (
        <section className="store-channels">
          <span className="channel-label">Hubungi toko melalui</span>
          <div className="channel-row">
            {channels.map((channel) => (
              <a
                key={channel.store_channel_id}
                href={channel.redirectUrl ?? '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="channel-btn"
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
                        ? 'WhatsApp toko'
                        : channel.channel_name}
                  </strong>
                  <small>{channel.operator_name ?? channel.channel_name}</small>
                </span>
                <ExternalLink size={14} />
              </a>
            ))}
          </div>
        </section>
      ) : null}

      <section className="section flush">
        <div className="section-head">
          <div>
            <h2>Produk dari {store.store_name}</h2>
            <p>{formatNumber(products.meta.total)} produk tersedia.</p>
          </div>
          <Link href={`/products?q=${encodeURIComponent(store.store_name)}`} className="section-link">
            Cari di katalog <ArrowRight size={15} />
          </Link>
        </div>

        {products.data.length === 0 ? (
          <div className="empty-state">
            <Package size={38} />
            <h2>Belum ada produk</h2>
            <p>Toko ini belum mempublikasikan produk.</p>
          </div>
        ) : (
          <div className="product-grid">
            {products.data.map((product) => (
              <ProductCard key={product.product_id} product={product} />
            ))}
          </div>
        )}
      </section>

      <p className="detail-footnote">
        <StoreIcon size={14} /> Katalog ini hanya menampilkan produk. Pembayaran
        dan pengiriman diproses oleh toko atau operator Jastip.
      </p>
    </div>
  );
}
