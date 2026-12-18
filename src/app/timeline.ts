import { ConfirmService } from './ui';
import { matchesLog } from './core/services/global-search';
import { effect, Component, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AssetStoreService } from './core/services/asset-store.service';
import { JalaliService } from './core/services/jalali.service';
import { buildPdfReportModel } from './core/services/pdf-report-model';
import { fa, unit, latin } from './core/services/numbers';
import { ServiceLog } from './core/models/schema.models';
import { Icon, Sheet, Toast } from './ui';

@Component({
  selector: 'timeline-page',
  imports: [FormsModule, Icon, Sheet],
  template: `
    <h2>سوابق، فاکتورها و هزینه‌ها</h2>
    @if (!s.currentLogs().length) {
      <div class="card center">
        <p>هنوز خرید یا تعمیری ثبت نشده</p>
        <button class="soft" (click)="create.emit()">+ ثبت اولین فاکتور یا تعمیر</button>
      </div>
    } @else {
      <section class="summary">
        <div class="row">
          <h2>جمع هزینه‌ها</h2>
          <div class="line">
            <button
              type="button"
              class="year-picker-btn"
              aria-label="خروجی PDF دفترچه سرویس"
              [disabled]="exporting()"
              (click)="exportPdf()"
            >
              <i icon="FileText"></i>
              <span>{{ exporting() ? 'در حال ساخت…' : 'خروجی PDF' }}</span>
            </button>
            <button
              type="button"
              class="year-picker-btn"
              aria-label="فیلتر سال هزینه‌ها"
              (click)="yearSheet.set(true)"
            >
              <span>{{ year() ? fa(+year()).replace('٬', '') : 'همه زمان‌ها' }}</span>
              <i icon="ChevronDown"></i>
            </button>
          </div>
        </div>
        <strong>{{ fa(costs().parts + costs().labor) }} <small>تومان</small></strong>
        <div class="grid2">
          <span>
            هزینه قطعات
            <b>{{ fa(costs().parts) }} تومان</b>
          </span>
          <span>
            اجرت و کار
            <b>{{ fa(costs().labor) }} تومان</b>
          </span>
        </div>
      </section>
      <input
        type="search"
        [(ngModel)]="search"
        placeholder="جستجو در سوابق، برند، کد قطعه و تعمیرکار"
      />
      <div class="chips scrollbar-none">
        <button type="button" class="chip" [class.chosen]="!tag()" (click)="tag.set('')">
          همه
        </button>
        @for (r of s.currentRules(); track r.id) {
          <button
            type="button"
            class="chip"
            [class.chosen]="tag() === r.id"
            (click)="tag.set(r.id)"
          >
            {{ r.title }}
          </button>
        }
      </div>
      @for (l of filtered(); track l.id) {
        <article class="card">
          <div class="row">
            <h3>{{ l.title }}</h3>
            <time>{{ j.format(l.date) }}</time>
          </div>
          @if (l.usageAtService != null) {
            <p>{{ fa(l.usageAtService) }} {{ unit[s.active().usageUnit] }}</p>
          }
          <div class="wrap">
            @for (id of l.ruleIds; track id) {
              <span class="pill ok">{{ names().get(id) }}</span>
            }
          </div>
          @if (l.partsCost != null || l.laborCost != null) {
            <p>قطعات {{ fa(l.partsCost ?? 0) }} تومان · اجرت {{ fa(l.laborCost ?? 0) }} تومان</p>
            <b>جمع کل: {{ fa((l.partsCost ?? 0) + (l.laborCost ?? 0)) }} تومان</b>
          }
          <div class="wrap">
            {{ l.brand }}
            @if (l.partCode) {
              <button class="soft" (click)="toast.copy(l.partCode, 'کد قطعه کپی شد')">
                <code dir="ltr">{{ l.partCode }}</code><i icon="Copy"></i>
              </button>
            }
          </div>
          <p>
            {{ l.providerName }}
            @if (l.providerPhone) {
              <a class="link" dir="ltr" [href]="'tel:' + latin(l.providerPhone)">{{
                l.providerPhone
              }}</a>
            }
          </p>
          <p class="pre">{{ l.notes }}</p>
          <div class="wrap">
            @for (id of l.attachmentIds; track id) {
              <button type="button" (click)="image.set(images().get(id) || ''); viewer.showModal()">
                <img class="thumb" [src]="images().get(id)" alt="نمایش عکس" />
              </button>
            }
          </div>
          <div class="line">
            <button type="button" class="link" (click)="edit.emit(l)">
              <i icon="Pencil"></i>ویرایش
            </button>
            <button type="button" class="danger" (click)="remove(l)">
              <i icon="Trash2"></i>حذف
            </button>
          </div>
        </article>
      } @empty {
        <p class="card center">سرویسی برای نمایش وجود ندارد.</p>
      }
      @if (yearSheet()) {
        <sheet title="انتخاب بازهٔ زمانی" (close)="yearSheet.set(false)">
          <button type="button" class="row option" (click)="year.set(''); yearSheet.set(false)">
            <span>همه زمان‌ها</span>
            @if (!year()) {
              <i icon="Check"></i>
            }
          </button>
          @for (y of years(); track y) {
            <button
              type="button"
              class="row option"
              (click)="year.set('' + y); yearSheet.set(false)"
            >
              <span>{{ fa(y).replace('٬', '') }}</span>
              @if (year() === '' + y) {
                <i icon="Check"></i>
              }
            </button>
          }
        </sheet>
      }
      <dialog class="viewer" #viewer (cancel)="viewer.close()">
        <button type="button" aria-label="بستن" (click)="viewer.close()"><i icon="X"></i></button>
        @if (image()) {
          <img [src]="image()" alt="تصویر فاکتور" />
        }
      </dialog>
    }
  `,
})
export class Timeline {
  confirmation = inject(ConfirmService);
  s = inject(AssetStoreService);
  j = inject(JalaliService);
  toast = inject(Toast);
  create = output<void>();
  edit = output<ServiceLog>();
  fa = fa;
  unit = unit;
  latin = latin;
  year = signal('');
  constructor() {
    let previous = '';
    effect(() => {
      const id = this.s.active()?.id;
      if (id === previous) return;
      previous = id;
      this.search.set('');
      this.year.set('');
      this.tag.set('');
    });
  }
  yearSheet = signal(false);
  exporting = signal(false);
  search = signal('');
  tag = signal('');
  image = signal('');
  images = computed(
    () =>
      new Map(this.s.photos().map((p) => [p.id, 'data:' + p.mimeType + ';base64,' + p.dataBase64])),
  );
  names = computed(() => new Map(this.s.currentRules().map((r) => [r.id, r.title])));
  years = computed(() =>
    Array.from(new Set(this.s.currentLogs().map((l) => this.j.fromISO(l.date).jy))).sort(
      (a, b) => b - a,
    ),
  );
  period = computed(() =>
    this.s.currentLogs().filter((l) => !this.year() || this.j.fromISO(l.date).jy === +this.year()),
  );
  costs = computed(() =>
    this.period().reduce(
      (sum, l) => ({
        parts: sum.parts + (l.partsCost ?? 0),
        labor: sum.labor + (l.laborCost ?? 0),
      }),
      { parts: 0, labor: 0 },
    ),
  );
  filtered = computed(() =>
    this.period().filter(
      (l) =>
        (!this.tag() || l.ruleIds.includes(this.tag())) &&
        matchesLog(l, this.search(), this.names()),
    ),
  );

  async exportPdf() {
    if (this.exporting() || !this.s.active()) return;
    this.exporting.set(true);
    try {
      const model = buildPdfReportModel(
        this.s.active(),
        this.s.currentRules(),
        this.s.currentLogs(),
        { jalali: this.j, yearFilter: this.year() || undefined },
      );
      const { exportAssetLogbookPdf } = await import('./core/services/pdf-export.service');
      await exportAssetLogbookPdf(model);
      this.toast.show('فایل PDF آماده شد');
    } catch {
      this.toast.show('ساخت فایل PDF ممکن نشد', 'error');
    } finally {
      this.exporting.set(false);
    }
  }

  async remove(l: ServiceLog) {
    if (await this.confirmation.ask('سرویس و عکس‌های آن حذف شوند؟'))
      try {
        await this.s.deleteLog(l.id);
        if (!this.years().includes(+this.year())) this.year.set('');
        this.toast.show('سرویس حذف شد');
      } catch {
        this.toast.show('حذف انجام نشد', 'error');
      }
  }
}
