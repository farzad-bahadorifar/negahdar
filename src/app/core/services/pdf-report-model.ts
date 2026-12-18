import { Asset, MaintenanceRule, ServiceLog } from '../models/schema.models';
import { assetPhotoSrc } from './compress-image';
import { JalaliService } from './jalali.service';
import { fa, latin, toPersianDigits, unit } from './numbers';
import { getWarrantyStatus } from './warranty';

export interface PdfLogRow {
  id: string;
  dateFa: string;
  title: string;
  usageText: string;
  ruleNames: string[];
  partsCostFa: string;
  laborCostFa: string;
  totalCostFa: string;
  hasCost: boolean;
  metaLine: string;
  notes: string;
}

export interface PdfReportModel {
  appTitle: string;
  assetName: string;
  categoryLabel: string;
  usageText: string;
  reportDateFa: string;
  periodLabel: string;
  filename: string;
  photoDataUrl: string;
  warranty: {
    purchaseDateFa?: string;
    warrantyUntilFa?: string;
    provider?: string;
    statusLabel?: string;
  } | null;
  totals: {
    partsFa: string;
    laborFa: string;
    totalFa: string;
    countFa: string;
  };
  specs: Asset['specs'];
  parts: Asset['parts'];
  logs: PdfLogRow[];
}

const CATEGORY_LABELS: Record<Asset['category'], string> = {
  vehicle: 'خودرو',
  motorcycle: 'موتورسیکلت',
  bicycle: 'دوچرخه',
  appliance: 'لوازم خانگی',
  general: 'وسیله دلخواه',
};

export function slugifyPdfPart(raw: string, fallback = 'asset'): string {
  const ascii = latin(raw)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return ascii || fallback;
}

export function buildPdfReportModel(
  asset: Asset,
  rules: readonly MaintenanceRule[],
  logs: readonly ServiceLog[],
  options: {
    jalali: JalaliService;
    yearFilter?: string;
    now?: Date;
  },
): PdfReportModel {
  const now = options.now ?? new Date();
  const jalali = options.jalali;
  const todayIso = jalali.today();
  const todayJ = jalali.fromISO(todayIso);
  const jalaliFileDate = `${todayJ.jy}-${String(todayJ.jm).padStart(2, '0')}-${String(todayJ.jd).padStart(2, '0')}`;

  const ruleMap = new Map(rules.map((r) => [r.id, r.title]));
  const filteredLogs = [...logs]
    .filter((l) => l.assetId === asset.id)
    .filter((l) => !options.yearFilter || jalali.fromISO(l.date).jy === +options.yearFilter)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  let partsSum = 0;
  let laborSum = 0;
  const logRows: PdfLogRow[] = filteredLogs.map((l) => {
    const pCost = l.partsCost ?? 0;
    const lCost = l.laborCost ?? 0;
    partsSum += pCost;
    laborSum += lCost;
    const hasCost = l.partsCost != null || l.laborCost != null;
    const metaParts = [
      l.brand ? `برند: ${l.brand}` : '',
      l.partCode ? `کد: ${l.partCode}` : '',
      l.providerName ? `تعمیرگاه: ${l.providerName}` : '',
      l.providerPhone ? `تلفن: ${l.providerPhone}` : '',
    ].filter(Boolean);

    return {
      id: l.id,
      dateFa: jalali.format(l.date),
      title: l.title,
      usageText:
        l.usageAtService != null && asset.usageUnit !== 'none'
          ? `${fa(l.usageAtService)} ${unit[asset.usageUnit]}`
          : '',
      ruleNames: l.ruleIds.map((id) => ruleMap.get(id) ?? '').filter(Boolean),
      partsCostFa: `${fa(pCost)} تومان`,
      laborCostFa: `${fa(lCost)} تومان`,
      totalCostFa: `${fa(pCost + lCost)} تومان`,
      hasCost,
      metaLine: metaParts.join(' · '),
      notes: l.notes?.trim() ?? '',
    };
  });

  const warrantyStatus = getWarrantyStatus(asset.warrantyUntil, now);
  const hasWarrantyInfo = Boolean(
    asset.purchaseDate || asset.warrantyUntil || asset.warrantyProvider,
  );

  return {
    appTitle: 'نگهدار — دفترچه سرویس وسیله',
    assetName: asset.name,
    categoryLabel: CATEGORY_LABELS[asset.category] ?? 'وسیله',
    usageText:
      asset.usageUnit !== 'none' && asset.currentUsage != null
        ? `${fa(asset.currentUsage)} ${unit[asset.usageUnit]}`
        : 'ثبت زمانی',
    reportDateFa: jalali.format(todayIso),
    periodLabel: options.yearFilter ? `سال ${toPersianDigits(options.yearFilter)}` : 'همه زمان‌ها',
    filename: `negahdar-${slugifyPdfPart(asset.name, asset.category)}-${jalaliFileDate}.pdf`,
    photoDataUrl: assetPhotoSrc(asset.photoBase64),
    warranty: hasWarrantyInfo
      ? {
          purchaseDateFa: asset.purchaseDate ? jalali.format(asset.purchaseDate) : undefined,
          warrantyUntilFa: asset.warrantyUntil ? jalali.format(asset.warrantyUntil) : undefined,
          provider: asset.warrantyProvider?.trim() || undefined,
          statusLabel: warrantyStatus?.label,
        }
      : null,
    totals: {
      partsFa: `${fa(partsSum)} تومان`,
      laborFa: `${fa(laborSum)} تومان`,
      totalFa: `${fa(partsSum + laborSum)} تومان`,
      countFa: `${fa(logRows.length)} سرویس`,
    },
    specs: asset.specs,
    parts: asset.parts,
    logs: logRows,
  };
}
