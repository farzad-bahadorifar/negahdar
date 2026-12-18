import { rule } from '../models/schema.validation';
import { Asset, MaintenanceRule } from '../models/schema.models';

export type AssetCategory = Asset['category'];
export type AppliancePresetId = 'water-filter' | 'boiler' | 'washer' | 'other';

export interface RulePreset {
  title: string;
  intervalUsage?: number;
  intervalDays?: number;
  seasonHint?: string;
}

export interface AssetTemplateMeta {
  category: AssetCategory;
  title: string;
  subtitle: string;
  defaultUsageUnit: Asset['usageUnit'];
  usageSelectable: boolean;
  icon: 'Car' | 'Bike' | 'Plug' | 'Package';
}

export interface AppliancePreset {
  id: AppliancePresetId;
  label: string;
  rules: readonly RulePreset[];
}

export const ASSET_TEMPLATES: readonly AssetTemplateMeta[] = [
  {
    category: 'vehicle',
    title: 'خودرو',
    subtitle: '۸ یادآور استاندارد خودرو',
    defaultUsageUnit: 'km',
    usageSelectable: false,
    icon: 'Car',
  },
  {
    category: 'motorcycle',
    title: 'موتورسیکلت',
    subtitle: 'روغن، زنجیر، شمع، لنت و بیمه',
    defaultUsageUnit: 'km',
    usageSelectable: false,
    icon: 'Bike',
  },
  {
    category: 'bicycle',
    title: 'دوچرخه',
    subtitle: 'زنجیر، باد، دنده و سرویس سالانه',
    defaultUsageUnit: 'km',
    usageSelectable: true,
    icon: 'Bike',
  },
  {
    category: 'appliance',
    title: 'لوازم خانگی',
    subtitle: 'فیلتر آب، پکیج، لباسشویی و…',
    defaultUsageUnit: 'none',
    usageSelectable: false,
    icon: 'Plug',
  },
  {
    category: 'general',
    title: 'وسیله دلخواه',
    subtitle: 'سفارشی با تاریخ، کیلومتر یا ساعت',
    defaultUsageUnit: 'none',
    usageSelectable: true,
    icon: 'Package',
  },
];

const VEHICLE_RULES: readonly RulePreset[] = [
  { title: 'روغن موتور و فیلترها', intervalUsage: 5000, intervalDays: 180 },
  { title: 'لنت ترمز جلو', intervalUsage: 25000 },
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
  { title: 'تسمه تایم', intervalUsage: 50000, intervalDays: 1080 },
  { title: 'واسکازین گیربکس', intervalUsage: 50000, intervalDays: 1080 },
  { title: 'دیسک و صفحه کلاچ', intervalUsage: 80000 },
];

const MOTORCYCLE_RULES: readonly RulePreset[] = [
  { title: 'روغن موتور', intervalUsage: 1000, intervalDays: 60 },
  { title: 'آچارکشی و روغن‌کاری زنجیر', intervalUsage: 2000, intervalDays: 90 },
  { title: 'فیلتر هوا و شمع', intervalUsage: 5000, intervalDays: 180 },
  { title: 'لنت ترمز', intervalUsage: 10000 },
  { title: 'بیمه شخص ثالث', intervalDays: 365 },
];

const BICYCLE_RULES: readonly RulePreset[] = [
  { title: 'تمیزکاری و روغن‌کاری زنجیر', intervalUsage: 300, intervalDays: 30 },
  { title: 'بررسی باد و آج لاستیک', intervalDays: 30 },
  { title: 'تنظیم دنده و لنت ترمز', intervalUsage: 1500, intervalDays: 180 },
  { title: 'سرویس کامل توپی‌ها و دوشاخ', intervalDays: 365 },
];

export const APPLIANCE_PRESETS: readonly AppliancePreset[] = [
  {
    id: 'water-filter',
    label: 'فیلتر آب',
    rules: [
      { title: 'تعویض فیلترهای مرحله ۱ تا ۳', intervalDays: 180 },
      { title: 'تعویض فیلترهای پایین و ممبران', intervalDays: 365 },
      { title: 'شست‌وشوی مخزن و بررسی فشار', intervalDays: 365 },
    ],
  },
  {
    id: 'boiler',
    label: 'پکیج / آبگرمکن',
    rules: [
      {
        title: 'سرویس و رسوب‌زدایی سالانه',
        intervalDays: 365,
        seasonHint: 'قبل از سرمای زمستان (مهر)',
      },
      { title: 'بررسی فشار بار و هواگیری رادیاتورها', intervalDays: 180 },
    ],
  },
  {
    id: 'washer',
    label: 'لباسشویی / ظرفشویی',
    rules: [
      { title: 'تمیز کردن فیلتر پمپ و لاستیک دور درب', intervalDays: 90 },
      { title: 'شست‌وشوی جرم‌گیر دیگ', intervalDays: 180 },
    ],
  },
  {
    id: 'other',
    label: 'سایر لوازم خانگی',
    rules: [
      { title: 'سرویس و بازبینی دوره‌ای', intervalDays: 180 },
      { title: 'تمیزکاری فیلترها و اتصالات', intervalDays: 90 },
    ],
  },
];

export function generalTemplate(usageUnit: Asset['usageUnit'] = 'none') {
  return { title: 'وسیله دلخواه', category: 'general', usageUnit, rules: [] } as const;
}

export function vehicleTemplate(assetId: string) {
  return {
    title: 'خودرو',
    category: 'vehicle',
    usageUnit: 'km',
    rules: buildRulesFromPresets(VEHICLE_RULES, assetId),
  } as const;
}

export function createTemplateRules(
  category: AssetCategory,
  assetId: string,
  appliancePreset: AppliancePresetId = 'water-filter',
): MaintenanceRule[] {
  switch (category) {
    case 'vehicle':
      return buildRulesFromPresets(VEHICLE_RULES, assetId);
    case 'motorcycle':
      return buildRulesFromPresets(MOTORCYCLE_RULES, assetId);
    case 'bicycle':
      return buildRulesFromPresets(BICYCLE_RULES, assetId);
    case 'appliance': {
      const preset =
        APPLIANCE_PRESETS.find((p) => p.id === appliancePreset) ?? APPLIANCE_PRESETS[0];
      return buildRulesFromPresets(preset.rules, assetId);
    }
    case 'general':
      return [];
  }
}

export function categoryIcon(category: AssetCategory): 'Car' | 'Bike' | 'Plug' | 'Package' {
  return ASSET_TEMPLATES.find((t) => t.category === category)?.icon ?? 'Package';
}

function buildRulesFromPresets(presets: readonly RulePreset[], assetId: string): MaintenanceRule[] {
  const now = new Date().toISOString();
  return presets.map((preset) =>
    rule.parse({
      ...preset,
      assetId,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    }),
  );
}
