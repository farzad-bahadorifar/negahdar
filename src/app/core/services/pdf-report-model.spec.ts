import { JalaliService } from './jalali.service';
import { buildPdfReportModel, slugifyPdfPart } from './pdf-report-model';
import { Asset, MaintenanceRule, ServiceLog } from '../models/schema.models';

describe('buildPdfReportModel', () => {
  const jalali = new JalaliService();
  const asset: Asset = {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'پژو ۲۰۶',
    category: 'vehicle',
    usageUnit: 'km',
    currentUsage: 78350,
    purchaseDate: '2024-03-20',
    warrantyUntil: '2027-03-20',
    warrantyProvider: 'ایران‌خودرو',
    specs: [{ key: 'موتور', value: 'TU5' }],
    parts: [{ id: 'p1', name: 'فیلتر روغن', brand: 'سرکان', partCode: 'SF-101' }],
    createdAt: '2024-03-20T00:00:00.000Z',
    updatedAt: '2024-03-20T00:00:00.000Z',
  };
  const rule: MaintenanceRule = {
    id: '22222222-2222-4222-8222-222222222222',
    assetId: asset.id,
    title: 'روغن موتور',
    intervalUsage: 5000,
    warningThresholdPercent: 85,
    createdAt: '2024-03-20T00:00:00.000Z',
    updatedAt: '2024-03-20T00:00:00.000Z',
  };
  const logs: ServiceLog[] = [
    {
      id: '33333333-3333-4333-8333-333333333333',
      assetId: asset.id,
      ruleIds: [rule.id],
      title: 'تعویض روغن',
      date: '2025-05-10',
      usageAtService: 70000,
      partsCost: 1200000,
      laborCost: 300000,
      attachmentIds: [],
      createdAt: '2025-05-10T00:00:00.000Z',
      updatedAt: '2025-05-10T00:00:00.000Z',
    },
    {
      id: '44444444-4444-4444-8444-444444444444',
      assetId: asset.id,
      ruleIds: [],
      title: 'لنت ترمز',
      date: '2026-04-01',
      usageAtService: 78000,
      partsCost: 2000000,
      laborCost: 500000,
      attachmentIds: [],
      createdAt: '2026-04-01T00:00:00.000Z',
      updatedAt: '2026-04-01T00:00:00.000Z',
    },
  ];

  it('builds complete Persian logbook model with totals, warranty and reverse-chronological logs', () => {
    const model = buildPdfReportModel(asset, [rule], logs, {
      jalali,
      now: new Date(2026, 4, 1),
    });

    expect(model.assetName).toBe('پژو ۲۰۶');
    expect(model.categoryLabel).toBe('خودرو');
    expect(model.totals.partsFa).toBe('۳٬۲۰۰٬۰۰۰ تومان');
    expect(model.totals.laborFa).toBe('۸۰۰٬۰۰۰ تومان');
    expect(model.totals.totalFa).toBe('۴٬۰۰۰٬۰۰۰ تومان');
    expect(model.warranty?.provider).toBe('ایران‌خودرو');
    expect(model.specs).toHaveLength(1);
    expect(model.parts).toHaveLength(1);
    expect(model.logs.map((l) => l.title)).toEqual(['لنت ترمز', 'تعویض روغن']);
    expect(model.filename).toMatch(/^negahdar-206-\d{4}-\d{2}-\d{2}\.pdf$/);
  });

  it('respects yearFilter and generates safe ASCII fallback slugs', () => {
    const model = buildPdfReportModel(asset, [rule], logs, {
      jalali,
      yearFilter: '1404',
    });
    expect(model.logs).toHaveLength(1);
    expect(model.logs[0].title).toBe('تعویض روغن');
    expect(model.totals.totalFa).toBe('۱٬۵۰۰٬۰۰۰ تومان');
    expect(slugifyPdfPart('سمند سورن', 'vehicle')).toBe('vehicle');
  });
});
