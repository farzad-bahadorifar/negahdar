import type { ServiceLog, MaintenanceRule } from '../models/schema.models';
export const periods = [
  { label: 'روز', factor: 1 },
  { label: 'ماه', factor: 30 },
  { label: 'سال', factor: 365 },
];
export function decompose(days?: number) {
  const factor = days && days % 365 === 0 ? 365 : days && days % 30 === 0 ? 30 : 1;
  return { count: days ? days / factor : undefined, factor };
}
export function costFields(split: boolean, total?: number, parts?: number, labor?: number) {
  if (split)
    return {
      partsCost: parts,
      laborCost: labor,
      totalCost: parts == null && labor == null ? undefined : (parts ?? 0) + (labor ?? 0),
    };
  return { partsCost: total, laborCost: total == null ? undefined : 0, totalCost: total };
}
export function costDraft(l: ServiceLog) {
  return {
    split: (l.laborCost ?? 0) > 0,
    total:
      l.partsCost == null && l.laborCost == null
        ? l.totalCost
        : (l.partsCost ?? 0) + (l.laborCost ?? 0),
  };
}
export function nextReminder(l: ServiceLog, days: number): MaintenanceRule[] {
  if (l.ruleIds.length || ![90, 180, 365].includes(days)) return [];
  const now = new Date().toISOString();
  return [
    {
      id: crypto.randomUUID(),
      assetId: l.assetId,
      title: l.title.trim(),
      intervalDays: days,
      warningThresholdPercent: 85,
      createdAt: now,
      updatedAt: now,
    },
  ];
}
