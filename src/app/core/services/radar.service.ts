import { Injectable } from '@angular/core';
import { MaintenanceRule, ServiceLog } from '../models/schema.models';
export type Status = 'unset' | 'ok' | 'soon' | 'overdue';
export const statusColors = { unset: 'gray', ok: 'green', soon: 'yellow', overdue: 'red' } as const;
@Injectable({ providedIn: 'root' })
export class RadarService {
  calculate(
    rule: MaintenanceRule,
    logs: readonly ServiceLog[],
    currentUsage?: number,
    now = new Date(),
  ) {
    const last = logs
      .filter((l) => l.assetId === rule.assetId && l.ruleIds.includes(rule.id))
      .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
    let remainingUsage: number | undefined, remainingDays: number | undefined;
    const ratios: number[] = [];
    if (last && rule.intervalDays) {
      const elapsed = Math.max(0, Math.floor((now.getTime() - Date.parse(last.date)) / 86400000));
      remainingDays = rule.intervalDays - elapsed;
      ratios.push(elapsed / rule.intervalDays);
    }
    if (last && rule.intervalUsage && currentUsage != null && last.usageAtService != null) {
      const used = Math.max(0, currentUsage - last.usageAtService);
      remainingUsage = rule.intervalUsage - used;
      ratios.push(used / rule.intervalUsage);
    }
    const progressPercent = Math.max(0, ...ratios) * 100;
    const status: Status = !ratios.length
      ? 'unset'
      : progressPercent >= 100
        ? 'overdue'
        : progressPercent >= (rule.warningThresholdPercent ?? 85)
          ? 'soon'
          : 'ok';
    return { status, progressPercent, remainingUsage, remainingDays };
  }
}
