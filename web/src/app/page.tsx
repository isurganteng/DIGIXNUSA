export const dynamic = 'force-dynamic';

import Link from 'next/link';
import {
  ArrowRight,
  BadgeCheck,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
} from 'lucide-react';
import { catalog } from '@/lib/api';
import { formatCurrency, formatNumber, initials, toneFor } from '@/lib/format';
import { MarketCard, ProductCard, StoreCard } from '@/components/cards';
import { SafeImage } from '@/components/safe-image';

export default async function HomePage() {
  const [categories, markets, stores, products] = await Promise.all([
    catalog.categories(),
    catalog.markets(),
    catalog.stores({ limit: 3 }),
    catalog.products({ limit: 8 }),
  ]);

  const totalStores = markets.data.reduce((sum, market) => sum + Number(market.store_count), 0);
  const heroProduct = products.data[0];
  const heroStore = stores.data[0];
  const heroMarket = markets.data[0];

  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <div className="hero-copy">
            <span className="eyebrow">
              <Sparkles size={14} /> Pasar digital Nusantara
            </span>
            <h1>
              Belanja dari kios lokal,
              <span> tanpa keliling pasar.</span>
            </h1>
            <p>
              Jelajahi produk, bandingkan harga, lihat denah kios, lalu hubungi
              penjual langsung lewat WhatsApp atau layanan Jastip.
            </p>

            <form action="/products" method="get" className="hero-search" role="search">
              <Search size={20} aria-hidden />
              <input
                type="search"
                name="q"
                placeholder="Mau cari apa hari ini? Contoh: nasi goreng"
                aria-label="Cari produk"
              />
              <button type="submit" className="btn btn-primary">
                Cari produk
              </button>
            </form>

            <div className="hero-chips">
              <span>Populer:</span>
              {categories.data.slice(0, 4).map((category) => (
                <Link key={category.category_id} href={`/products?category=${category.slug}`}>
                  {category.category_name}
                </Link>
              ))}
            </div>

            <div className="hero-stats">
              <div>
                <strong>{formatNumber(markets.data.length)}</strong>
                <span>Pasar</span>
              </div>
              <div>
                <strong>{formatNumber(totalStores)}</strong>
                <span>Toko</span>
              </div>
              <div>
                <strong>{formatNumber(products.meta.total)}</strong>
                <span>Produk</span>
              </div>
              <div>
                <strong>{formatNumber(categories.data.length)}</strong>
                <span>Kategori</span>
              </div>
            </div>
          </div>

          <div className="hero-visual" aria-hidden>
            <div className="hero-blob" />
            {heroProduct ? (
              <div className="floating-card floating-product">
                <div className={`thumb tone-${toneFor(heroProduct.product_name)}`}>
                  <span className="thumb-initials">{initials(heroProduct.product_name)}</span>
                  <SafeImage
                    src={heroProduct.image_url}
                    alt={heroProduct.product_name}
                    className="thumb-image"
                  />
                </div>
                <div>
                  <span className="tiny-label">{heroProduct.store_name}</span>
                  <strong>{heroProduct.product_name}</strong>
                  <span className="hero-price">
                    {formatCurrency(heroProduct.promo_price ?? heroProduct.retail_price)}
                  </span>
                </div>
              </div>
            ) : null}

            {heroStore ? (
              <div className="floating-card floating-store">
                <div className={`store-avatar tone-${toneFor(heroStore.store_name)}`}>
                  {initials(heroStore.store_name)}
                  <SafeImage src={heroStore.logo_url} alt={heroStore.store_name} className="avatar-image" />
                </div>
                <div>
                  <strong>{heroStore.store_name}</strong>
                  <span className="tiny-label">
                    {heroStore.market_name}
                    {heroStore.unit_code ? ` · ${heroStore.unit_code}` : ''}
                  </span>
                  <span className="tiny-badge">
                    <BadgeCheck size={13} /> Toko terverifikasi
                  </span>
                </div>
              </div>
            ) : null}

            {heroMarket ? (
              <div className="floating-card floating-market">
                <span className="market-icon">
                  <Store size={18} />
                </span>
                <div>
                  <strong>{heroMarket.name}</strong>
                  <span className="tiny-label">
                    <MapPin size={12} /> {heroMarket.city ?? 'Nusantara'}
                  </span>
                </div>
              </div>
            ) : null}

            <div className="floating-badge">
              <ShieldCheck size={16} />
              <span>Harga transparan</span>
            </div>
          </div>
        </div>
      </section>

      <section className="container section">
        <div className="section-head">
          <div>
            <h2>Jelajahi kategori</h2>
            <p>Temukan produk berdasarkan jenisnya.</p>
          </div>
          <Link href="/products" className="section-link">
            Semua produk <ArrowRight size={15} />
          </Link>
        </div>
        <div className="category-grid">
          {categories.data.map((category) => (
            <Link
              key={category.category_id}
              href={`/products?category=${category.slug}`}
              className={`category-card tone-${toneFor(category.category_name)}`}
            >
              <span className="category-initial">{initials(category.category_name)}</span>
              <div>
                <strong>{category.category_name}</strong>
                <span>Cari produk {category.category_name.toLowerCase()}</span>
              </div>
              <ArrowRight size={16} />
            </Link>
          ))}
        </div>
      </section>

      <section className="container section">
        <div className="section-head">
          <div>
            <h2>Pasar pilihan</h2>
            <p>Lihat denah dan toko yang tersedia di setiap pasar.</p>
          </div>
          <Link href="/markets" className="section-link">
            Semua pasar <ArrowRight size={15} />
          </Link>
        </div>
        <div className="market-grid">
          {markets.data.slice(0, 3).map((market) => (
            <MarketCard key={market.market_id} market={market} />
          ))}
        </div>
      </section>

      <section className="container section">
        <div className="section-head">
          <div>
            <h2>Toko yang bisa kamu kunjungi</h2>
            <p>Hubungi penjual langsung dari halaman toko.</p>
          </div>
          <Link href="/stores" className="section-link">
            Semua toko <ArrowRight size={15} />
          </Link>
        </div>
        <div className="store-grid">
          {stores.data.map((store) => (
            <StoreCard key={store.store_id} store={store} />
          ))}
        </div>
      </section>

      <section className="container section">
        <div className="section-head">
          <div>
            <h2>Produk terbaru</h2>
            <p>Pilihan terbaru dari kios-kios pasar.</p>
          </div>
          <Link href="/products" className="section-link">
            Lihat semua <ArrowRight size={15} />
          </Link>
        </div>
        <div className="product-grid">
          {products.data.map((product) => (
            <ProductCard key={product.product_id} product={product} />
          ))}
        </div>
      </section>

      <section className="container section">
        <div className="cta-banner">
          <div>
            <span className="eyebrow light">
              <Sparkles size={14} /> Untuk pemilik toko
            </span>
            <h2>Punya kios di pasar? Tampilkan daganganmu di DIGIXNUSA.</h2>
            <p>
              Kelola produk, harga, dan kanal pemesanan dari satu dashboard.
              Katalog mengarahkan pembeli langsung ke WhatsApp toko atau Jastip.
            </p>
          </div>
          <div className="cta-actions">
            <Link href="/markets" className="btn btn-light">
              Lihat pasar
            </Link>
            <Link href="/products" className="btn btn-ghost-light">
              Jelajahi katalog
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
