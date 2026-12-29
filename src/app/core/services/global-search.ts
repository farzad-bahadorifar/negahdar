import type { AssetItem, Asset, MaintenanceRule, ServiceLog } from '../models/schema.models';
import { latin } from './numbers';
import { getWarrantyStatus } from './warranty';
export const normalize = (text = '') =>
  latin(text)
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\s\u200c]+/g, ' ')
    .trim();
export const totalCost = (l: ServiceLog) =>
  l.partsCost == null && l.laborCost == null ? undefined : (l.partsCost ?? 0) + (l.laborCost ?? 0);
export function matchesLog(l: ServiceLog, q: string, names: Map<string, string>) {
  return normalize(
    [
      l.title,
      l.notes,
      l.providerName,
      l.brand,
      l.partCode,
      ...l.ruleIds.map((id) => names.get(id)),
    ].join(' '),
  ).includes(normalize(q));
}
export interface Hit {
  asset: Asset;
  title: string;
  brand?: string;
  partCode?: string;
  note?: string;
  item?: AssetItem;
  log?: ServiceLog;
}
export function globalSearch(
  query: string,
  assets: Asset[],
  logs: ServiceLog[],
  rules: MaintenanceRule[],
  items: AssetItem[] = [],
) {
  const q = normalize(query),
    hits: Hit[] = [];
  if (!q) return hits;
  const names = new Map(rules.map((r) => [r.id, r.title])),
    byId = new Map(assets.map((a) => [a.id, a]));
  for (const log of logs) {
    const asset = byId.get(log.assetId);
    if (asset && matchesLog(log, q, names))
      hits.push({
        asset,
        log,
        title: log.title,
        brand: log.brand,
        partCode: log.partCode,
        note: [log.providerName, log.notes].filter(Boolean).join(' · '),
      });
  }
  for (const asset of assets) {
    if (normalize([asset.name, asset.warrantyProvider, asset.notes].join(' ')).includes(q))
      hits.push({
        asset,
        title: asset.name,
        note: [asset.warrantyProvider, asset.notes].filter(Boolean).join(' · '),
      });
    for (const p of asset.parts)
      if (normalize([p.name, p.brand, p.partCode, p.note].join(' ')).includes(q))
        hits.push({ asset, title: p.name, ...p });
    for (const x of asset.specs)
      if (normalize(x.key + ' ' + x.value).includes(q))
        hits.push({ asset, title: x.key + ' — ' + x.value });
  }
  for (const item of items) {
    const asset = byId.get(item.assetId);
    if (
      asset &&
      normalize(
        [item.title, item.notes, item.rawText, item.nextAction, item.fallbackAction].join(' '),
      ).includes(q)
    )
      hits.push({ asset, item, title: item.title, note: item.nextAction || item.notes });
  }
  return hits;
}
export function upcomingWarranty(date?: string, now = new Date()) {
  const days = getWarrantyStatus(date, now)?.daysRemaining;
  return days != null && days >= -14 && days <= 30 ? days : undefined;
}
