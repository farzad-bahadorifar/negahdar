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
    const latest = logs
      .filter((l) => l.assetId === rule.assetId && l.ruleIds.includes(rule.id))
      .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
    const last = latest ?? { date: rule.baselineDate, usageAtService: rule.baselineUsage };
    let remainingUsage: number | undefined, remainingDays: number | undefined;
    const ratios: number[] = [];
    if (last.date && rule.intervalDays) {
      // Service dates are calendar days, independent of DST and the local UTC offset.
      const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
      const elapsed = Math.max(0, (today - Date.parse(last.date.slice(0, 10))) / 86400000);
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
    return {
      lastDate: latest?.date,
      startDate: last.date,
      status,
      progressPercent,
      remainingUsage,
      remainingDays,
    };
  }
}
