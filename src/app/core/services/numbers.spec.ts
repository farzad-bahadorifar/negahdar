import {
  parseNumber,
  fa,
  formatNumericInput,
  formatNumberForInput,
  formatReadableCurrency,
  formatIntervalDays,
} from './numbers';

describe('numeric input and currency formatting', () => {
  it.each([
    ['۷۸,۰۰۰', 78000],
    ['21٬۳۰۰', 21300],
    ['0', 0],
    ['۳٫۵', 3.5],
    ['١٢', 12],
    ['', undefined],
  ] as const)('parses %s', (s, n) => expect(parseNumber(s)).toBe(n));

  it('rejects invalid entries', () => {
    for (const s of ['-2', '۱۲x', '۱.۲.۳']) expect(parseNumber(s)).toBeNaN();
  });

  it('formats Persian digits', () => expect(fa(12345)).toBe('۱۲٬۳۴۵'));

  it('formats live inputs with 3-digit Persian separators across Persian/Arabic/English digits', () => {
    expect(formatNumericInput('18000000')).toEqual({
      display: '۱۸٬۰۰۰٬۰۰۰',
      value: 18000000,
    });
    expect(formatNumericInput('۷۸۳۵۰')).toEqual({
      display: '۷۸٬۳۵۰',
      value: 78350,
    });
    expect(formatNumericInput('١٢٣٤٥٦٧')).toEqual({
      display: '۱٬۲۳۴٬۵۶۷',
      value: 1234567,
    });
    expect(formatNumericInput('0075')).toEqual({
      display: '۷۵',
      value: 75,
    });
    expect(formatNumericInput('')).toEqual({
      display: '',
      value: undefined,
    });
  });

  it('supports decimal live formatting when enabled', () => {
    expect(formatNumericInput('1234.', true)).toEqual({
      display: '۱٬۲۳۴٫',
      value: 1234,
    });
    expect(formatNumericInput('۱۲۳۴٫۵', true)).toEqual({
      display: '۱٬۲۳۴٫۵',
      value: 1234.5,
    });
    expect(formatNumericInput('1234.5', false)).toEqual({
      display: '۱۲٬۳۴۵',
      value: 12345,
    });
    expect(formatNumberForInput(78350.5, true)).toBe('۷۸٬۳۵۰٫۵');
  });

  it('formats compact Persian currency hints for >= 1,000,000 تومان', () => {
    expect(formatReadableCurrency(undefined)).toBe('');
    expect(formatReadableCurrency(999999)).toBe('');
    expect(formatReadableCurrency(1_000_000)).toBe('۱ میلیون تومان');
    expect(formatReadableCurrency(18_000_000)).toBe('۱۸ میلیون تومان');
    expect(formatReadableCurrency(26_400_000)).toBe('۲۶٫۴ میلیون تومان');
    expect(formatReadableCurrency(1_250_000)).toBe('۱٫۲۵ میلیون تومان');
    expect(formatReadableCurrency(1_500_000_000)).toBe('۱٫۵ میلیارد تومان');
  });

  it('formats day intervals cleanly', () => {
    expect(formatIntervalDays(180)).toBe('۶ ماه');
    expect(formatIntervalDays(365)).toBe('۱ سال');
    expect(formatIntervalDays(1080)).toBe('۳ سال');
    expect(formatIntervalDays(45)).toBe('۴۵ روز');
  });
});
