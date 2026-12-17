import { rule } from '../models/schema.validation';
import { Asset } from '../models/schema.models';
export function generalTemplate(usageUnit: Asset['usageUnit'] = 'none') {
  return { title: 'وسیله دلخواه', category: 'general', usageUnit, rules: [] } as const;
}
export function vehicleTemplate(assetId: string) {
  const now = new Date().toISOString();
  return {
    title: 'خودرو',
    category: 'vehicle',
    usageUnit: 'km',
    rules: [
      'روغن موتور و فیلترها',
      'تسمه تایم',
      'لنت ترمز جلو',
      'دیسک و صفحه کلاچ',
      'واسکازین گیربکس',
      'چک کردن ضدیخ رادیاتور',
      'تمیز کردن راه آب زیر برف‌پاک‌کن',
      'بیمه و معاینه فنی',
    ].map((title) =>
      rule.parse({ title, assetId, id: crypto.randomUUID(), createdAt: now, updatedAt: now }),
    ),
  } as const;
}
