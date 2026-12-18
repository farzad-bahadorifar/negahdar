import { Component, Input, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AssetStoreService, stamp } from './core/services/asset-store.service';
import { Attachment, MaintenanceRule, ServiceLog } from './core/models/schema.models';
import { JalaliService } from './core/services/jalali.service';
import { compressImage } from './core/services/compress-image';
import { fa, formatReadableCurrency, latin, parseNumber, unit } from './core/services/numbers';
import { NumberInput } from './number-input';
import { Icon, Sheet, Toast } from './ui';

@Component({
  selector: 'quick-log',
  imports: [FormsModule, Sheet, Icon, NumberInput],
  templateUrl: './quick-log.html',
})
export class QuickLog {
  @Input() existing?: ServiceLog;
  @Input() selected?: MaintenanceRule;
  close = output<void>();
  s = inject(AssetStoreService);
  a = this.s.active();
  j = inject(JalaliService);
  toast = inject(Toast);
  fa = fa;
  unit = unit;
  num = parseNumber;
  date = this.j.fromISO(this.j.today());
  years = Array.from({ length: 121 }, (_, i) => this.date.jy + 5 - i);
  entry: ServiceLog = {
    ...stamp(),
    assetId: this.a.id,
    title: '',
    date: this.j.today(),
    ruleIds: [],
    attachmentIds: [],
  };
  photos = signal<Attachment[]>([]);
  busy = signal(false);
  rules = this.s.currentRules();
  added: MaintenanceRule[] = [];
  newTitle = '';
  adding = false;
  auto = true;
  update = false;
  savePart = false;

  ngOnInit() {
    if (this.existing) {
      this.entry = structuredClone(this.existing);
      this.auto = false;
      this.date = this.j.fromISO(this.entry.date);
      if (!this.years.includes(this.date.jy)) this.years.push(this.date.jy);
      this.photos.set(this.s.photos().filter((p) => p.logId === this.entry.id));
    } else if (this.selected) {
      this.toggle(this.selected.id);
    }
  }

  get days() {
    return Array.from({ length: this.j.days(this.date.jy, this.date.jm) }, (_, i) => i + 1);
  }

  adjust() {
    this.date.jd = Math.min(this.date.jd, this.days.length);
  }

  day(n: number) {
    this.date = this.j.fromISO(this.j.today(n));
  }

  titles() {
    return this.rules
      .filter((r) => this.entry.ruleIds.includes(r.id))
      .map((r) => r.title)
      .join('، ');
  }

  toggle(id: string) {
    const ids = this.entry.ruleIds;
    this.entry.ruleIds = ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id];
    if (this.auto) this.entry.title = this.titles();
  }

  add() {
    if (!this.newTitle.trim()) return;
    const r = {
      ...stamp(),
      assetId: this.a.id,
      title: this.newTitle.trim(),
      warningThresholdPercent: 85,
    };
    this.added.push(r);
    this.rules = [...this.rules, r];
    this.toggle(r.id);
    this.newTitle = '';
    this.adding = false;
  }

  usage(value?: number) {
    this.update = (value ?? -1) > (this.a.currentUsage ?? -1);
  }

  totalCost() {
    return (this.num(this.entry.partsCost) || 0) + (this.num(this.entry.laborCost) || 0);
  }

  totalCostHint() {
    return formatReadableCurrency(this.totalCost());
  }

  async attach(input: HTMLInputElement) {
    this.busy.set(true);
    try {
      for (const file of Array.from(input.files ?? [])) {
        const photo = { ...stamp(), logId: this.entry.id, ...(await compressImage(file)) };
        this.photos.update((arr) => [...arr, photo]);
      }
    } catch {
      this.toast.show('خواندن تصویر ممکن نیست', 'error');
    } finally {
      input.value = '';
      this.busy.set(false);
    }
  }

  remove(p: Attachment) {
    this.photos.update((arr) => arr.filter((x) => x !== p));
  }

  async save() {
    const e = this.entry;
    const title = e.title.trim() || this.titles();
    if (!title) return this.toast.show('یک مورد انتخاب کنید یا عنوان بنویسید', 'error');
    const partsCost = parseNumber(e.partsCost);
    const laborCost = parseNumber(e.laborCost);
    const usageAtService = this.a.usageUnit === 'none' ? undefined : parseNumber(e.usageAtService);
    if ([partsCost, laborCost, usageAtService].some(Number.isNaN))
      return this.toast.show('اعداد واردشده معتبر نیستند', 'error');
    if (
      this.update &&
      usageAtService != null &&
      usageAtService < (this.a.currentUsage ?? 0) &&
      !confirm('کارکرد وسیله کمتر می‌شود. ادامه می‌دهید؟')
    )
      return;
    this.busy.set(true);
    try {
      const date = this.j.toISO(this.date.jy, this.date.jm, this.date.jd);
      await this.s.saveLog(
        {
          ...e,
          date,
          title,
          partsCost,
          laborCost,
          usageAtService,
          providerPhone: latin(e.providerPhone ?? ''),
        },
        this.photos(),
        this.update,
        this.savePart
          ? { id: crypto.randomUUID(), name: title, brand: e.brand, partCode: e.partCode }
          : undefined,
        this.added,
      );
      this.close.emit();
      this.toast.show('سرویس ثبت شد');
    } catch {
      this.toast.show('ثبت انجام نشد. ورودی‌ها و فضای ذخیره‌سازی را بررسی کنید', 'error');
    } finally {
      this.busy.set(false);
    }
  }
}
