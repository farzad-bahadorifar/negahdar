import 'fake-indexeddb/auto';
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
  it('reads v1', () => expect(service.migrateBackup(JSON.stringify(backup))).toEqual(backup));
  it.each([0, 2, 1.5, '1'])('rejects version %s', (schemaVersion) =>
    expect(() => service.migrateBackup({ ...backup, schemaVersion })).toThrow(),
  );
  it('rejects malformed JSON', () => expect(() => service.migrateBackup('{')).toThrow());
  it('validates records', () =>
    expect(() =>
      service.migrateBackup({ ...backup, data: { ...backup.data, assets: [{}] } }),
    ).toThrow());
});
it('round trips through IndexedDB and preserves data on invalid import', async () => {
  const b = new BackupService(service);
  const asset = {
    id: crypto.randomUUID(),
    category: generalTemplate().category,
    usageUnit: 'none',
    name: 'آزمون',
    specs: [],
    parts: [],
    createdAt: date,
    updatedAt: date,
  };
  const file = new File(
    [JSON.stringify({ ...backup, data: { ...backup.data, assets: [asset] } })],
    'test.negahdar.json',
  );
  await b.importFile(file);
  await expect(b.importFile(new File(['{}'], 'bad'))).rejects.toThrow();
  expect((await b.snapshot()).data.assets).toEqual([asset]);
  await db.delete();
});
