import { ConfirmService } from './ui';
import { output } from '@angular/core';
import { partsMemory } from './core/services/parts-memory';
import { assetPhotoSrc } from './core/services/compress-image';
import { fa } from './core/services/numbers';
import { ReceiptPhoto } from './receipt';
import { Component, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AssetStoreService, Part } from './core/services/asset-store.service';
import { JalaliService } from './core/services/jalali.service';
import { getWarrantyStatus } from './core/services/warranty';
import { Asset } from './core/models/schema.models';
import { Sheet, Icon, Toast } from './ui';

@Component({
  selector: 'specs-page',
  imports: [ReceiptPhoto, FormsModule, Sheet, Icon],
  template: `
    @if (hasWarranty()) {
      <section class="card warranty-card">
        <div class="row">
          <h2>گارانتی و خرید</h2>
          <button class="link" (click)="warranty.emit()">ویرایش</button>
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

        @if (a().warrantyPhotoBase64) {
          <receipt-photo [src]="src(a().warrantyPhotoBase64)" />
        }
      </section>
    } @else {
      <button class="link" (click)="warranty.emit()">
        + ثبت تاریخ خرید، گارانتی و عکس فاکتور خرید
      </button>
    }
    <section class="card">
      <div class="row">
        <h2>مشخصات وسیله</h2>
        <button class="link" (click)="edit(false)">+ افزودن ویژگی</button>
      </div>
      <div class="wrap">
        @for (x of a().specs; track $index) {
          <button class="chip" (click)="edit(false, $index)">{{ x.key }}: {{ x.value }}</button>
        }
      </div>
      <div class="row">
        <label for="asset-notes" class="notes-label">یادداشت مهم</label>
        @if (notesStatus() === 'saving') {
          <span class="save-status">در حال ذخیره...</span>
        } @else if (notesStatus() === 'saved') {
          <span class="save-status">ذخیره شد ✓</span>
        }
      </div>
      <textarea
        id="asset-notes"
        rows="2"
        [ngModel]="notes"
        (ngModelChange)="onNotesChange($event)"
        (blur)="onNotesBlur()"
        placeholder="نکات مهم نگهداری، شماره رنگ یا تجربه تعمیرگاه..."
      ></textarea>
    </section>

    <ng-content />
    @if (memory().length) {
      <section class="card">
        <div class="row">
          <h2>قطعات و خریدهای قبلی</h2>
          <button class="link" (click)="edit(true)">+ افزودن قطعه</button>
        </div>
        @for (p of memory(); track $index) {
          <div class="divided">
            <div class="row">
              <b>{{ p.name }} {{ p.brand }}</b>
              @if (p.index != null) {
                <button aria-label="ویرایش قطعه" (click)="edit(true, p.index)">
                  <i icon="Pencil"></i>
                </button>
              }
            </div>
            <div class="wrap">
              @if (p.partCode) {
                <button class="soft" (click)="toast.copy(p.partCode, 'کد قطعه کپی شد')">
                  <code dir="ltr">{{ p.partCode }}</code><i icon="Copy"></i>
                </button>
              }
              @if (p.price != null) {
                <b>{{ fa(p.price) }} تومان</b>
              }
              @if (p.date) {
                <time>{{ j.format(p.date) }}</time>
              }
              @if (p.receipt) {
                <receipt-photo [id]="p.receipt" />
              }
            </div>
            <p>{{ p.note }}</p>
          </div>
        }
      </section>
    } @else {
      <button class="link full" (click)="edit(true)">+ ثبت برند یا کد قطعه برای خرید بعدی</button>
    }
    @if (open()) {
      <sheet [title]="part ? 'قطعهٔ تأییدشده' : 'مشخصهٔ ثابت وسیله'" (close)="open.set(false)">
        @if (part) {
          <label>نام قطعه<input [(ngModel)]="p.name" [placeholder]="examples().part" /></label>
          <label>برند<input [(ngModel)]="p.brand" [placeholder]="examples().brand" /></label>
          <label
            >کد قطعه<input
              class="mono-ltr"
              dir="ltr"
              [(ngModel)]="p.partCode"
              placeholder="مثلاً 620304900"
          /></label>
          <label>یادداشت<textarea [(ngModel)]="p.note" placeholder="نکات خرید"></textarea></label>
        } @else {
          @if (examples().chips.length) {
            <div class="wrap">
              @for (chip of examples().chips; track chip) {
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
            >نام ویژگی<input [(ngModel)]="spec.key" [placeholder]="examples().chips[0]"
          /></label>
          <label
            >مقدار یا توضیح<input [(ngModel)]="spec.value" [placeholder]="examples().value"
          /></label>
        }
        @if (idx < (part ? a().parts : a().specs).length) {
          <button class="danger" (click)="remove(part, idx)">حذف</button>
        }
        <div sheet-footer>
          <button type="button" class="primary full" (click)="save()">ذخیره</button>
        </div>
      </sheet>
    }
  `,
})
export class Specs implements OnDestroy {
  confirmation = inject(ConfirmService);
  s = inject(AssetStoreService);
  j = inject(JalaliService);
  a = this.s.active;
  toast = inject(Toast);
  warranty = output<void>();
  fa = fa;
  src = assetPhotoSrc;
  memory = computed(() => partsMemory(this.a(), this.s.currentLogs()));
  examples = computed(() => {
    switch (this.a().category) {
      case 'appliance':
        return {
          chips: ['برند و مدل', 'شماره سریال', 'ظرفیت', 'فروشگاه خرید', 'رنگ'],
          value: 'مثلاً ال‌جی ۷ کیلویی یا مدل RO-6',
          part: 'فیلتر الیافی مرحله ۱',
          brand: 'ال‌جی',
        };
      case 'bicycle':
        return {
          chips: ['سایز تنه', 'سایز چرخ', 'شانژمان', 'سایز لاستیک', 'رنگ'],
          value: 'مثلاً ۲۹ اینچ یا شیمانو تورنی',
          part: 'زنجیر یا لنت دوچرخه',
          brand: 'شیمانو',
        };
      case 'general':
        return {
          chips: ['برند و مدل', 'شماره سریال', 'رنگ', 'محل نگهداری'],
          value: 'مثلاً مدل یا مشخصه مهم',
          part: 'نام قطعه',
          brand: 'نام سازنده',
        };
      default:
        return {
          chips: ['موتور', 'مدل', 'رنگ', 'باتری', 'نوع روغن', 'سایز لاستیک', 'پلاک'],
          value: 'مثلاً XU7 مدل ۹۹ یا ۷۴ آمپر',
          part: 'فیلتر روغن یا کیت کلاچ',
          brand: 'ایساکو',
        };
    }
  });

  notes = '';
  notesStatus = signal<'idle' | 'saving' | 'saved'>('idle');
  open = signal(false);
  part = false;
  idx = 0;
  p!: Part;
  spec!: Asset['specs'][number];

  hasWarranty = computed(() =>
    Boolean(
      this.a()?.warrantyPhotoBase64 ||
      this.a()?.purchaseDate ||
      this.a()?.warrantyUntil ||
      this.a()?.warrantyProvider,
    ),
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
    if (!current || current.id !== this.activeAssetId) return;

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
        this.toast.show('ذخیرهٔ یادداشت انجام نشد', 'error');
      }
    }
  }

  copy() {
    const a = this.a();
    void this.toast.copy(
      [
        a.name,
        ...a.specs.map((x) => x.key + ' — ' + x.value),
        ...this.memory().map((x) =>
          [x.name, x.brand, x.partCode, x.note].filter(Boolean).join(' · '),
        ),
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
      return this.toast.show('فیلدهای اصلی را تکمیل کنید', 'error');
    if (this.part) a.parts[this.idx] = this.p;
    else a.specs[this.idx] = this.spec;
    void this.persist(a);
  }

  async remove(part: boolean, index: number) {
    if (!(await this.confirmation.ask('این مورد حذف شود؟'))) return;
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
      this.toast.show('ذخیره انجام نشد', 'error');
    }
  }
}
