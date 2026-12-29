import { computed, inject, Injectable, signal } from '@angular/core';
import { db } from '../db/negahdar.db';
import { AssetItem, Asset, Attachment, MaintenanceRule, ServiceLog } from '../models/schema.models';
import { AppliancePresetId, createTemplateRules } from '../templates/asset-templates';
import { RadarService } from './radar.service';
import { BackupService } from './backup.service';
import { MigrationService } from './migration.service';
import { Theme, ThemeService } from './theme.service';
import { SyncManagerService } from '../sync/sync-manager.service';
import { item, asset, rule, log, attachment } from '../models/schema.validation';

export const stamp = () => ({
  id: crypto.randomUUID(),
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});

export type Part = Asset['parts'][number];
export type { Theme };

@Injectable({ providedIn: 'root' })
export class AssetStoreService {
  readonly backup = inject(BackupService);
  readonly migration = inject(MigrationService);
  readonly sync = inject(SyncManagerService);
  private themeService = inject(ThemeService);
  private radar = inject(RadarService);

  items = signal<AssetItem[]>([]);
  currentItems = computed(() => this.items().filter((i) => i.assetId === this.active()?.id));
  assets = signal<Asset[]>([]);
  rules = signal<MaintenanceRule[]>([]);
  logs = signal<ServiceLog[]>([]);
  photos = signal<Attachment[]>([]);
  theme = this.themeService.theme;
  last = signal('');
  changeVersion = signal(0);

  active = computed(() => this.assets().find((a) => a.id === this.last()) ?? this.assets()[0]);
  currentRules = computed(() => this.rules().filter((r) => r.assetId === this.active()?.id));
  currentLogs = computed(() => this.logs().filter((l) => l.assetId === this.active()?.id));
  ready = this.refresh();

  async refresh(itemsOnly = false) {
    if (itemsOnly) {
      this.items.set(await db.items.toArray());
      return;
    }
    const [assets, rules, logs, photos, themeRow, last, items] = await db.transaction(
      'r',
      db.tables,
      () =>
        Promise.all([
          db.assets.toArray(),
          db.rules.toArray(),
          db.logs.orderBy('date').reverse().toArray(),
          db.attachments.toArray(),
          db.meta.get('theme'),
          db.meta.get('lastActiveAssetId'),
          db.items.toArray(),
        ]),
    );
    this.items.set(items);
    this.assets.set(assets);
    this.rules.set(rules.sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
    this.logs.set(
      logs.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    );
    this.photos.set(photos);
    if (themeRow?.value) {
      this.themeService.set(themeRow.value as Theme);
    }
    this.last.set(last?.value ?? '');
  }

  async setTheme(value: Theme) {
    await db.meta.put({ key: 'theme', value });
    this.themeService.set(value);
  }

  async select(value: string) {
    await db.meta.put({ key: 'lastActiveAssetId', value });
    this.last.set(value);
  }

  health(a: Asset, now = new Date()) {
    return this.rules()
      .filter((r) => r.assetId === a.id)
      .map((r) => ({
        rule: r,
        ...this.radar.calculate(
          r,
          this.logs(),
          a.usageUnit === 'none' ? undefined : a.currentUsage,
          now,
        ),
      }));
  }

  private async write(fn: () => Promise<void>, itemsOnly = false) {
    await db.transaction('rw', itemsOnly ? [db.assets, db.items] : db.tables, fn);
    await this.afterCommit(itemsOnly);
  }

  // A committed write must never be reported as a failed insertion just because reading back failed.
  readonly refreshFailed = signal(false);
  async afterCommit(itemsOnly = false) {
    try {
      await this.refresh(itemsOnly && !this.refreshFailed());
      this.refreshFailed.set(false);
      this.changeVersion.update((v) => v + 1);
    } catch {
      this.refreshFailed.set(true);
    }
  }

  async saveAsset(
    input: Asset,
    create = false,
    appliancePreset?: AppliancePresetId,
    startDate?: string,
  ) {
    const a = asset.parse({ ...input, updatedAt: new Date().toISOString() });
    await this.write(async () => {
      if (create) {
        await db.assets.add(a);
        const templateRules = createTemplateRules(a.category, a.id, appliancePreset);
        if (startDate)
          for (const r of templateRules) {
            if (r.intervalDays)
              Object.assign(
                r,
                rule.parse({ ...r, baselineDate: startDate, baselineUsage: a.currentUsage }),
              );
          }
        if (templateRules.length) await db.rules.bulkAdd(templateRules);
        await db.meta.put({ key: 'lastActiveAssetId', value: a.id });
      } else {
        await db.assets.put(a);
      }
    });
  }

  async deleteAsset(id: string) {
    await this.write(async () => {
      const logs = db.logs.where('assetId').equals(id);
      await db.attachments
        .where('logId')
        .anyOf(await logs.primaryKeys())
        .delete();
      await logs.delete();
      await db.rules.where('assetId').equals(id).delete();
      await db.items.where('assetId').equals(id).delete();
      await db.assets.delete(id);
      if (this.last() === id) await db.meta.delete('lastActiveAssetId');
    });
  }

  private async checkedItem(expected: AssetItem) {
    const row = await db.items.get(expected.id);
    if (
      !row ||
      row.assetId !== expected.assetId ||
      row.updatedAt !== expected.updatedAt ||
      row.status !== expected.status
    )
      throw Error('پیگیری تغییر کرده است');
    return row;
  }

  private revised(row: AssetItem, patch: Partial<AssetItem>) {
    const updatedAt = new Date(Math.max(Date.now(), Date.parse(row.updatedAt) + 1)).toISOString();
    return item.parse({ ...row, ...patch, updatedAt });
  }

  async saveItem(input: AssetItem, expected?: AssetItem) {
    const draft = item.parse(input);
    await this.write(async () => {
      if (!(await db.assets.get(draft.assetId))) throw Error();
      if (!expected) {
        if (draft.status !== 'open') throw Error();
        await db.items.add(draft);
        return;
      }
      const row = await this.checkedItem(expected);
      if (row.id !== draft.id || row.assetId !== draft.assetId || row.createdAt !== draft.createdAt)
        throw Error();
      await db.items.put(this.revised(row, draft));
    }, true);
  }

  async deleteItem(expected: AssetItem) {
    await this.write(async () => {
      const row = await this.checkedItem(expected);
      await db.logs
        .where('itemId')
        .equals(row.id)
        .modify((l) => {
          delete l.itemId;
        });
      await db.items.delete(row.id);
    });
  }

  private async recordAttempt(expected: AssetItem, assetId: string, resolve: boolean) {
    const row = await this.checkedItem(expected);
    if (row.status !== 'open' || row.assetId !== assetId) throw Error();
    await db.items.put(
      this.revised(
        row,
        resolve ? { status: 'resolved', resolvedAt: new Date().toISOString(), notify: false } : {},
      ),
    );
  }

  async saveRule(r: MaintenanceRule, source?: AssetItem) {
    await this.write(async () => {
      if (source) {
        if (await db.rules.get(r.id)) throw Error();
        await this.recordAttempt(source, r.assetId, true);
      }
      await db.rules.put(rule.parse({ ...r, updatedAt: new Date().toISOString() }));
    });
  }

  async deleteRule(id: string) {
    await this.write(async () => {
      await db.logs
        .where('ruleIds')
        .equals(id)
        .modify((l) => {
          l.ruleIds = l.ruleIds.filter((x) => x !== id);
        });
      await db.rules.delete(id);
    });
  }

  async saveLog(
    input: ServiceLog,
    photos: Attachment[],
    updateUsage = false,
    part?: Part,
    added: MaintenanceRule[] = [],
    conversion?: { source: AssetItem; resolve: boolean },
  ) {
    const entry = log.parse({
      ...input,
      itemId: conversion?.source.id ?? input.itemId,
      attachmentIds: photos.map((p) => p.id),
      updatedAt: new Date().toISOString(),
    });
    await this.write(async () => {
      const previous = await db.logs.get(entry.id);
      if (conversion) {
        if (previous) throw Error();
        await this.recordAttempt(conversion.source, entry.assetId, conversion.resolve);
      } else if (
        previous?.itemId !== entry.itemId ||
        (previous && previous.assetId !== entry.assetId)
      )
        throw Error();
      if (entry.itemId && (await db.items.get(entry.itemId))?.assetId !== entry.assetId)
        throw Error();
      const a = await db.assets.get(entry.assetId);
      if (!a) throw Error();
      await db.rules.bulkAdd(
        added.filter((r) => entry.ruleIds.includes(r.id)).map((r) => rule.parse(r)),
      );
      const linked = await db.rules.bulkGet(entry.ruleIds);
      if (linked.some((r) => r?.assetId !== a.id)) throw Error();
      if (
        entry.usageAtService == null &&
        linked.some((r) => r?.intervalUsage) &&
        (!previous ||
          previous.usageAtService != null ||
          entry.ruleIds.some((id) => !previous.ruleIds.includes(id)))
      )
        throw Error('کارکرد سرویس لازم است');
      if (updateUsage && entry.usageAtService != null) a.currentUsage = entry.usageAtService;
      if (part) a.parts.push(part);
      await db.assets.put(asset.parse({ ...a, updatedAt: entry.updatedAt }));
      await db.logs.put(entry);
      await db.attachments.where('logId').equals(entry.id).delete();
      await db.attachments.bulkAdd(photos.map((p) => attachment.parse({ ...p, logId: entry.id })));
    });
  }

  async deleteLog(id: string) {
    await this.write(async () => {
      await db.attachments.where('logId').equals(id).delete();
      await db.logs.delete(id);
    });
  }

  async restore(file: File) {
    await this.backup.importFile(file);
    await this.afterCommit();
  }
}
