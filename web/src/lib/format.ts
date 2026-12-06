const numberFormatter = new Intl.NumberFormat('id-ID');
const currencyFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

export function formatNumber(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return '0';
  return numberFormatter.format(Number(value));
}

export function formatCurrency(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  return currencyFormatter.format(Number(value));
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date(value));
}

export const PRICE_LABELS: Record<string, string> = {
  RETAIL: 'Harga retail',
  WHOLESALE: 'Harga grosir',
  PROMO: 'Harga promo',
  SPECIAL: 'Harga khusus',
};

export function priceLabel(type: string): string {
  return PRICE_LABELS[type] ?? type;
}

export function unitTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    KIOS: 'Kios',
    LOS: 'Los',
    COUNTER: 'Counter',
    BOOTH: 'Booth',
    OTHER: 'Unit',
  };
  return labels[type] ?? type;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');
}

const TONES = [
  'teal',
  'amber',
  'indigo',
  'rose',
  'sky',
  'lime',
  'violet',
  'orange',
] as const;

export function toneFor(seed: string): (typeof TONES)[number] {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 997;
  return TONES[hash % TONES.length]!;
}
