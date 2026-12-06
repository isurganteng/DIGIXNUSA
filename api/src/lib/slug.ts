export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 150);
}

export function uniqueSlug(base: string, attempt: number): string {
  if (attempt === 0) return base;
  return `${base}-${attempt + 1}`.slice(0, 160);
}
