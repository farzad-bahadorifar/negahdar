import { globalSearch, upcomingWarranty } from './global-search';
import { partsMemory } from './parts-memory';
import type { Asset, ServiceLog, MaintenanceRule } from '../models/schema.models';
const base = { id: 'a', createdAt: '', updatedAt: '' };
const asset: Asset = {
  ...base,
  category: 'general',
  usageUnit: 'none',
  name: 'دستگاه',
  warrantyProvider: 'ضمانت',
  notes: 'اتاق',
  specs: [{ key: 'ظرفيت', value: '١۲ لیتر' }],
  parts: [{ id: 'p', name: 'صافی', brand: 'آبی', partCode: 'AB۱۲', note: 'یدکی' }],
};
const log: ServiceLog = {
  ...base,
  id: 'l',
  assetId: 'a',
  title: 'خرید',
  brand: 'آبي',
  partCode: 'ab١2',
  providerName: 'كارگاه',
  notes: 'رسید',
  ruleIds: ['r'],
  date: '2025-01-01',
  attachmentIds: ['old'],
  partsCost: 100,
};
const rule: MaintenanceRule = {
  ...base,
  id: 'r',
  title: 'تعویض',
  assetId: 'a',
  warningThresholdPercent: 85,
};
describe('global search', () => {
  it.each(['آبی', 'AB12', 'کارگاه', 'رسيد', 'تعويض', 'خرید'])('finds log by %s', (q) =>
    expect(globalSearch(q, [asset], [log], [rule])[0].log).toBe(log),
  );
  it.each(['دستگاه', 'ضمانت', 'اتاق', 'ظرفیت', '12 لیتر', 'صافي', 'يدكي', 'آبی', 'ab12'])(
    'finds asset details by %s',
    (q) => expect(globalSearch(q, [asset], [], [])).toHaveLength(1),
  );
  it('skips empty queries', () => expect(globalSearch(' ', [asset], [log], [])).toEqual([]));
});
describe('parts memory', () => {
  it('merges codes across scripts and keeps latest purchase and manual note', () => {
    const latest = {
      ...log,
      id: 'new',
      date: '2026-02-01',
      attachmentIds: ['photo'],
      laborCost: 30,
    };
    expect(partsMemory(asset, [latest, log])).toMatchObject([
      { name: 'صافی', note: 'یدکی', price: 130, date: latest.date, logId: 'new', receipt: 'photo' },
    ]);
  });
  it('matches normalized name and brand without code', () =>
    expect(partsMemory(asset, [{ ...log, title: 'صافي', partCode: undefined }])).toMatchObject([
      { partCode: 'AB۱۲', logId: 'l' },
    ]));
  it('keeps distinct codes and excludes unrelated records', () =>
    expect(
      partsMemory(asset, [
        { ...log, title: 'صافی', partCode: 'ZZ' },
        { ...log, assetId: 'other', partCode: 'Z' },
        { ...log, brand: '', partCode: '' },
      ]),
    ).toHaveLength(2));
});
it.each([-15, -14, 0, 30, 31])('warranty window at %i days', (days) => {
  const date = new Date(Date.UTC(2026, 0, 1 + days)).toISOString();
  expect(upcomingWarranty(date, new Date(2026, 0, 1))).toBe(
    days >= -14 && days <= 30 ? days : undefined,
  );
});
