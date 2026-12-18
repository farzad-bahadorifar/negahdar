import { RadarService } from './radar.service';
import { MaintenanceRule, ServiceLog } from '../models/schema.models';
import {
  APPLIANCE_PRESETS,
  ASSET_TEMPLATES,
  createTemplateRules,
  vehicleTemplate,
} from '../templates/asset-templates';
const radar = new RadarService();
const rule: MaintenanceRule = {
  id: 'r',
  assetId: 'a',
  title: 'test',
  intervalUsage: 100,
  intervalDays: 10,
  warningThresholdPercent: 85,
  createdAt: '',
  updatedAt: '',
};
const log: ServiceLog = {
  id: 'l',
  assetId: 'a',
  title: 'test',
  date: '2026-01-01',
  ruleIds: ['r'],
  usageAtService: 0,
  attachmentIds: [],
  createdAt: '',
  updatedAt: '',
};
const now = new Date(2026, 0, 3);
describe('RadarService', () => {
  it('ignores unrelated logs', () =>
    expect(radar.calculate(rule, [{ ...log, ruleIds: [] }], 500, now).status).toBe('unset'));
  it('warns at the threshold', () =>
    expect(radar.calculate(rule, [log], 85, now)).toMatchObject({
      status: 'soon',
      remainingDays: 8,
      remainingUsage: 15,
      progressPercent: 85,
    }));
  it('expires on time alone', () =>
    expect(radar.calculate(rule, [log], undefined, new Date(2026, 0, 11)).status).toBe('overdue'));
  it('expires on usage first', () =>
    expect(radar.calculate(rule, [log], 101, now).status).toBe('overdue'));
  it('uses latest service', () =>
    expect(
      radar.calculate(rule, [{ ...log, date: '2026-01-02', usageAtService: 100 }, log], 101, now)
        .status,
    ).toBe('ok'));
  it('seeds realistic vehicle template intervals in ergonomic frequency order while keeping initial status unset', () => {
    const template = vehicleTemplate('11111111-1111-4111-8111-111111111111');
    expect(template.rules).toHaveLength(8);
    expect(template.rules.map((r) => r.title)).toEqual([
      'روغن موتور و فیلترها',
      'لنت ترمز جلو',
      'چک کردن ضدیخ رادیاتور',
      'تمیز کردن راه آب زیر برف‌پاک‌کن',
      'بیمه و معاینه فنی',
      'تسمه تایم',
      'واسکازین گیربکس',
      'دیسک و صفحه کلاچ',
    ]);
    expect(template.rules.every((r) => radar.calculate(r, [], 50000, now).status === 'unset')).toBe(
      true,
    );

    const byTitle = new Map(template.rules.map((r) => [r.title, r]));
    expect(byTitle.get('روغن موتور و فیلترها')).toMatchObject({
      intervalUsage: 5000,
      intervalDays: 180,
    });
    expect(byTitle.get('تسمه تایم')).toMatchObject({
      intervalUsage: 50000,
      intervalDays: 1080,
    });
    expect(byTitle.get('لنت ترمز جلو')).toMatchObject({ intervalUsage: 25000 });
    expect(byTitle.get('دیسک و صفحه کلاچ')).toMatchObject({ intervalUsage: 80000 });
    expect(byTitle.get('واسکازین گیربکس')).toMatchObject({
      intervalUsage: 50000,
      intervalDays: 1080,
    });
    expect(byTitle.get('چک کردن ضدیخ رادیاتور')).toMatchObject({
      intervalDays: 365,
      seasonHint: 'قبل از سرمای زمستان (آبان)',
    });
    expect(byTitle.get('تمیز کردن راه آب زیر برف‌پاک‌کن')).toMatchObject({
      intervalDays: 365,
      seasonHint: 'ابتدای پاییز',
    });
    expect(byTitle.get('بیمه و معاینه فنی')).toMatchObject({ intervalDays: 365 });

    const oilRule = byTitle.get('روغن موتور و فیلترها')!;
    const oilLog: ServiceLog = {
      ...log,
      assetId: oilRule.assetId,
      ruleIds: [oilRule.id],
      date: '2026-01-01',
      usageAtService: 10000,
    };
    expect(radar.calculate(oilRule, [oilLog], 14300, new Date(2026, 0, 10))).toMatchObject({
      status: 'soon',
      remainingUsage: 700,
    });
    expect(radar.calculate(oilRule, [oilLog], 15000, new Date(2026, 0, 10)).status).toBe('overdue');
  });

  it('provides all 5 expanded asset templates and appliance sub-presets', () => {
    const assetId = '11111111-1111-4111-8111-111111111111';
    expect(ASSET_TEMPLATES.map((t) => t.category)).toEqual([
      'vehicle',
      'motorcycle',
      'bicycle',
      'appliance',
      'general',
    ]);

    const motoRules = createTemplateRules('motorcycle', assetId);
    expect(motoRules).toHaveLength(5);
    expect(motoRules[0]).toMatchObject({
      title: 'روغن موتور',
      intervalUsage: 1000,
      intervalDays: 60,
    });

    const bikeRules = createTemplateRules('bicycle', assetId);
    expect(bikeRules).toHaveLength(4);
    expect(bikeRules[1]).toMatchObject({ title: 'بررسی باد و آج لاستیک', intervalDays: 30 });

    for (const preset of APPLIANCE_PRESETS) {
      const rules = createTemplateRules('appliance', assetId, preset.id);
      expect(rules.length).toBeGreaterThanOrEqual(2);
    }

    expect(createTemplateRules('general', assetId)).toEqual([]);
  });
});

it('starts either clock independently or together until a real log takes precedence', () => {
  const r = { ...rule, baselineDate: '2025-12-25', baselineUsage: 0 };
  expect(radar.calculate(r, [], 85, now)).toMatchObject({
    status: 'soon',
    remainingDays: 1,
    remainingUsage: 15,
  });
  expect(radar.calculate({ ...r, baselineDate: undefined }, [], 101, now).status).toBe('overdue');
  expect(radar.calculate(r, [log], 0, now)).toMatchObject({ status: 'ok', remainingDays: 8 });
});
