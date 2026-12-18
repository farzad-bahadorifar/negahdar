import { TestBed } from '@angular/core/testing';
import { costDraft, costFields, decompose, nextReminder } from './core/services/log-entry';
import { AssetStoreService, stamp } from './core/services/asset-store.service';
import { ServiceLog } from './core/models/schema.models';
import { JalaliDateField } from './jalali-date-field';
import { ConfirmService } from './ui';
import { QuickLog } from './quick-log';
import { db } from './core/db/negahdar.db';
const log: ServiceLog = {
  ...stamp(),
  assetId: crypto.randomUUID(),
  title: 'آزمون',
  ruleIds: [],
  date: '2026-03-20',
  attachmentIds: [],
};
it('keeps an omitted amount distinct from zero', () => {
  expect(costFields(false, undefined).totalCost).toBeUndefined();
  expect(costFields(false, 0)).toEqual({ partsCost: 0, laborCost: 0, totalCost: 0 });
  expect(costFields(false, 120)).toEqual({ partsCost: 120, laborCost: 0, totalCost: 120 });
});
it('round trips a split legacy amount without changing labor', () => {
  const entry = { ...log, partsCost: 100, laborCost: 25 };
  const draft = costDraft(entry);
  expect(draft).toEqual({ split: true, total: 125 });
  expect(costFields(draft.split, draft.total, entry.partsCost, entry.laborCost)).toEqual({
    partsCost: 100,
    laborCost: 25,
    totalCost: 125,
  });
});
it.each([
  [180, 6, 30],
  [365, 1, 365],
  [45, 45, 1],
  [1095, 3, 365],
  [360, 12, 30],
])('round trips %i days', (days, count, factor) => {
  const x = decompose(days);
  expect(x).toEqual({ count, factor });
  expect(x.count! * x.factor).toBe(days);
});
it('ignores stale reminder choice when a rule is selected', () =>
  expect(nextReminder({ ...log, ruleIds: ['r'] }, 90)).toEqual([]));
it('persists a one-off and a scheduled purchase, automatically increasing usage only', async () => {
  const store = TestBed.inject(AssetStoreService);
  await store.ready;
  await store.saveAsset(
    {
      ...stamp(),
      id: log.assetId,
      name: 'آزمون',
      category: 'general',
      usageUnit: 'km',
      currentUsage: 20,
      specs: [],
      parts: [],
    },
    true,
  );
  try {
    const make = () => {
      const q = TestBed.runInInjectionContext(() => new QuickLog());
      q.ngOnInit();
      q.entry.title = log.title;
      return q;
    };
    const q = make();
    expect(q.entry.usageAtService).toBe(20);
    q.entry.usageAtService = 30;
    q.cost.total = 123;
    q.entry.brand = 'آزمون';
    await q.save();
    expect(store.currentRules()).toHaveLength(0);
    expect(store.currentLogs()[0]).toMatchObject({ totalCost: 123, laborCost: 0, partsCost: 123 });
    expect(store.active().parts).toEqual([]);
    const second = make();
    second.entry.usageAtService = 10;
    second.next = 180;
    await second.save();
    expect(store.active().currentUsage).toBe(30);
    expect(store.currentRules()).toHaveLength(1);
    const r = store.currentRules()[0];
    expect(r.intervalDays).toBe(180);
    expect(store.currentLogs().find((l) => l.id === second.entry.id)?.ruleIds).toEqual([r.id]);
    expect(store.health(store.active())[0].status).toBe('ok');
  } finally {
    await store.deleteAsset(log.assetId);
    await db.meta.clear();
  }
});
it('allows leap Esfand, clamps day on year change and cancels without changing the model', () => {
  const field = TestBed.runInInjectionContext(() => new JalaliDateField());
  let value: string | undefined;
  field.registerOnChange((s) => (value = s));
  field.writeValue('2025-03-20');
  field.open();
  expect(field.days()).toHaveLength(30);
  field.accept();
  expect(value).toBe('2025-03-20');
  field.open();
  field.year(1402);
  expect(field.days()).toHaveLength(29);
  expect(field.jd).toBe(29);
  field.show.set(false);
  expect(value).toBe('2025-03-20');
  field.open();
  field.year(1402);
  field.accept();
  expect(value).toBe('2024-03-19');
  field.commit(undefined);
  expect(value).toBeUndefined();
});
it.each([true, false])('resolves confirmation %s and clears state', async (ok) => {
  const c = new ConfirmService();
  const result = c.ask('حذف شود؟');
  expect(c.pending()?.danger).toBe(true);
  c.finish(ok);
  expect(await result).toBe(ok);
  expect(c.pending()).toBeNull();
});
