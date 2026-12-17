export const latin = (s: string) => s.replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 15));
export function parseNumber(value: unknown) {
  const str = latin(String(value ?? ''))
    .trim()
    .replace(/[٬,]/g, '')
    .replace('٫', '.');
  if (!str) return undefined;
  return /^\d+(\.\d+)?$/.test(str) && Number(str) <= Number.MAX_SAFE_INTEGER ? Number(str) : NaN;
}
const fmt = new Intl.NumberFormat('fa-IR');
export const fa = (n?: number) => (n == null ? '—' : fmt.format(n));
export const unit = { none: '', km: 'کیلومتر', hours: 'ساعت' };
