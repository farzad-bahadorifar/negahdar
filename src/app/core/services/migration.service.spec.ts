import { MigrationService } from './migration.service';
import { BackupService } from './backup.service';
import { db } from '../db/negahdar.db';
import { generalTemplate } from '../templates/asset-templates';

const service = new MigrationService();
const date = new Date().toISOString();
const backup = {
  app: 'negahdar',
  schemaVersion: 1,
  exportedAt: date,
  data: { assets: [], rules: [], logs: [], attachments: [] },
};

describe('MigrationService', () => {
  it('reads v1', () =>
    expect(service.migrateBackup(JSON.stringify(backup))).toEqual({
      ...backup,
      schemaVersion: 2,
      data: { ...backup.data, items: [] },
    }));
  it.each([0, 3, 1.5, '1'])('rejects version %s', (schemaVersion) =>
    expect(() => service.migrateBackup({ ...backup, schemaVersion })).toThrow(),
  );
  it('rejects malformed JSON', () => expect(() => service.migrateBackup('{')).toThrow());
  it('validates records', () =>
    expect(() =>
      service.migrateBackup({ ...backup, data: { ...backup.data, assets: [{}] } }),
    ).toThrow());
});

it('round trips assets with optional photoBase64 and legacy assets through IndexedDB', async () => {
  const b = new BackupService(service);
  const legacyAsset = {
    id: crypto.randomUUID(),
    category: generalTemplate().category,
    usageUnit: 'none',
    name: 'آزمون قدیمی',
    specs: [],
    parts: [],
    createdAt: date,
    updatedAt: date,
  };
  const photoAsset = {
    id: crypto.randomUUID(),
    category: 'motorcycle' as const,
    usageUnit: 'km' as const,
    currentUsage: 42000,
    warrantyPhotoBase64: 'data:image/webp;base64,YQ==',
    photoBase64: 'data:image/jpeg;base64,YQ==',
    purchaseDate: '2024-03-20',
    warrantyUntil: '2027-03-20',
    warrantyProvider: 'شرکت آزمون',
    name: 'موتور با عکس و گارانتی',
    specs: [],
    parts: [],
    createdAt: date,
    updatedAt: date,
  };

  const baseline = {
    id: crypto.randomUUID(),
    assetId: photoAsset.id,
    baselineDate: '2024-03-20',
    baselineUsage: 0,
    title: 'آزمون',
    intervalDays: 30,
    warningThresholdPercent: 85,
    createdAt: date,
    updatedAt: date,
  };
  const file = new File(
    [
      JSON.stringify({
        ...backup,
        data: { ...backup.data, rules: [baseline], assets: [legacyAsset, photoAsset] },
      }),
    ],
    'test.negahdar.json',
  );
  await b.importFile(file);
  await expect(b.importFile(new File(['{}'], 'bad'))).rejects.toThrow();

  const snapshot = await b.snapshot();
  expect(snapshot.data.assets).toHaveLength(2);
  expect(snapshot.data.assets).toEqual(expect.arrayContaining([legacyAsset, photoAsset]));
  expect(snapshot.data.rules).toEqual([baseline]);
  expect(snapshot.schemaVersion).toBe(2);
  expect(snapshot.data.items).toEqual([]);
  const record = {
    id: crypto.randomUUID(),
    assetId: photoAsset.id,
    kind: 'action',
    status: 'open',
    title: 'فردا',
    createdAt: date,
    updatedAt: date,
  };
  const restore = (items: unknown[]) =>
    b.importFile(
      new File([JSON.stringify({ ...snapshot, data: { ...snapshot.data, items } })], 'backup.json'),
    );
  await restore([record]);
  await expect(restore([record, record])).rejects.toThrow();
  await expect(restore([{ ...record, assetId: crypto.randomUUID() }])).rejects.toThrow();
  expect(await db.items.toArray()).toEqual([record]);
  await b.importFile(file);
  expect(await db.items.count()).toBe(0);
  await db.delete();
});
