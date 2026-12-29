import { Injectable } from '@angular/core';
import { z } from 'zod';
import { envelope, legacyEnvelope } from '../models/schema.validation';
import { BackupEnvelope, SCHEMA_VERSION } from '../models/schema.models';
@Injectable({ providedIn: 'root' })
export class MigrationService {
  private readonly upgrades = new Map<number, (input: unknown) => unknown>([
    [
      1,
      (input) => {
        const old = legacyEnvelope.parse(input);
        return { ...old, schemaVersion: 2, data: { ...old.data, items: [] } };
      },
    ],
  ]);
  migrateBackup(rawJson: unknown): BackupEnvelope {
    let raw: unknown = rawJson;
    if (typeof raw === 'string') {
      try {
        raw = JSON.parse(raw);
      } catch {
        throw Error('ساختار JSON نامعتبر است');
      }
    }
    const header = z
      .object({ app: z.literal('negahdar'), schemaVersion: z.int().positive() })
      .safeParse(raw);
    if (!header.success) throw Error('فایل پشتیبان نگهدار نامعتبر است');
    let version = header.data.schemaVersion;
    if (version > SCHEMA_VERSION) throw Error('نسخه برنامه را به‌روز کنید');
    while (version < SCHEMA_VERSION) {
      const upgrade = this.upgrades.get(version++);
      if (!upgrade) throw Error('تبدیل نسخه پشتیبانی نمی‌شود');
      raw = upgrade(raw);
    }
    const result = envelope.safeParse(raw);
    if (!result.success || result.data.schemaVersion !== SCHEMA_VERSION)
      throw Error('داده‌های پشتیبان معتبر نیستند');
    const { assets, rules, logs, attachments, items } = result.data.data;
    function index<T extends { id: string }>(rows: T[]) {
      const map = new Map(rows.map((row) => [row.id, row]));
      if (map.size !== rows.length) throw Error('شناسه تکراری است');
      return map;
    }
    const a = index(assets),
      r = index(rules),
      l = index(logs),
      p = index(attachments),
      iMap = index(items);
    if (
      items.some((x) => !a.has(x.assetId)) ||
      logs.some((x) => x.itemId && iMap.get(x.itemId)?.assetId !== x.assetId) ||
      rules.some((x) => !a.has(x.assetId)) ||
      logs.some(
        (x) =>
          !a.has(x.assetId) ||
          x.ruleIds.some((i) => r.get(i)?.assetId !== x.assetId) ||
          x.attachmentIds.some((i) => p.get(i)?.logId !== x.id),
      ) ||
      attachments.some((x) => !l.get(x.logId)?.attachmentIds.includes(x.id))
    )
      throw Error('ارتباط داده‌ها ناقص است');
    return result.data;
  }
}
