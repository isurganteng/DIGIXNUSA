export const dynamic = 'force-dynamic';

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Building2, Layers, MapPin, Store } from 'lucide-react';
import { ApiError, catalog } from '@/lib/api';
import { formatNumber, unitTypeLabel } from '@/lib/format';
import { FloorMap } from '@/components/floor-map';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  try {
    const { slug } = await params;
    const market = await catalog.market(slug);
    return {
      title: market.name,
      description: `Denah dan daftar kios di ${market.name}, ${market.city ?? 'Nusantara'}.`,
    };
  } catch {
    return { title: 'Pasar tidak ditemukan' };
  }
}

export default async function MarketDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let market;
  try {
    market = await catalog.market(slug);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  const map = await catalog.marketMap(slug);
  const totalUnits = map.floors.reduce((sum, floor) => sum + floor.units.length, 0);

  return (
    <div className="container page-shell">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/">Beranda</Link>
        <span>/</span>
        <Link href="/markets">Pasar</Link>
        <span>/</span>
        <span>{market.name}</span>
      </nav>

      <section className="market-hero">
        <div className="market-hero-copy">
          <span className="eyebrow">
            <Building2 size={14} /> Pasar digital
          </span>
          <h1>{market.name}</h1>
          <p className="market-location">
            <MapPin size={15} />
            {[market.address, market.city, market.province].filter(Boolean).join(', ') ||
              'Alamat belum diisi'}
          </p>
          <div className="market-hero-stats">
            <div>
              <strong>{formatNumber(market.floors.length)}</strong>
              <span>Lantai</span>
            </div>
            <div>
              <strong>{formatNumber(totalUnits)}</strong>
              <span>Unit kios</span>
            </div>
            <div>
              <strong>{formatNumber(market.floors.reduce((sum, floor) => sum + Number(floor.unit_count), 0))}</strong>
              <span>Unit terdaftar</span>
            </div>
          </div>
        </div>
        <Link href={`/stores?market=${market.slug}`} className="market-hero-action">
          <Store size={18} />
          <span>
            Lihat toko di pasar ini
            <ArrowRight size={15} />
          </span>
        </Link>
      </section>

      {map.floors.length === 0 ? (
        <div className="empty-state">
          <Layers size={38} />
          <h2>Denah belum tersedia</h2>
          <p>Pasar ini belum memiliki lantai atau unit yang dipublikasikan.</p>
        </div>
      ) : (
        map.floors.map((floor) => (
          <section key={floor.floorId} className="floor-section">
            <div className="section-head">
              <div>
                <span className="eyebrow">
                  <Layers size={14} /> Lantai {floor.levelNo}
                </span>
                <h2>{floor.floorName}</h2>
                <p>
                  {formatNumber(floor.units.length)} unit
                  {floor.map ? ` · versi peta ${floor.map.mapVersion}` : ''}
                  {floor.map?.mapName ? ` · ${floor.map.mapName}` : ''}
                </p>
              </div>
            </div>

            <FloorMap floor={floor} />

            {floor.units.length > 0 ? (
              <div className="unit-chip-row">
                {floor.units.map((unit) => (
                  <span key={unit.unitId} className="unit-chip">
                    <strong>{unit.unitCode}</strong>
                    {unitTypeLabel(unit.unitType)}
                    {unit.status === 'AVAILABLE' ? (
                      <em className="unit-available">tersedia</em>
                    ) : null}
                  </span>
                ))}
              </div>
            ) : null}
          </section>
        ))
      )}
    </div>
  );
}
