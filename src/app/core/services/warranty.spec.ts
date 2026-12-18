import { getWarrantyStatus } from './warranty';

describe('getWarrantyStatus', () => {
  const now = new Date(2026, 2, 10); // 2026-03-10

  it('returns null when warranty date is absent or invalid', () => {
    expect(getWarrantyStatus(undefined, now)).toBeNull();
    expect(getWarrantyStatus('not-a-date', now)).toBeNull();
  });

  it('detects expired and expiring warranties', () => {
    expect(getWarrantyStatus('2026-03-09', now)).toMatchObject({
      state: 'expired',
      tone: 'unset',
      label: 'گارانتی به پایان رسیده',
    });
    expect(getWarrantyStatus('2026-03-10', now)).toMatchObject({
      state: 'expiring',
      tone: 'soon',
      label: 'امروز پایان گارانتی',
    });
    expect(getWarrantyStatus('2026-03-25', now)).toMatchObject({
      state: 'expiring',
      tone: 'soon',
      daysRemaining: 15,
      label: '۱۵ روز تا پایان گارانتی',
    });
  });

  it('formats active warranties in months and years', () => {
    expect(getWarrantyStatus('2026-08-10', now)).toMatchObject({
      state: 'active',
      tone: 'ok',
      label: '۵ ماه تا پایان گارانتی',
    });
    expect(getWarrantyStatus('2027-05-15', now)).toMatchObject({
      state: 'active',
      tone: 'ok',
      label: '۱ سال و ۲ ماه تا پایان گارانتی',
    });
  });
});
