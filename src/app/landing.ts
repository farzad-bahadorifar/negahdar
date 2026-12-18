import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_CONFIG } from './core/config/app.config';
import { AssetStoreService } from './core/services/asset-store.service';
import { UpdateCheckService } from './core/services/update-check.service';
import { Icon } from './ui';

@Component({
  selector: 'landing-page',
  imports: [RouterLink, Icon],
  template: `
    <main class="landing-main">
      <header class="row landing-top">
        <div class="line">
          <img src="icons/icon-96.png" class="logo" alt="negahdar" />
          <b class="brand" dir="ltr">negahdar</b>
        </div>
        <span class="status-pill"><span class="status-dot"></span>ذخیره محلی</span>
      </header>

      <section class="landing-hero">
        <div class="landing-badge">
          <img src="icons/icon-192.png" alt="لوگوی negahdar" />
        </div>
        <h1 dir="ltr">negahdar</h1>
        <p class="landing-lead">
          نگهداری از وسایل شخصی — سرویس‌ها، هزینه‌ها و کد قطعات خودرو و وسایل خود را کاملاً آفلاین و
          یک‌جا نگه دارید.
        </p>

        <div class="hero-actions">
          <a class="primary full" routerLink="/app/home">
            <i icon="Globe"></i>
            {{ s.assets().length ? 'ورود به برنامه' : 'اجرای نسخه وب (شروع سریع)' }}
          </a>
          <a
            class="outline full"
            [href]="update.latestApkUrl()"
            target="_blank"
            rel="noopener noreferrer"
          >
            <i icon="Smartphone"></i>
            <span>دانلود نسخه اندروید (APK)</span>
            @if (update.latestTag(); as tag) {
              <span class="pill ok" dir="ltr">{{ tag }}</span>
            }
          </a>
        </div>
      </section>

      <section class="landing-grid">
        <article class="card landing-feature">
          <span class="badge"><i icon="Activity"></i></span>
          <div>
            <h2>رادار سلامت</h2>
            <p>فراموش نکردن موعد سرویس‌ها با یادآور کارکرد و تاریخ شمسی دقیق.</p>
          </div>
        </article>

        <article class="card landing-feature">
          <span class="badge amber"><i icon="NotebookText"></i></span>
          <div>
            <h2>دفترچه و کد قطعات</h2>
            <p>مشخصات ثابت و کد قطعات امتحان‌شده، همیشه آماده برای بازار و تعمیرگاه.</p>
          </div>
        </article>

        <article class="card landing-feature">
          <span class="badge"><i icon="ShieldCheck"></i></span>
          <div>
            <h2>۱۰۰٪ لوکال و متن‌باز</h2>
            <p>
              بدون سرور و ثبت‌نام، بکاپ JSON روی دستگاه خودتان ·
              <a
                class="link inline-link"
                [href]="repoUrl"
                target="_blank"
                rel="noopener noreferrer"
              >
                مشاهده مخزن گیتهاب
              </a>
            </p>
          </div>
        </article>
      </section>

      <div class="center landing-footer">
        <a class="link" [href]="repoUrl" target="_blank" rel="noopener noreferrer">
          <i icon="ExternalLink"></i>مخزن متن‌باز negahdar در GitHub
        </a>
        <small dir="ltr">v{{ version }}</small>
      </div>
    </main>
  `,
})
export class LandingPage implements OnInit {
  s = inject(AssetStoreService);
  update = inject(UpdateCheckService);
  repoUrl = APP_CONFIG.repoUrl;
  version = APP_CONFIG.version;

  ngOnInit() {
    void this.s.ready;
    void this.update.loadLatestPublished();
  }
}
