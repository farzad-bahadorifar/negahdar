import { Component, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AssetStoreService, Part } from './core/services/asset-store.service';
import { JalaliService } from './core/services/jalali.service';
import { getWarrantyStatus } from './core/services/warranty';
import { Asset } from './core/models/schema.models';
import { Sheet, Icon, Toast } from './ui';

@Component({
  selector: 'specs-page',
  imports: [FormsModule, Sheet, Icon],
  template: `
    <button type="button" class="soft full" (click)="copy()">
      <i icon="Clipboard"></i>کپی متن برای خرید / ارسال
    </button>
    @if (hasWarranty()) {
      <section class="card warranty-card">
        <div class="row">
          <h2>گارانتی و خرید</h2>
          @if (warrantyStatus(); as ws) {
            <span class="pill" [class]="ws.tone">{{ ws.label }}</span>
          }
        </div>
        <div class="warranty-rows">
          @if (a().purchaseDate) {
            <div class="row">
              <small>تاریخ خرید</small>
              <b>{{ j.format(a().purchaseDate) }}</b>
            </div>
          }
          @if (a().warrantyUntil) {
            <div class="row">
              <small>پایان گارانتی</small>
              <b>{{ j.format(a().warrantyUntil) }}</b>
            </div>
          }
          @if (a().warrantyProvider) {
            <div class="row">
              <small>شرکت گارانتی</small>
              <b>{{ a().warrantyProvider }}</b>
            </div>
          }
        </div>
      </section>
    }
    <section class="card">
      <div class="row">
        <h2>مشخصات ثابت وسیله</h2>
        <button type="button" class="link" (click)="edit(false)">+ افزودن</button>
      </div>
      @for (x of a().specs; track $index) {
        <div class="row divided">
          <p>
            {{ x.key }} <b>{{ x.value }}</b>
          </p>
          <div class="line">
            <button type="button" aria-label="ویرایش مشخصه" (click)="edit(false, $index)">
              <i icon="Pencil"></i>
            </button>
            <button type="button" aria-label="حذف مشخصه" (click)="remove(false, $index)">
              <i icon="Trash2"></i>
            </button>
          </div>
        </div>
      } @empty {
        <p>
          اطلاعاتی که همیشه ثابت‌اند و موقع خرید یا تعمیر لازم می‌شوند (مثل نوع موتور، رنگ یا آمپر
          باتری).
        </p>
      }
    </section>
    <section class="card">
      <div class="row">
        <h2>قطعات تأییدشده برای خرید بعدی</h2>
        <button type="button" class="link" (click)="edit(true)">+ افزودن</button>
      </div>
      @for (x of a().parts; track x.id) {
        <div class="row divided">
          <div>
            <b>{{ x.name }}</b> {{ x.brand }}
            @if (x.partCode) {
              <button type="button" class="soft" (click)="toast.copy(x.partCode, 'کد قطعه کپی شد')">
                <code dir="ltr">{{ x.partCode }}</code><i icon="Copy"></i>
              </button>
            }
            <p>{{ x.note }}</p>
          </div>
          <div class="line">
            <button type="button" aria-label="ویرایش قطعه" (click)="edit(true, $index)">
              <i icon="Pencil"></i>
            </button>
            <button type="button" aria-label="حذف قطعه" (click)="remove(true, $index)">
              <i icon="Trash2"></i>
            </button>
          </div>
        </div>
      } @empty {
        <p>کد و برند قطعاتی که قبلاً امتحان کرده‌اید تا دفعه بعد در بازار دقیقاً همان را بخرید.</p>
      }
    </section>
    <section class="card">
      <div class="row">
        <label for="asset-notes" class="notes-label">یادداشت‌های مهم من</label>
        @if (notesStatus() === 'saving') {
          <span class="save-status">در حال ذخیره...</span>
        } @else if (notesStatus() === 'saved') {
          <span class="save-status">ذخیره شد ✓</span>
        }
      </div>
      <textarea
        id="asset-notes"
        rows="4"
        [ngModel]="notes"
        (ngModelChange)="onNotesChange($event)"
        (blur)="onNotesBlur()"
        placeholder="نکات مهم نگهداری، شماره رنگ یا تجربه تعمیرگاه..."
      ></textarea>
    </section>
    @if (open()) {
      <sheet [title]="part ? 'قطعهٔ تأییدشده' : 'مشخصهٔ ثابت وسیله'" (close)="open.set(false)">
        @if (part) {
          <label
            >نام قطعه<input
              [(ngModel)]="p.name"
              placeholder="مثلاً کیت کلاچ، تسمه تایم یا فیلتر روغن"
          /></label>
          <label
            >برند<input [(ngModel)]="p.brand" placeholder="مثلاً لوک، پاورگریپ یا ایساکو"
          /></label>
          <label
            >کد قطعه<input
              class="mono-ltr"
              dir="ltr"
              [(ngModel)]="p.partCode"
              placeholder="مثلاً 620304900"
          /></label>
          <label
            >یادداشت<textarea
              [(ngModel)]="p.note"
              placeholder="مثلاً ۱۱۴ دندانه، مدل پری‌دمپر"
            ></textarea>
          </label>
        } @else {
          @if (a().category === 'vehicle' || a().category === 'motorcycle') {
            <div class="wrap">
              @for (chip of specChips; track chip) {
                <button
                  type="button"
                  class="chip"
                  [class.chosen]="spec.key === chip"
                  (click)="spec.key = chip"
                >
                  {{ chip }}
                </button>
              }
            </div>
          }
          <label
            >عنوان<input [(ngModel)]="spec.key" placeholder="مثلاً موتور، رنگ یا باتری"
          /></label>
          <label
            >مقدار<input [(ngModel)]="spec.value" placeholder="مثلاً XU7 مدل ۹۹ یا ۷۴ آمپر"
          /></label>
        }
        <div sheet-footer>
          <button type="button" class="primary full" (click)="save()">ذخیره</button>
        </div>
      </sheet>
    }
  `,
})
export class Specs implements OnDestroy {
  s = inject(AssetStoreService);
  j = inject(JalaliService);
  a = this.s.active;
  toast = inject(Toast);
  readonly specChips = ['موتور', 'مدل', 'رنگ', 'باتری', 'نوع روغن', 'سایز لاستیک', 'پلاک'];

  notes = '';
  notesStatus = signal<'idle' | 'saving' | 'saved'>('idle');
  open = signal(false);
  part = false;
  idx = 0;
  p!: Part;
  spec!: Asset['specs'][number];

  hasWarranty = computed(() =>
    Boolean(this.a()?.purchaseDate || this.a()?.warrantyUntil || this.a()?.warrantyProvider),
  );
  warrantyStatus = computed(() => getWarrantyStatus(this.a()?.warrantyUntil));

  private notesTimer = 0;
  private notesDirty = false;
  private activeAssetId = '';

  constructor() {
    effect(() => {
      const asset = this.a();
      if (asset && asset.id !== this.activeAssetId) {
        clearTimeout(this.notesTimer);
        this.activeAssetId = asset.id;
        this.notes = asset.notes ?? '';
        this.notesDirty = false;
        this.notesStatus.set('idle');
      }
    });
  }

  ngOnDestroy() {
    clearTimeout(this.notesTimer);
    if (this.notesDirty) {
      void this.flushNotes(true);
    }
  }

  onNotesChange(value: string) {
    this.notes = value;
    this.notesDirty = true;
    this.notesStatus.set('saving');
    clearTimeout(this.notesTimer);
    this.notesTimer = window.setTimeout(() => void this.flushNotes(), 700);
  }

  onNotesBlur() {
    clearTimeout(this.notesTimer);
    if (this.notesDirty) {
      void this.flushNotes();
    }
  }

  private async flushNotes(silent = false) {
    if (!this.notesDirty) return;
    const current = this.a();
    if (!current) return;

    if ((current.notes ?? '') === this.notes) {
      this.notesDirty = false;
      if (!silent) this.notesStatus.set('saved');
      return;
    }

    const nextNotes = this.notes;
    this.notesDirty = false;
    try {
      await this.s.saveAsset({ ...structuredClone(current), notes: nextNotes });
      if (!silent && this.notes === nextNotes) {
        this.notesStatus.set('saved');
      }
    } catch {
      this.notesDirty = true;
      if (!silent) {
        this.notesStatus.set('idle');
        this.toast.show('ذخیرهٔ یادداشت انجام نشد');
      }
    }
  }

  copy() {
    const a = this.a();
    void this.toast.copy(
      [
        a.name,
        ...a.specs.map((x) => x.key + ' — ' + x.value),
        ...a.parts.map((x) => [x.name, x.brand, x.partCode, x.note].filter(Boolean).join(' · ')),
      ].join('\n'),
      'متن خرید کپی شد',
    );
  }

  edit(part: boolean, index?: number) {
    this.toast.text.set('');
    this.part = part;
    this.idx = index ?? (part ? this.a().parts : this.a().specs).length;
    this.p = { ...(this.a().parts[this.idx] ?? { id: crypto.randomUUID(), name: '' }) };
    this.spec = { ...(this.a().specs[this.idx] ?? { key: '', value: '' }) };
    this.open.set(true);
  }

  save() {
    clearTimeout(this.notesTimer);
    this.notesDirty = false;
    const a = { ...structuredClone(this.a()), notes: this.notes };
    if (this.part ? !this.p.name.trim() : !this.spec.key.trim() || !this.spec.value.trim())
      return this.toast.show('فیلدهای اصلی را تکمیل کنید');
    if (this.part) a.parts[this.idx] = this.p;
    else a.specs[this.idx] = this.spec;
    void this.persist(a);
  }

  remove(part: boolean, index: number) {
    if (!confirm('این مورد حذف شود؟')) return;
    clearTimeout(this.notesTimer);
    this.notesDirty = false;
    const a = { ...structuredClone(this.a()), notes: this.notes };
    (part ? a.parts : a.specs).splice(index, 1);
    void this.persist(a);
  }

  async persist(a: Asset) {
    try {
      await this.s.saveAsset(a);
      this.open.set(false);
      this.toast.show('دفترچه و قطعات ذخیره شد');
    } catch {
      this.toast.show('ذخیره انجام نشد');
    }
  }
}
