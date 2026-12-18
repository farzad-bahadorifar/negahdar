import type { Asset, ServiceLog } from '../models/schema.models';
import { normalize, totalCost } from './global-search';
export interface Memory {
  name: string;
  brand?: string;
  partCode?: string;
  note?: string;
  index?: number;
  logId?: string;
  date?: string;
  price?: number;
  receipt?: string;
}
export function partsMemory(asset: Asset, logs: ServiceLog[]) {
  const rows: Memory[] = [];
  const code = (x: Memory) => normalize(x.partCode).replace(/\s/g, '');
  const key = (x: Memory) => normalize(x.name) + '|' + normalize(x.brand);
  function merge(x: Memory) {
    const found =
      rows.find((y) => code(x) && code(y) === code(x)) ??
      rows.find((y) => key(y) === key(x) && (!code(x) || !code(y)));
    if (!found) {
      rows.push(x);
      return;
    }
    found.brand ||= x.brand;
    found.partCode ||= x.partCode;
    found.note ||= x.note;
    if (x.logId) {
      found.logId = x.logId;
      found.date = x.date;
      found.price = x.price ?? found.price;
      found.receipt = x.receipt ?? found.receipt;
    }
  }
  asset.parts.forEach((p, index) => merge({ ...p, index }));
  for (const l of logs
    .filter((l) => l.assetId === asset.id && (l.brand?.trim() || l.partCode?.trim()))
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))) {
    merge({
      name: l.title,
      brand: l.brand,
      partCode: l.partCode,
      note: l.notes,
      logId: l.id,
      date: l.date,
      price: totalCost(l),
      receipt: l.attachmentIds[0],
    });
  }
  return rows.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}
