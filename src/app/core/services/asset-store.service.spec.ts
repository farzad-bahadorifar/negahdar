import { TestBed } from '@angular/core/testing';
import { AssetStoreService, stamp } from './asset-store.service';
import { db } from '../db/negahdar.db';
import { Asset, ServiceLog, Attachment } from '../models/schema.models';
describe('AssetStoreService', () => {
  let s: AssetStoreService, a: Asset, l: ServiceLog, p: Attachment;
  beforeEach(async () => {
    s = TestBed.inject(AssetStoreService);
    await s.ready;
    a = {
      ...stamp(),
      name: 'آزمون',
      category: 'vehicle',
      usageUnit: 'km',
      currentUsage: 0,
      specs: [],
      parts: [],
    };
    await s.saveAsset(a, true);
    l = {
      ...stamp(),
      title: 'آزمون',
      assetId: a.id,
      date: '2025-03-21',
      usageAtService: 100,
      ruleIds: [s.currentRules()[0].id],
      attachmentIds: [],
    };
    p = { ...stamp(), logId: l.id, mimeType: 'image/jpeg', dataBase64: 'YQ==', sizeBytes: 1 };
  });
  const makeItem = () => ({
    ...stamp(),
    assetId: a.id,
    title: 'در عقب',
    kind: 'issue' as const,
    status: 'open' as const,
  });
  it('rolls back failed repairs, rejects stale submissions and retains multiple interventions', async () => {
    const source = makeItem();
    await s.saveItem(source);
    const convert = (resolve: boolean) =>
      s.saveLog(l, [], false, undefined, [], { source, resolve });
    await expect(
      s.saveLog(l, [{ ...p, sizeBytes: -1 }], true, undefined, [], { source, resolve: true }),
    ).rejects.toThrow();
    expect(await db.items.get(source.id)).toEqual(source);
    expect(await db.logs.count()).toBe(0);
    await convert(false);
    await expect(convert(false)).rejects.toThrow();
    expect(s.currentItems()[0].status).toBe('open');
    const next = { ...l, ...stamp() };
    await expect(
      s.saveLog(next, [], false, undefined, [], { source, resolve: true }),
    ).rejects.toThrow();
    await s.saveLog(next, [], false, undefined, [], { source: s.currentItems()[0], resolve: true });
    const closed = s.currentItems()[0];
    expect(closed.status).toBe('resolved');
    expect(s.logs().filter((x) => x.itemId === source.id)).toHaveLength(2);
    await s.deleteItem(closed);
    expect(s.logs()).toHaveLength(2);
    expect(s.logs().every((x) => !x.itemId)).toBe(true);
  });
  it('round trips a purchase once, and rejects broken references before replacing data', async () => {
    const source = { ...makeItem(), kind: 'purchase' as const, rawText: 'کالا بخرم' };
    await s.saveItem(source);
    expect(s.logs()).toEqual([]);
    const purchase = { ...l, partsCost: 200, laborCost: 0, ruleIds: [] };
    const buy = () => s.saveLog(purchase, [p], false, undefined, [], { source, resolve: true });
    const results = await Promise.allSettled([buy(), buy()]);
    expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    const snap = await s.backup.snapshot();
    expect(snap.data.logs).toHaveLength(1);
    const restore = (data: unknown) =>
      s.restore(new File([JSON.stringify({ ...snap, data })], 'test.json'));
    await expect(restore({ ...snap.data, items: [] })).rejects.toThrow();
    expect(await s.backup.snapshot().then((x) => x.data)).toEqual(snap.data);
    await s.deleteAsset(a.id);
    expect(s.items()).toEqual([]);
    await restore(snap.data);
    expect(s.currentItems()[0].status).toBe('resolved');
    expect(s.currentLogs()[0]).toMatchObject({ itemId: source.id, partsCost: 200 });
  });
  it('edits, dismisses, reopens and resolves without logs and protects owners', async () => {
    const x = makeItem();
    await expect(s.saveItem({ ...x, assetId: crypto.randomUUID() })).rejects.toThrow();
    await s.saveItem(x);
    const other = { ...a, ...stamp() };
    await s.saveAsset(other, true);
    await expect(
      s.saveLog({ ...l, assetId: other.id, ruleIds: [] }, [], false, undefined, [], {
        source: x,
        resolve: true,
      }),
    ).rejects.toThrow();
    await s.deleteAsset(other.id);
    for (const status of ['dismissed', 'open', 'resolved'] as const) {
      const row = s.items()[0];
      await s.saveItem(
        {
          ...row,
          title: 'ویرایش',
          status,
          resolvedAt: status === 'open' ? undefined : l.createdAt,
        },
        row,
      );
      expect(s.items()[0].status).toBe(status);
    }
    expect(s.logs()).toEqual([]);
  });
  it('distinguishes read-back failure from rollback and recovers without inserting again', async () => {
    const row = makeItem();
    const refresh = vi.spyOn(s, 'refresh').mockRejectedValueOnce(Error());
    await s.saveItem(row);
    expect(s.refreshFailed()).toBe(true);
    expect(await db.items.count()).toBe(1);
    refresh.mockRestore();
    await s.afterCommit();
    expect(s.refreshFailed()).toBe(false);
    expect(s.currentItems()).toEqual([row]);
  });
  it('rolls back replacement after tables were cleared and new records inserted', async () => {
    await s.saveLog(l, [p]);
    await s.saveItem(makeItem());
    const before = await s.backup.snapshot();
    const replacement = {
      ...before,
      data: { ...before.data, assets: [{ ...a, name: 'جایگزین' }], items: [] },
    };
    const fail = vi.spyOn(db.attachments, 'bulkAdd').mockRejectedValueOnce(Error('quota'));
    try {
      await expect(
        s.restore(new File([JSON.stringify(replacement)], 'restore.json')),
      ).rejects.toThrow();
      expect(fail).toHaveBeenCalledOnce();
      expect((await s.backup.snapshot()).data).toEqual(before.data);
    } finally {
      fail.mockRestore();
    }
  });
  it('does not fetch receipt data when capturing a note', async () => {
    const read = vi.spyOn(db.attachments, 'toArray');
    try {
      await s.saveItem(makeItem());
      expect(read).not.toHaveBeenCalled();
    } finally {
      read.mockRestore();
    }
  });
  it('prevents a missing odometer from replacing the last usage baseline', async () => {
    const source = makeItem();
    await s.saveItem(source);
    const rule = { ...s.currentRules()[0], intervalUsage: 5000 };
    await s.saveRule(rule);
    const attempt = { ...l, ruleIds: [rule.id], usageAtService: undefined };
    await expect(
      s.saveLog(attempt, [], false, undefined, [], { source, resolve: true }),
    ).rejects.toThrow();
    expect(await db.logs.count()).toBe(0);
    expect(await db.items.get(source.id)).toEqual(source);
  });
  afterEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });
  it('seeds eight neutral rules and persists preferences', async () => {
    expect(s.currentRules()).toHaveLength(8);
    expect(s.health(a).every((r) => r.status === 'unset')).toBe(true);
    await s.setTheme('dark');
    expect((await db.meta.get('theme'))?.value).toBe('dark');
    expect((await db.meta.get('lastActiveAssetId'))?.value).toBe(a.id);
  });
  it('updates odometer, part and log together', async () => {
    const part = { id: crypto.randomUUID(), name: l.title, partCode: 'TEST' };
    await s.saveLog(l, [p], true, part);
    expect(s.active().currentUsage).toBe(100);
    expect(s.active().parts).toEqual([part]);
    expect(s.currentLogs()[0].attachmentIds).toEqual([p.id]);
    await s.deleteRule(l.ruleIds[0]);
    expect(s.currentLogs()[0].ruleIds).toEqual([]);
    await s.deleteLog(l.id);
    expect(s.photos()).toEqual([]);
  });
  it('rolls back if an attachment fails validation', async () => {
    await expect(s.saveLog(l, [{ ...p, sizeBytes: -1 }], true)).rejects.toThrow();
    expect((await db.assets.get(a.id))?.currentUsage).toBe(0);
    expect(await db.logs.count()).toBe(0);
  });
  it('persists and clears optional asset photoBase64 in edit mode', async () => {
    const photoData = 'data:image/jpeg;base64,YQ==';
    await s.saveAsset({ ...s.active(), photoBase64: photoData }, false);
    expect(s.active().photoBase64).toBe(photoData);
    expect((await db.assets.get(a.id))?.photoBase64).toBe(photoData);

    await s.saveAsset({ ...s.active(), photoBase64: undefined }, false);
    expect(s.active().photoBase64).toBeUndefined();
    expect((await db.assets.get(a.id))?.photoBase64).toBeUndefined();
  });

  it('deletes only the owned records', async () => {
    await s.saveLog(l, [p]);
    await s.saveAsset({ ...a, id: crypto.randomUUID(), category: 'general' }, true);
    await s.deleteAsset(a.id);
    expect(s.assets()).toHaveLength(1);
    expect(s.rules().length + s.logs().length + s.photos().length).toBe(0);
  });
});

it('starts only timed template rules without inserting a log', async () => {
  const store = TestBed.inject(AssetStoreService);
  await store.ready;
  const a: Asset = {
    ...stamp(),
    name: 'آزمون',
    category: 'vehicle',
    usageUnit: 'km',
    currentUsage: 20,
    specs: [],
    parts: [],
  };
  await store.saveAsset(a, true, undefined, '2025-01-01');
  expect(store.currentLogs()).toEqual([]);
  for (const rule of store.currentRules()) {
    expect(rule.baselineDate).toBe(rule.intervalDays ? '2025-01-01' : undefined);
    expect(rule.baselineUsage).toBe(rule.intervalDays ? 20 : undefined);
  }
  await store.deleteAsset(a.id);
});
