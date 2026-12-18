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
