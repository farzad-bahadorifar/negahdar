import { RadarService } from './radar.service';
import { totalCost } from './global-search';
import { partsMemory } from './parts-memory';
import Dexie from 'dexie';
import { NegahdarDb } from '../db/negahdar.db';
import { item } from '../models/schema.validation';
import { stamp } from './asset-store.service';
it('upgrades a populated physical v1 DB and preserves all stores', async () => {
  const name = crypto.randomUUID();
  const old = new Dexie(name);
  old.version(1).stores({
    assets: 'id, category',
    rules: 'id, assetId',
    logs: 'id, assetId, *ruleIds, date',
    attachments: 'id, logId',
    meta: 'key',
  });
  const car = {
    ...stamp(),
    name: 'پژو',
    category: 'vehicle' as const,
    usageUnit: 'km' as const,
    currentUsage: 128000,
    notes: 'فردا تعمیرگاه',
    specs: [],
    parts: [{ id: 'p', name: 'فیلتر', partCode: 'OF-12' }],
    warrantyPhotoBase64: 'data:image/jpeg;base64,YQ==',
  };
  const rule = {
    ...stamp(),
    assetId: car.id,
    title: 'روغن',
    intervalUsage: 5000,
    warningThresholdPercent: 85,
  };
  const entry = {
    ...stamp(),
    assetId: car.id,
    title: 'تعویض روغن',
    brand: 'بهران',
    partCode: '10W40',
    date: '2026-03-20',
    ruleIds: [rule.id],
    usageAtService: 125000,
    partsCost: 800,
    laborCost: 200,
    totalCost: 1000,
    attachmentIds: [crypto.randomUUID()],
  };
  const receipt = {
    ...stamp(),
    id: entry.attachmentIds[0],
    logId: entry.id,
    mimeType: 'image/jpeg',
    dataBase64: 'YQ==',
    sizeBytes: 1,
  };
  const other = {
    ...stamp(),
    name: 'یخچال',
    category: 'appliance',
    usageUnit: 'none',
    specs: [],
    parts: [],
  };
  const data = {
    assets: [car, other],
    rules: [rule],
    logs: [
      entry,
      {
        ...stamp(),
        assetId: other.id,
        title: 'خرید فیلتر',
        date: '2026-03-10',
        partsCost: 300,
        laborCost: 0,
        totalCost: 300,
        ruleIds: [],
        attachmentIds: [],
      },
    ],
    attachments: [receipt],
    meta: [
      { key: 'theme', value: 'dark' },
      { key: 'lastActiveAssetId', value: car.id },
    ],
  };
  for (const [table, rows] of Object.entries(data)) await old.table(table).bulkAdd(rows);
  old.close();
  const upgraded = new NegahdarDb(name);
  try {
    await upgraded.open();
    for (const [table, rows] of Object.entries(data)) {
      const saved = await upgraded.table(table).toArray();
      expect(saved).toHaveLength(rows.length);
      expect(saved).toEqual(expect.arrayContaining<unknown>(rows));
    }
    const logs = await upgraded.logs.toArray();
    const upgradedRule = await upgraded.rules.get(rule.id);
    expect(new RadarService().calculate(upgradedRule!, logs, car.currentUsage).remainingUsage).toBe(
      2000,
    );
    expect(logs.map(totalCost).reduce((sum = 0, n) => sum + (n ?? 0), 0)).toBe(1300);
    expect(partsMemory(car, logs).find((x) => x.logId === entry.id)?.receipt).toBe(receipt.id);
    expect(await upgraded.items.count()).toBe(0);
  } finally {
    await upgraded.delete();
  }
});
it('validates item dates, text and status', () => {
  const valid = {
    ...stamp(),
    assetId: crypto.randomUUID(),
    title: 'آزمون',
    kind: 'issue',
    status: 'open',
  };
  expect(item.safeParse(valid).success).toBe(true);
  for (const patch of [
    { id: 'bad' },
    { title: '   ' },
    { status: 'resolved' },
    { kind: 'other' },
    { notify: true },
    { dueDate: '2025-02-30' },
    { dueDate: '9999-12-31' },
    { status: 'bad' },
  ])
    expect(item.safeParse({ ...valid, ...patch }).success).toBe(false);
});
