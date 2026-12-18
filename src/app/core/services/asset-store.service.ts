import { computed, inject, Injectable, signal } from '@angular/core';
import { db } from '../db/negahdar.db';
import { Asset, Attachment, MaintenanceRule, ServiceLog } from '../models/schema.models';
import { AppliancePresetId, createTemplateRules } from '../templates/asset-templates';
import { RadarService } from './radar.service';
import { BackupService } from './backup.service';
import { MigrationService } from './migration.service';
import { Theme, ThemeService } from './theme.service';
import { SyncManagerService } from '../sync/sync-manager.service';
import { asset, rule, log, attachment } from '../models/schema.validation';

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

  async refresh() {
    const [assets, rules, logs, photos, themeRow, last] = await db.transaction('r', db.tables, () =>
      Promise.all([
        db.assets.toArray(),
        db.rules.toArray(),
        db.logs.orderBy('date').reverse().toArray(),
        db.attachments.toArray(),
        db.meta.get('theme'),
        db.meta.get('lastActiveAssetId'),
      ]),
    );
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

  health(a: Asset) {
    return this.rules()
      .filter((r) => r.assetId === a.id)
      .map((r) => ({
        rule: r,
        ...this.radar.calculate(
          r,
          this.logs(),
          a.usageUnit === 'none' ? undefined : a.currentUsage,
        ),
      }));
  }

  private async write(fn: () => Promise<void>) {
    await db.transaction('rw', db.tables, fn);
    await this.refresh();
    this.changeVersion.update((v) => v + 1);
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
      await db.assets.delete(id);
      if (this.last() === id) await db.meta.delete('lastActiveAssetId');
    });
  }

  async saveRule(r: MaintenanceRule) {
    await this.write(async () => {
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
  ) {
    const entry = log.parse({
      ...input,
      attachmentIds: photos.map((p) => p.id),
      updatedAt: new Date().toISOString(),
    });
    await this.write(async () => {
      const a = await db.assets.get(entry.assetId);
      if (!a) throw Error();
      await db.rules.bulkAdd(
        added.filter((r) => entry.ruleIds.includes(r.id)).map((r) => rule.parse(r)),
      );
      const linked = await db.rules.bulkGet(entry.ruleIds);
      if (linked.some((r) => r?.assetId !== a.id)) throw Error();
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
    await this.refresh();
    this.changeVersion.update((v) => v + 1);
  }
}
