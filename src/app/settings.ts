import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AssetStoreService, Theme } from './core/services/asset-store.service';
import { fa } from './core/services/numbers';
import { SCHEMA_VERSION } from './core/models/schema.models';
import { Icon, Toast } from './ui';
@Component({
  selector: 'settings-page',
  imports: [Icon, RouterLink],
  template: `
    <header class="line">
      <a class="icon" routerLink="/" aria-label="بازگشت"><i icon="ArrowRight"></i></a>
      <h1>تنظیمات</h1>
    </header>
    <section class="card">
      <h2>ظاهر برنامه</h2>
      <nav>
        @for (t of themes; track t.value) {
          <button [class.active]="s.theme() === t.value" (click)="theme(t.value)">
            <i [icon]="t.icon"></i>{{ t.label }}
          </button>
        }
      </nav>
    </section>
    <section class="card">
      <div class="row">
        <h2>حافظهٔ محلی</h2>
        <code class="pill" dir="ltr">Schema v{{ schema }}</code>
      </div>
      <div class="stats">
        @for (x of counts(); track x.label) {
          <span
            >{{ x.label }}<b>{{ fa(x.n) }}</b></span
          >
        }
      </div>
      <p>
        حجم تقریبی داده‌ها <b dir="ltr">{{ size() }}</b>
      </p>
    </section>
    <section class="card">
      <h2>بکاپ و بازیابی آفلاین</h2>
      <p>فایل بکاپ شامل عکس‌ها و اطلاعات شخصی شماست و رمزگذاری نمی‌شود.</p>
      <button class="primary full" [disabled]="busy()" (click)="download()">
        <i icon="Download"></i>دانلود فایل بکاپ کامل
      </button>
      <small dir="ltr">.negahdar.json</small>
      <label class="outline"
        ><i icon="Upload"></i>بازیابی از فایل بکاپ<input
          type="file"
          hidden
          accept=".json,application/json"
          [disabled]="busy()"
          (change)="restore($any($event.target))"
      /></label>
    </section>
    <section class="card">
      <h2>همگام‌سازی بین دستگاه‌ها</h2>
      @for (p of s.sync.providers; track p.id) {
        <div class="row divided">
          <span>{{ labels[p.id] || p.displayName }}</span>
          @if (p === s.sync.active) {
            <span class="pill ok">فعال</span>
          } @else {
            <small>فاز ۲ — آماده اتصال</small>
          }
        </div>
      }
      <p>اتصال به سرویس‌های دیگر هنوز فعال نیست. اطلاعات از دستگاه خارج نمی‌شود.</p>
    </section>
    <div class="center">
      <a
        class="link"
        href="https://github.com/farzad-bahadorifar/negahdar"
        target="_blank"
        rel="noopener"
        >کد متن‌باز نگهدار در GitHub</a
      ><small>نسخهٔ {{ version }}</small>
    </div>
  `,
})
export class SettingsPage {
  s = inject(AssetStoreService);
  router = inject(Router);
  toast = inject(Toast);
  busy = signal(false);
  fa = fa;
  schema = SCHEMA_VERSION;
  version = '۰٫۲٫۰';
  themes = [
    { value: 'light', label: 'روشن', icon: 'Sun' },
    { value: 'dark', label: 'تیره', icon: 'Moon' },
    { value: 'system', label: 'خودکار', icon: 'Monitor' },
  ] as const;
  labels: Record<string, string> = {
    local: 'فقط روی همین دستگاه (Local)',
    'google-drive': 'Google Drive شخصی',
    webdav: 'سرور WebDAV',
    nestjs: 'سرور اختصاصی NestJS',
  };
  counts = computed(() =>
    [this.s.assets(), this.s.rules(), this.s.logs(), this.s.photos()].map((a, i) => ({
      n: a.length,
      label: ['وسایل', 'قوانین', 'رویدادها', 'عکس‌ها'][i],
    })),
  );
  size = computed(() => {
    const bytes = new Blob([
      JSON.stringify([this.s.assets(), this.s.rules(), this.s.logs(), this.s.photos()]),
    ]).size;
    return bytes < 1048576
      ? fa(Math.ceil(bytes / 1024)) + ' KB'
      : fa(Math.round(bytes / 10485.76) / 100) + ' MB';
  });
  async theme(t: Theme) {
    try {
      await this.s.setTheme(t);
    } catch {
      this.toast.show('ذخیرهٔ ظاهر انجام نشد');
    }
  }
  async download() {
    this.busy.set(true);
    try {
      await this.s.backup.download();
      this.toast.show('فایل بکاپ آماده شد');
    } catch {
      this.toast.show('خروجی ذخیره نشد');
    } finally {
      this.busy.set(false);
    }
  }
  async restore(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    this.busy.set(true);
    try {
      const { data } = this.s.migration.migrateBackup(await file.text());
      if (
        confirm(
          fa(data.assets.length) +
            ' وسیله، ' +
            fa(data.logs.length) +
            ' رویداد و ' +
            fa(data.attachments.length) +
            ' عکس یافت شد. همهٔ داده‌های فعلی جایگزین شوند؟',
        )
      ) {
        await this.s.restore(file);
        this.toast.show('بازیابی انجام شد');
        await this.router.navigateByUrl('/', { replaceUrl: true });
      }
    } catch (e) {
      this.toast.show(e instanceof Error ? e.message : 'فایل معتبر نیست');
    } finally {
      this.busy.set(false);
      input.value = '';
    }
  }
}
