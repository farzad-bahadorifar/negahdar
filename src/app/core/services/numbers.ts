const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export const latin = (s: string) => s.replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 15));

export const toPersianDigits = (s: string) => s.replace(/\d/g, (d) => PERSIAN_DIGITS[+d]);

export function parseNumber(value: unknown) {
  const str = latin(String(value ?? ''))
    .trim()
    .replace(/[٬,]/g, '')
    .replace('٫', '.');
  if (!str) return undefined;
  return /^\d+(\.\d+)?$/.test(str) && Number(str) <= Number.MAX_SAFE_INTEGER ? Number(str) : NaN;
}

const fmt = new Intl.NumberFormat('fa-IR');
const compactFmt = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 });

export const fa = (n?: number) => (n == null || Number.isNaN(n) ? '—' : fmt.format(n));

export const unit = { none: '', km: 'کیلومتر', hours: 'ساعت' };

export function formatNumericInput(
  raw: string,
  allowDecimal = false,
): { display: string; value: number | undefined } {
  const normalized = latin(raw).replace(/٫/g, '.');
  let intPart = '';
  let decPart = '';
  let seenDot = false;

  for (const ch of normalized) {
    if (ch >= '0' && ch <= '9') {
      if (seenDot) decPart += ch;
      else intPart += ch;
    } else if (allowDecimal && ch === '.' && !seenDot) {
      seenDot = true;
    }
  }

  if (!intPart && !seenDot) return { display: '', value: undefined };

  const cleanInt = (intPart.replace(/^0+(?=\d)/, '') || '0').slice(0, 15);
  const groupedInt = cleanInt.replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  const displayInt = toPersianDigits(groupedInt);

  if (seenDot) {
    const cleanDec = decPart.slice(0, 4);
    const numStr = cleanDec ? `${cleanInt}.${cleanDec}` : cleanInt;
    const numeric = Number(numStr);
    return {
      display: `${displayInt}٫${toPersianDigits(cleanDec)}`,
      value: Number.isFinite(numeric) && numeric <= Number.MAX_SAFE_INTEGER ? numeric : undefined,
    };
  }

  const numeric = Number(cleanInt);
  return {
    display: displayInt,
    value: Number.isFinite(numeric) && numeric <= Number.MAX_SAFE_INTEGER ? numeric : undefined,
  };
}

export function formatNumberForInput(value?: number | null, allowDecimal = false): string {
  if (value == null || !Number.isFinite(value) || value < 0) return '';
  return formatNumericInput(String(value), allowDecimal).display;
}

export function formatReadableCurrency(amount?: number): string {
  if (amount == null || !Number.isFinite(amount) || amount < 1_000_000) return '';
  if (amount >= 1_000_000_000) {
    const billions = Math.round((amount / 1_000_000_000) * 100) / 100;
    return `${compactFmt.format(billions)} میلیارد تومان`;
  }
  const millions = Math.round((amount / 1_000_000) * 100) / 100;
  return `${compactFmt.format(millions)} میلیون تومان`;
}

export function formatIntervalDays(days: number): string {
  if (days % 365 === 0) return fa(days / 365) + ' سال';

  if (days % 360 === 0) return fa(days / 360) + ' سال';
  if (days % 30 === 0) return `${fa(days / 30)} ماه`;
  return `${fa(days)} روز`;
}
