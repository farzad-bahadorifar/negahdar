import { Capacitor } from '@capacitor/core';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { APP_CONFIG } from './core/config/app.config';
import { AssetStoreService, Theme } from './core/services/asset-store.service';
import { NotificationService } from './core/services/notification.service';
import { UpdateCheckService } from './core/services/update-check.service';
import { fa } from './core/services/numbers';
import { SCHEMA_VERSION } from './core/models/schema.models';
import { FeedbackSheet } from './feedback-sheet';
import { Icon, Sheet, Toast } from './ui';

@Component({
  selector: 'settings-page',
  imports: [Icon, RouterLink, Sheet, FeedbackSheet],
  template: `
    <header class="row page-head">
      <h1>تنظیمات</h1>
      <span class="status-pill"><span class="status-dot"></span>ذخیره محلی</span>
    </header>
    <section class="card">
      <h2>ظاهر برنامه</h2>
      <nav>
        @for (t of themes; track t.value) {
          <button type="button" [class.active]="s.theme() === t.value" (click)="theme(t.value)">
            <i [icon]="t.icon"></i>{{ t.label }}
          </button>
        }
      </nav>
    </section>
    <section class="card">
      <div class="row">
        <h2>یادآورها و اعلان‌ها</h2>
        @if (notif.isNative && notif.prefs().enabled) {
          <span class="pill ok">{{ fa(notif.scheduledCount()) }} یادآور فعال</span>
        }
      </div>
      @if (notif.isNative) {
        <label class="row line toggle-row">
          <span>فعال‌سازی اعلان‌های آفلاین</span>
          <input
            type="checkbox"
            [checked]="notif.prefs().enabled"
            [disabled]="notif.busy()"
            (change)="toggleNotifications($any($event.target).checked)"
          />
        </label>
        @if (notif.permissionDenied()) {
          <small class="danger">
            مجوز ارسال اعلان داده نشد. از تنظیمات اندروید اعلان‌های
            <span dir="ltr">Negahdar</span> را فعال کنید.
          </small>
        }
        <button type="button" class="row divided settings-btn-row" (click)="hourSheet.set(true)">
          <span class="line"><i icon="Clock"></i>ساعت یادآوری</span>
          <span class="pill">{{ hourLabel(notif.prefs().hour) }}</span>
        </button>
        <label class="row divided line toggle-row">
          <span>یادآور ماهانهٔ ثبت کارکرد</span>
          <input
            type="checkbox"
            [checked]="notif.prefs().monthlyUsageCheckin"
            [disabled]="notif.busy()"
            (change)="notif.setMonthlyCheckin($any($event.target).checked)"
          />
        </label>
        <button
          type="button"
          class="outline full"
          [disabled]="notif.busy()"
          (click)="sendTestNotification()"
        >
          <i icon="Bell"></i>ارسال اعلان فوری (تست نمایش)
        </button>
        <button
          type="button"
          class="soft full"
          [disabled]="notif.busy()"
          (click)="sendDelayedTest()"
        >
          <i icon="Clock"></i>تست یادآور پس‌زمینه (۱۰ ثانیه دیگر)
        </button>
        <small class="helper-caption">
          دکمه را بزنید و از برنامه خارج شوید؛ اگر تا ۱ دقیقه نیامد، محدودیت باتری گوشی را برای
          <span dir="ltr">Negahdar</span> غیرفعال کنید.
        </small>
        <small class="helper-caption">
          مجوز: <b>{{ permissionLabel() }}</b> • تعداد یادآور زمان‌بندی‌شده:
          <b>{{ fa(notif.scheduledCount()) }}</b>
        </small>
        @if (notif.lastError()) {
          <small class="danger helper-caption">{{ notif.lastError() }}</small>
        }
        <small class="helper-caption">
          در گوشی‌های شیائومی و اندروید ۱۳+، برای نمایش روی صفحه، گزینه اعلان‌های شناور و عدم
          محدودیت باتری را در تنظیمات گوشی فعال کنید.
        </small>
      } @else {
        <p>اعلان‌های زمان‌بندی‌شده آفلاین در نسخه اندروید فعال هستند.</p>
      }
    </section>
    <section class="card">
      <div class="row">
        <h2>حافظهٔ محلی</h2>
        <code class="pill" dir="ltr">Schema v{{ schema }}</code>
      </div>
      <div class="stats">
        @for (x of counts(); track x.label) {
          <span>
            {{ x.label }}<b>{{ fa(x.n) }}</b>
          </span>
        }
      </div>
      <p>
        حجم تقریبی داده‌ها <b>{{ size() }}</b>
      </p>
    </section>
    <section class="card">
      <h2>بکاپ و بازیابی آفلاین</h2>
      <p>فایل بکاپ شامل عکس‌ها و اطلاعات شخصی شماست و رمزگذاری نمی‌شود.</p>
      <button type="button" class="primary full" [disabled]="busy()" (click)="download()">
        <i icon="Download"></i>دانلود فایل بکاپ کامل
      </button>
      <label class="outline full">
        <i icon="Upload"></i>بازیابی از فایل بکاپ
        <input
          type="file"
          hidden
          accept=".json,application/json,text/plain,*/*"
          [disabled]="busy()"
          (change)="restore($any($event.target))"
        />
      </label>
      <small class="helper-caption">
        فرمت پشتیبانی‌شده: فایل بکاپ نگهدار (<span dir="ltr">.json</span>)
      </small>
    </section>
    <section class="card">
      <div class="row">
        <h2>پیشنهاد قالب جدید، نقد و گزارش مشکل</h2>
      </div>
      <p>وسیله‌ای دارید که قالبش آماده نیست یا پیشنهادی برای بهتر شدن نگهدار دارید؟</p>
      <button type="button" class="soft full" (click)="feedbackOpen.set(true)">
        <i icon="MessageSquarePlus"></i>ارسال درخواست قالب یا بازخورد
      </button>
    </section>
    <section class="card">
      <div class="row">
        <h2>بروزرسانی برنامه</h2>
        <span class="pill ok"
          >نسخه فعلی: <span dir="ltr">v{{ version }}</span></span
        >
      </div>
      @if (update.availableRelease(); as rel) {
        <div class="update-card">
          <strong
            >نسخه جدید نگهدار (<span dir="ltr">{{ rel.tagName }}</span
            >) منتشر شده است</strong
          >
          <p>
            نصب نسخه جدید امضاشده روی نسخه فعلی بدون پاک شدن اطلاعات انجام می‌شود؛ برای اطمینان
            می‌توانید قبل از نصب یک بکاپ بگیرید.
          </p>
          <a
            class="primary full"
            [href]="rel.downloadUrl"
            target="_blank"
            rel="noopener noreferrer"
          >
            <i icon="ExternalLink"></i>دریافت نسخه جدید از گیتهاب
          </a>
        </div>
      }
      @if (update.webUpdateReady()) {
        <button type="button" class="soft full" (click)="update.reloadWebApp()">
          <i icon="RotateCw"></i>نسخه جدید وب آماده است — بارگذاری مجدد
        </button>
      }
      <button
        type="button"
        class="outline full"
        [disabled]="update.checking()"
        (click)="update.checkManual()"
      >
        <i icon="RefreshCw"></i>
        {{ update.checking() ? 'در حال بررسی…' : 'بررسی بروزرسانی' }}
      </button>
      @if (update.statusMessage()) {
        <small class="helper-caption">{{ update.statusMessage() }}</small>
      }
      @if (!isNative) {
        <a class="link full" [href]="releasesUrl" target="_blank" rel="noopener noreferrer">
          <i icon="Smartphone"></i>دریافت نسخه اندروید (APK) از GitHub Releases
        </a>
      }
      <a class="row divided settings-link-row" routerLink="/welcome">
        <span>مشاهده صفحه معرفی و دریافت نسخه اندروید</span>
        <i icon="ChevronLeft"></i>
      </a>
    </section>
    <section class="card">
      <h2>همگام‌سازی بین دستگاه‌ها</h2>
      @for (p of s.sync.providers; track p.id) {
        <div class="row divided">
          <span>{{ labels[p.id] || p.displayName }}</span>
          @if (p === s.sync.active) {
            <span class="pill ok">فعال</span>
          } @else {
            <small>آماده اتصال در نسخه‌های آینده</small>
          }
        </div>
      }
      <p>اتصال به سرویس‌های دیگر هنوز فعال نیست. اطلاعات از دستگاه خارج نمی‌شود.</p>
    </section>
    <div class="center">
      <a class="link" [href]="repoUrl" target="_blank" rel="noopener noreferrer">
        کد متن‌باز نگهدار در GitHub
      </a>
      <small
        >نسخه <span dir="ltr">v{{ version }}</span></small
      >
    </div>

    @if (hourSheet()) {
      <sheet title="ساعت ارسال یادآورها" (close)="hourSheet.set(false)">
        @for (opt of hourOptions; track opt.hour) {
          <button
            type="button"
            class="row option"
            (click)="notif.setHour(opt.hour); hourSheet.set(false)"
          >
            <span>{{ opt.label }}</span>
            @if (notif.prefs().hour === opt.hour) {
              <i icon="Check"></i>
            }
          </button>
        }
      </sheet>
    }

    @if (feedbackOpen()) {
      <feedback-sheet initialMode="feedback" (close)="feedbackOpen.set(false)" />
    }
  `,
})
export class SettingsPage {
  s = inject(AssetStoreService);
  notif = inject(NotificationService);
  update = inject(UpdateCheckService);
  router = inject(Router);
  toast = inject(Toast);
  busy = signal(false);
  hourSheet = signal(false);
  feedbackOpen = signal(false);
  fa = fa;
  schema = SCHEMA_VERSION;
  version = APP_CONFIG.version;
  repoUrl = APP_CONFIG.repoUrl;
  releasesUrl = APP_CONFIG.releasesUrl;
  isNative = Capacitor.isNativePlatform();
  themes = [
    { value: 'light', label: 'روشن', icon: 'Sun' },
    { value: 'dark', label: 'تیره', icon: 'Moon' },
    { value: 'system', label: 'خودکار', icon: 'Monitor' },
  ] as const;
  hourOptions = [
    { hour: 8, label: '۸ صبح' },
    { hour: 10, label: '۱۰ صبح' },
    { hour: 18, label: '۶ عصر' },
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
    if (bytes === 0) return '۰ کیلوبایت';
    return bytes < 1048576
      ? fa(Math.ceil(bytes / 1024)) + ' کیلوبایت'
      : fa(Math.round(bytes / 10485.76) / 100) + ' مگابایت';
  });

  constructor() {
    void this.notif.refreshDiagnostics();
  }

  permissionLabel(): string {
    const status = this.notif.permissionStatus();
    if (status === 'granted') return 'فعال';
    if (status === 'denied') return 'غیرفعال';
    return 'نیاز به تایید';
  }

  hourLabel(hour: number): string {
    return this.hourOptions.find((o) => o.hour === hour)?.label ?? `${fa(hour)}:۰۰`;
  }

  async toggleNotifications(enabled: boolean) {
    const res = await this.notif.setEnabled(enabled);
    if (enabled && res.ok) {
      this.toast.show('یادآورهای آفلاین فعال شدند');
    } else if (!enabled && res.ok) {
      this.toast.show('اعلان‌ها غیرفعال شدند');
    } else if (!res.ok) {
      this.toast.show(res.reason || 'تغییر وضعیت اعلان‌ها انجام نشد', 'error');
    }
  }

  async sendTestNotification() {
    const res = await this.notif.sendTestNotification();
    this.toast.show(
      res.ok ? 'اعلان آزمایشی فوری ارسال شد' : res.reason || 'امکان ارسال اعلان آزمایشی نیست',
      res.ok ? 'success' : 'error',
    );
  }

  async sendDelayedTest() {
    const res = await this.notif.sendDelayedBackgroundTest();
    this.toast.show(
      res.ok
        ? 'تست پس‌زمینه برای ۱۰ ثانیهٔ دیگر زمان‌بندی شد؛ از برنامه خارج شوید'
        : res.reason || 'زمان‌بندی تست پس‌زمینه انجام نشد',
      res.ok ? 'success' : 'error',
    );
  }

  async theme(t: Theme) {
    try {
      await this.s.setTheme(t);
    } catch {
      this.toast.show('ذخیرهٔ ظاهر انجام نشد', 'error');
    }
  }

  async download() {
    this.busy.set(true);
    try {
      await this.s.backup.download();
      this.toast.show('فایل بکاپ آماده شد');
    } catch {
      this.toast.show('خروجی ذخیره نشد', 'error');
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
        await this.router.navigateByUrl('/app/home', { replaceUrl: true });
      }
    } catch (e) {
      this.toast.show(e instanceof Error ? e.message : 'فایل معتبر نیست', 'error');
    } finally {
      this.busy.set(false);
      input.value = '';
    }
  }
}
