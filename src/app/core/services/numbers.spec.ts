import { parseNumber, fa } from './numbers';
describe('numeric input', () => {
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
});
