import { JalaliService } from './jalali.service';
describe('JalaliService', () => {
  const j = new JalaliService();
  it.each([
    ['2021-03-20', 1399, 12, 30],
    ['2021-03-21', 1400, 1, 1],
    ['2024-03-19', 1402, 12, 29],
    ['2025-03-20', 1403, 12, 30],
    ['2025-03-21', 1404, 1, 1],
  ] as const)('round trips %s', (iso, jy, jm, jd) => {
    expect(j.fromISO(iso)).toEqual({ jy, jm, jd });
    expect(j.toISO(jy, jm, jd)).toBe(iso);
  });
  it('rejects Esfand 30 in common years', () => expect(() => j.toISO(1402, 12, 30)).toThrow());
  it('uses local calendar date without converting midnight to UTC', () =>
    expect(j.fromISO('2025-03-21T00:00:00+03:30')).toEqual({ jy: 1404, jm: 1, jd: 1 }));
});
