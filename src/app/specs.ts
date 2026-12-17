import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AssetStoreService, Part } from './core/services/asset-store.service';
import { Asset } from './core/models/schema.models';
import { Sheet, Icon, Toast } from './ui';
@Component({
  selector: 'specs-page',
  imports: [FormsModule, Sheet, Icon],
  template: `
    <button class="soft full" (click)="copy()">
      <i icon="Clipboard"></i>کپی متن برای خرید / ارسال
    </button>
    <section class="card">
      <div class="row">
        <h2>مشخصات پایه</h2>
        <button class="link" (click)="edit(false)">+ افزودن</button>
      </div>
      @for (x of a().specs; track $index) {
        <div class="row divided">
          <p>
            {{ x.key }} <b>{{ x.value }}</b>
          </p>
          <button aria-label="ویرایش مشخصه" (click)="edit(false, $index)">
            <i icon="Pencil"></i></button
          ><button aria-label="حذف مشخصه" (click)="remove(false, $index)">
            <i icon="Trash2"></i>
          </button>
        </div>
      } @empty {
        <p>مدل، رنگ یا مشخصات فنی را اینجا ثبت کنید.</p>
      }
    </section>
    <section class="card">
      <div class="row">
        <h2>کد قطعات تأییدشده</h2>
        <button class="link" (click)="edit(true)">+ افزودن</button>
      </div>
      @for (x of a().parts; track x.id) {
        <div class="row divided">
          <div>
            <b>{{ x.name }}</b> {{ x.brand }}
            @if (x.partCode) {
              <button class="soft" (click)="toast.copy(x.partCode, 'کد قطعه کپی شد')">
                <code dir="auto">{{ x.partCode }}</code
                ><i icon="Copy"></i>
              </button>
            }
            <p>{{ x.note }}</p>
          </div>
          <button aria-label="ویرایش قطعه" (click)="edit(true, $index)">
            <i icon="Pencil"></i></button
          ><button aria-label="حذف قطعه" (click)="remove(true, $index)">
            <i icon="Trash2"></i>
          </button>
        </div>
      } @empty {
        <p>کد و برند قطعات مناسب را برای خرید بعدی نگه دارید.</p>
      }
    </section>
    <section class="card">
      <label>یادداشت‌های مهم من<textarea rows="4" [(ngModel)]="notes"></textarea></label
      ><button class="soft" (click)="persist({ ...a(), notes: notes })">ذخیره یادداشت</button>
    </section>
    @if (open()) {
      <sheet [title]="part ? 'مشخصات قطعه' : 'مشخصهٔ پایه'" (close)="open.set(false)">
        @if (part) {
          <label>نام قطعه<input [(ngModel)]="p.name" /></label
          ><label>برند<input [(ngModel)]="p.brand" /></label
          ><label>کد قطعه<input dir="auto" [(ngModel)]="p.partCode" /></label
          ><label>یادداشت<textarea [(ngModel)]="p.note"></textarea></label>
        } @else {
          <label>عنوان<input [(ngModel)]="spec.key" /></label
          ><label>مقدار<input [(ngModel)]="spec.value" /></label>
        }
        <button class="primary full" (click)="save()">ذخیره</button></sheet
      >
    }
  `,
})
export class Specs {
  s = inject(AssetStoreService);
  a = this.s.active;
  toast = inject(Toast);
  notes = this.a().notes ?? '';
  open = signal(false);
  part = false;
  idx = 0;
  p!: Part;
  spec!: Asset['specs'][number];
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
    const a = structuredClone(this.a());
    if (this.part ? !this.p.name.trim() : !this.spec.key.trim() || !this.spec.value.trim())
      return this.toast.show('فیلدهای اصلی را تکمیل کنید');
    if (this.part) a.parts[this.idx] = this.p;
    else a.specs[this.idx] = this.spec;
    void this.persist(a);
  }
  remove(part: boolean, index: number) {
    if (!confirm('این مورد حذف شود؟')) return;
    const a = structuredClone(this.a());
    (part ? a.parts : a.specs).splice(index, 1);
    void this.persist(a);
  }
  async persist(a: Asset) {
    try {
      await this.s.saveAsset(a);
      this.open.set(false);
      this.toast.show('شناسنامه ذخیره شد');
    } catch {
      this.toast.show('ذخیره انجام نشد');
    }
  }
}
