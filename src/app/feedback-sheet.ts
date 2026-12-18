import { Capacitor } from '@capacitor/core';
import { Component, Input, OnInit, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { APP_CONFIG } from './core/config/app.config';
import { SCHEMA_VERSION } from './core/models/schema.models';
import {
  FeedbackMode,
  FeedbackSubmission,
  TemplateUsageOption,
  buildGitHubIssueUrl,
  formatFeedbackMarkdown,
  formatFeedbackTitle,
} from './core/services/feedback-formatter';
import { Icon, Sheet, Toast } from './ui';

@Component({
  selector: 'feedback-sheet',
  imports: [FormsModule, Sheet, Icon],
  template: `
    <sheet title="پیشنهاد قالب جدید، نقد و گزارش مشکل" (close)="close.emit()">
      <div class="wrap">
        @for (m of modes; track m.id) {
          <button
            type="button"
            class="chip"
            [class.chosen]="mode() === m.id"
            (click)="mode.set(m.id)"
          >
            {{ m.label }}
          </button>
        }
      </div>

      @if (mode() === 'template_request') {
        <label>
          نام وسیله یا دسته
          <input
            [(ngModel)]="assetCategoryName"
            placeholder="مثلاً کولر گازی، اسپرسوساز، لپ‌تاپ یا سمند سورن"
          />
        </label>
        <div class="photo-field">
          <span class="field-label">نحوه محاسبه کارکرد</span>
          <div class="wrap">
            @for (u of usageOptions; track u.id) {
              <button
                type="button"
                class="chip"
                [class.chosen]="usageCalculation() === u.id"
                (click)="usageCalculation.set(u.id)"
              >
                {{ u.label }}
              </button>
            }
          </div>
        </div>
        <label>
          سرویس‌ها یا بخش‌های پیشنهادی
          <textarea
            rows="3"
            [(ngModel)]="suggestedServices"
            placeholder="مثلاً تعویض فیلتر، رسوب‌زدایی هر ۶ ماه، کد قطعات مهم..."
          ></textarea>
        </label>
        <label>
          نکات یا اصلاح ساختار فعلی (اختیاری)
          <textarea
            rows="2"
            [(ngModel)]="extraNotes"
            placeholder="هر نکتهٔ تکمیلی که به طراحی بهتر این قالب کمک می‌کند"
          ></textarea>
        </label>
      } @else {
        <label>
          عنوان کوتاه
          <input
            [(ngModel)]="title"
            [placeholder]="
              mode() === 'bug'
                ? 'مثلاً خطا هنگام بازکردن فایل بکاپ'
                : 'مثلاً پیشنهاد فیلتر هزینه بر اساس نوع سرویس'
            "
          />
        </label>
        <label>
          {{ mode() === 'bug' ? 'شرح مشکل و مراحل تکرار' : 'شرح پیشنهاد یا تجربه کاربری' }}
          <textarea
            rows="4"
            [(ngModel)]="description"
            [placeholder]="
              mode() === 'bug'
                ? 'توضیح دهید دقیقاً چه کاری انجام دادید و چه اتفاقی افتاد'
                : 'ایده یا نظر خود را برای بهتر شدن نگهدار بنویسید'
            "
          ></textarea>
        </label>
      }

      <p class="privacy-note">
        فقط مشخصات فنی غیرشخصی (<span dir="ltr">v{{ version }}</span
        >) همراه متن ارسال می‌شود؛ اطلاعات وسایل و سرویس‌های شما به هیچ عنوان خارج نمی‌شوند.
      </p>

      <div sheet-footer>
        <button type="button" class="primary full" (click)="openGitHub()">
          <i icon="ExternalLink"></i>ثبت در گیتهاب (GitHub Issue)
        </button>
        <div class="grid2 feedback-actions">
          <button type="button" class="outline" (click)="copyFormatted()">
            <i icon="Copy"></i>کپی متن آماده
          </button>
          <button type="button" class="soft" (click)="shareFormatted()">
            <i icon="Share2"></i>اشتراک‌گذاری
          </button>
        </div>
      </div>
    </sheet>
  `,
})
export class FeedbackSheet implements OnInit {
  @Input() initialMode: FeedbackMode = 'feedback';
  close = output<void>();
  toast = inject(Toast);

  version = APP_CONFIG.version;
  mode = signal<FeedbackMode>('feedback');
  assetCategoryName = '';
  usageCalculation = signal<TemplateUsageOption>('none');
  suggestedServices = '';
  extraNotes = '';
  title = '';
  description = '';

  readonly modes: readonly { id: FeedbackMode; label: string }[] = [
    { id: 'template_request', label: 'درخواست قالب وسیله جدید' },
    { id: 'bug', label: 'گزارش مشکل / باگ' },
    { id: 'feedback', label: 'نقد و پیشنهاد بهبود' },
  ];

  readonly usageOptions: readonly { id: TemplateUsageOption; label: string }[] = [
    { id: 'none', label: 'فقط تاریخ' },
    { id: 'km', label: 'کیلومتر' },
    { id: 'hours', label: 'ساعت' },
    { id: 'unsure', label: 'مطمئن نیستم' },
  ];

  ngOnInit(): void {
    this.mode.set(this.initialMode);
  }

  private buildSubmission(): FeedbackSubmission | null {
    const m = this.mode();
    if (m === 'template_request') {
      if (!this.assetCategoryName.trim() || !this.suggestedServices.trim()) {
        this.toast.show('نام وسیله و سرویس‌های پیشنهادی را بنویسید', 'error');
        return null;
      }
      return {
        mode: m,
        assetCategoryName: this.assetCategoryName,
        usageCalculation: this.usageCalculation(),
        suggestedServices: this.suggestedServices,
        extraNotes: this.extraNotes,
        appVersion: APP_CONFIG.version,
        platform: Capacitor.isNativePlatform() ? 'Android APK' : 'Web PWA',
        schemaVersion: SCHEMA_VERSION,
      };
    }

    if (!this.title.trim() || !this.description.trim()) {
      this.toast.show('عنوان کوتاه و شرح را تکمیل کنید', 'error');
      return null;
    }

    return {
      mode: m,
      title: this.title,
      description: this.description,
      appVersion: APP_CONFIG.version,
      platform: Capacitor.isNativePlatform() ? 'Android APK' : 'Web PWA',
      schemaVersion: SCHEMA_VERSION,
    };
  }

  async openGitHub() {
    const sub = this.buildSubmission();
    if (!sub) return;
    const { url, body, truncated } = buildGitHubIssueUrl(sub);
    if (truncated) {
      await this.toast.copy(body, 'متن کامل در کلیپ‌بورد کپی شد');
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async copyFormatted() {
    const sub = this.buildSubmission();
    if (!sub) return;
    const text = `${formatFeedbackTitle(sub)}\n\n${formatFeedbackMarkdown(sub)}`;
    await this.toast.copy(text, 'متن آماده کپی شد');
  }

  async shareFormatted() {
    const sub = this.buildSubmission();
    if (!sub) return;
    const title = formatFeedbackTitle(sub);
    const text = `${title}\n\n${formatFeedbackMarkdown(sub)}`;

    if (Capacitor.isNativePlatform()) {
      try {
        const { Share } = await import('@capacitor/share');
        await Share.share({ title, text });
        return;
      } catch {
        // Fallback to clipboard if user cancelled or share failed.
      }
    } else if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text });
        return;
      } catch {
        // Fallback to clipboard.
      }
    }

    await this.toast.copy(text, 'متن آماده کپی شد');
  }
}
