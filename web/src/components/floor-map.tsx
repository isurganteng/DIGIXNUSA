'use client';

import { useMemo, useState } from 'react';
import { Ruler, Store } from 'lucide-react';
import type { MapFloor, MapUnit } from '@/lib/api';
import { formatNumber, unitTypeLabel } from '@/lib/format';

interface Point {
  x: number;
  y: number;
}

function geometryPoints(unit: MapUnit): Point[] {
  const coordinates = unit.geometry?.coordinates?.[0] ?? [];
  return coordinates.map(([x, y]) => ({ x: Number(x), y: Number(y) }));
}

function centroid(points: Point[]): Point {
  const total = points.reduce(
    (acc, point) => ({ x: acc.x + point.x, y: acc.y + point.y }),
    { x: 0, y: 0 },
  );
  return { x: total.x / points.length, y: total.y / points.length };
}

const STATUS_LABEL: Record<string, string> = {
  AVAILABLE: 'Tersedia',
  OCCUPIED: 'Terisi',
  INACTIVE: 'Tidak aktif',
};

export function FloorMap({ floor }: { floor: MapFloor }) {
  const units = useMemo(() => floor.units.filter((unit) => unit.geometry), [floor.units]);
  const [selectedId, setSelectedId] = useState<string | null>(units[0]?.unitId ?? null);

  const selected = units.find((unit) => unit.unitId === selectedId) ?? units[0] ?? null;

  const bounds = useMemo(() => {
    const points = units.flatMap(geometryPoints);
    if (points.length === 0) return null;
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const maxX = Math.max(...xs);
    const maxY = Math.max(...ys);
    const pad = Math.max(6, Math.max(maxX - minX, maxY - minY) * 0.06);
    return {
      x: minX - pad,
      y: minY - pad,
      width: Math.max(1, maxX - minX + pad * 2),
      height: Math.max(1, maxY - minY + pad * 2),
    };
  }, [units]);

  if (units.length === 0 || !bounds) {
    return (
      <div className="floor-map-empty">
        <Store size={28} />
        <span>Denah polygon belum tersedia untuk lantai ini.</span>
      </div>
    );
  }

  return (
    <div className="floor-map">
      <div className="floor-map-canvas">
        <svg
          viewBox={`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`}
          className="floor-svg"
          role="img"
          aria-label={`Denah ${floor.floorName}`}
        >
          <defs>
            <pattern id={`grid-${floor.floorId}`} width="12" height="12" patternUnits="userSpaceOnUse">
              <path d="M 12 0 L 0 0 0 12" fill="none" stroke="#e2e8f0" strokeWidth="0.35" />
            </pattern>
          </defs>
          <rect
            x={bounds.x}
            y={bounds.y}
            width={bounds.width}
            height={bounds.height}
            fill={`url(#grid-${floor.floorId})`}
          />
          {units.map((unit) => {
            const points = geometryPoints(unit);
            const pointString = points.map((point) => `${point.x},${point.y}`).join(' ');
            const label = centroid(points);
            const isSelected = unit.unitId === selected?.unitId;
            return (
              <g
                key={unit.unitId}
                className={`unit-shape status-${unit.status.toLowerCase()} ${isSelected ? 'selected' : ''}`}
                onClick={() => setSelectedId(unit.unitId)}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') setSelectedId(unit.unitId);
                }}
              >
                <polygon points={pointString} />
                <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="middle">
                  {unit.unitCode}
                </text>
              </g>
            );
          })}
        </svg>

        <div className="map-legend">
          <span><i className="dot available" /> Tersedia</span>
          <span><i className="dot occupied" /> Terisi</span>
          <span><i className="dot inactive" /> Tidak aktif</span>
        </div>
      </div>

      <aside className="map-panel">
        <span className="tiny-label">Unit terpilih</span>
        {selected ? (
          <>
            <strong className="map-unit-code">{selected.unitCode}</strong>
            <span className="map-unit-name">{selected.unitName ?? unitTypeLabel(selected.unitType)}</span>
            <span className={`badge ${selected.status === 'AVAILABLE' ? 'badge-soft' : 'badge-muted'}`}>
              {STATUS_LABEL[selected.status] ?? selected.status}
            </span>
            <dl className="map-facts">
              <div>
                <dt>Tipe</dt>
                <dd>{unitTypeLabel(selected.unitType)}</dd>
              </div>
              <div>
                <dt>Luas</dt>
                <dd>
                  {selected.areaSqm ? (
                    <>
                      <Ruler size={12} /> {formatNumber(selected.areaSqm)} m²
                    </>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
            </dl>
            <p className="map-hint">Klik unit lain pada denah untuk melihat detail.</p>
          </>
        ) : null}
      </aside>
    </div>
  );
}
