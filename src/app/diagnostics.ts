import { Component, signal, inject } from '@angular/core';
import { db } from './core/db/negahdar.db';
import { Injector } from '@angular/core';
import { JalaliService } from './core/services/jalali.service';
@Component({ templateUrl: './app.html' })
export class Diagnostics {
  private injector = inject(Injector);
  date = inject(JalaliService).format();
  version = db.verno;
  tables = signal<string[]>([]);
  font = signal('در حال بررسی');
  message = signal('در حال بررسی پایگاه داده');
  busy = signal(true);
  async ngOnInit() {
    document.fonts
      .load('16px Vazirmatn', 'نگهدار')
      .then((f) => this.font.set(f.length ? 'آماده' : 'در دسترس نیست'))
      .catch(() => this.font.set('خطا'));
    try {
      await db.open();
      this.tables.set(
        await Promise.all(db.tables.map(async (t) => t.name + ' · ' + (await t.count()))),
      );
      this.message.set('پایگاه داده آماده است');
    } catch {
      this.message.set('دسترسی به پایگاه داده ممکن نیست');
    } finally {
      this.busy.set(false);
    }
  }
  async test() {
    this.busy.set(true);
    try {
      await db.transaction('rw', db.meta, async () => {
        const key = crypto.randomUUID();
        await db.meta.add({ key, value: 'ok' });
        if ((await db.meta.get(key))?.value !== 'ok') throw Error();
        await db.meta.delete(key);
      });
      const { BackupService } = await import('./core/services/backup.service');
      await this.injector.get(BackupService).download();
      this.message.set('خواندن و نوشتن موفق بود و فایل پشتیبان آماده شد');
    } catch {
      this.message.set('آزمون یا تهیه پشتیبان ناموفق بود');
    } finally {
      this.busy.set(false);
    }
  }
}
