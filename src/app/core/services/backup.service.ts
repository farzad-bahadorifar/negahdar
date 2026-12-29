import { Capacitor } from '@capacitor/core';
import { Injectable } from '@angular/core';
import { db } from '../db/negahdar.db';
import { BackupEnvelope, SCHEMA_VERSION } from '../models/schema.models';
import { MigrationService } from './migration.service';
const tables = [db.assets, db.rules, db.logs, db.attachments, db.items];
@Injectable({ providedIn: 'root' })
export class BackupService {
  constructor(private migration: MigrationService) {}
  async snapshot(): Promise<BackupEnvelope> {
    return db.transaction('r', tables, async () => {
      const [assets, rules, logs, attachments, items] = await Promise.all([
        db.assets.toArray(),
        db.rules.toArray(),
        db.logs.toArray(),
        db.attachments.toArray(),
        db.items.toArray(),
      ]);
      return this.migration.migrateBackup({
        app: 'negahdar',
        schemaVersion: SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        data: { assets, rules, logs, attachments, items },
      });
    });
  }
  async download() {
    const backup = await this.snapshot();
    if (Capacitor.isNativePlatform()) {
      const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
      const { Share } = await import('@capacitor/share');
      const path = backup.exportedAt.replace(/[:.]/g, '-') + '.negahdar.json';
      const { uri } = await Filesystem.writeFile({
        path,
        directory: Directory.Cache,
        data: JSON.stringify(backup),
        encoding: Encoding.UTF8,
      });
      await Share.share({ title: 'پشتیبان نگهدار', files: [uri] });
      return;
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(backup)], { type: 'application/json' }),
    );
    link.download = backup.exportedAt.replace(/[:.]/g, '-') + '.negahdar.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  async importFile(file: File) {
    const { data } = this.migration.migrateBackup(await file.text());
    try {
      await db.transaction('rw', tables, async () => {
        await Promise.all(tables.map((t) => t.clear()));
        await db.assets.bulkAdd(data.assets);
        await db.rules.bulkAdd(data.rules);
        await db.items.bulkAdd(data.items);
        await db.logs.bulkAdd(data.logs);
        await db.attachments.bulkAdd(data.attachments);
      });
    } catch (cause) {
      throw Error('بازیابی انجام نشد. داده‌های قبلی حفظ شدند', { cause });
    }
  }
}
