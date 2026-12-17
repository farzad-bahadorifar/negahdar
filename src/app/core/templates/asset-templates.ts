import { rule } from '../models/schema.validation';
import { Asset } from '../models/schema.models';

export function generalTemplate(usageUnit: Asset['usageUnit'] = 'none') {
  return { title: 'وسیله دلخواه', category: 'general', usageUnit, rules: [] } as const;
}

interface VehicleRulePreset {
  title: string;
  intervalUsage?: number;
  intervalDays?: number;
  seasonHint?: string;
}

const VEHICLE_RULE_PRESETS: readonly VehicleRulePreset[] = [
  { title: 'روغن موتور و فیلترها', intervalUsage: 5000, intervalDays: 180 },
  { title: 'تسمه تایم', intervalUsage: 50000, intervalDays: 1080 },
  { title: 'لنت ترمز جلو', intervalUsage: 25000 },
  { title: 'دیسک و صفحه کلاچ', intervalUsage: 80000 },
  { title: 'واسکازین گیربکس', intervalUsage: 50000, intervalDays: 1080 },
  {
    title: 'چک کردن ضدیخ رادیاتور',
    intervalDays: 365,
    seasonHint: 'قبل از سرمای زمستان (آبان)',
  },
  {
    title: 'تمیز کردن راه آب زیر برف‌پاک‌کن',
    intervalDays: 365,
    seasonHint: 'ابتدای پاییز',
  },
  { title: 'بیمه و معاینه فنی', intervalDays: 365 },
];

export function vehicleTemplate(assetId: string) {
  const now = new Date().toISOString();
  return {
    title: 'خودرو',
    category: 'vehicle',
    usageUnit: 'km',
    rules: VEHICLE_RULE_PRESETS.map((preset) =>
      rule.parse({
        ...preset,
        assetId,
        id: crypto.randomUUID(),
        createdAt: now,
        updatedAt: now,
      }),
    ),
  } as const;
}
