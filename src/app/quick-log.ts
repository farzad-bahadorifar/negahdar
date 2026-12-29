import { JalaliDateField } from './jalali-date-field';
import { costDraft, costFields, nextReminder } from './core/services/log-entry';
import { Component, Input, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AssetStoreService, stamp } from './core/services/asset-store.service';
import { AssetItem, Attachment, MaintenanceRule, ServiceLog } from './core/models/schema.models';
import { JalaliService } from './core/services/jalali.service';
import { compressImage } from './core/services/compress-image';
import { fa, formatReadableCurrency, latin, parseNumber, unit } from './core/services/numbers';
import { NumberInput } from './number-input';
import { Icon, Sheet, Toast } from './ui';

@Component({
  selector: 'quick-log',
  imports: [JalaliDateField, FormsModule, Sheet, Icon, NumberInput],
  templateUrl: './quick-log.html',
})
export class QuickLog {
  @Input() existing?: ServiceLog;
  @Input() source?: AssetItem;
  outcome = 'later';
  @Input() selected?: MaintenanceRule;
  close = output<void>();
  s = inject(AssetStoreService);
  a = this.s.active();
  j = inject(JalaliService);
  toast = inject(Toast);
  fa = fa;
  unit = unit;
  num = parseNumber;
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

  auto = true;
  next = 0;
  reminders = [
    { days: 0, label: 'نمی‌خواد' },
    { days: 90, label: '۳ ماه دیگر' },
    { days: 180, label: '۶ ماه دیگر' },
    { days: 365, label: '۱ سال دیگر' },
  ];
  cost = costDraft(this.entry);
  examples = {
    vehicle: ['مثلاً تعویض روغن', 'ایساکو', 'OF-12'],
    motorcycle: ['مثلاً تعویض لنت', 'هوندا', 'BR-2'],
    appliance: ['مثلاً خرید فیلتر آب', 'ال‌جی', 'RO-6'],
    bicycle: ['مثلاً تعویض زنجیر', 'شیمانو', 'CN-HG'],
    general: ['مثلاً خرید قطعه', 'نام سازنده', 'کد روی بسته'],
  }[this.a.category];
  get needsUsage() {
    return this.rules.some(
      (r) =>
        r.intervalUsage &&
        this.entry.ruleIds.includes(r.id) &&
        (!this.existing ||
          this.existing.usageAtService != null ||
          !this.existing.ruleIds.includes(r.id)),
    );
  }
  get update() {
    return (
      this.a.usageUnit !== 'none' && (this.entry.usageAtService ?? -1) > (this.a.currentUsage ?? -1)
    );
  }
  ngOnInit() {
    if (this.existing) {
      this.entry = structuredClone(this.existing);
      this.auto = false;
      this.cost = costDraft(this.entry);
      this.photos.set(this.s.photos().filter((p) => p.logId === this.entry.id));
    } else if (this.source) {
      this.auto = false;
      if (this.a.usageUnit !== 'none') this.entry.usageAtService = this.a.currentUsage;
      this.entry.title = this.source.nextAction || this.source.title;
      this.entry.notes = this.source.notes;
      if (this.source.kind !== 'issue') this.outcome = 'yes';
    } else {
      if (this.a.usageUnit !== 'none') this.entry.usageAtService = this.a.currentUsage;
      if (this.selected) this.toggle(this.selected.id);
    }
  }
  toggleCost() {
    if (this.cost.split) {
      this.cost.total = costDraft(this.entry).total;
    } else if (this.cost.total !== costDraft(this.entry).total) {
      this.entry.partsCost = this.cost.total;
      this.entry.laborCost = undefined;
    }
    this.cost.split = !this.cost.split;
  }
  titles() {
    return this.rules
      .filter((r) => this.entry.ruleIds.includes(r.id))
      .map((r) => r.title)
      .join('، ');
  }

  toggle(id: string) {
    this.next = 0;
    const ids = this.entry.ruleIds;
    this.entry.ruleIds = ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id];
    if (this.auto) this.entry.title = this.titles();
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
    if (this.busy()) return;
    const e = this.entry;
    if (this.needsUsage && e.usageAtService == null)
      return this.toast.show('برای شروع دوره بعد، کارکرد هنگام سرویس را وارد کنید', 'error');
    const title = e.title.trim() || this.titles();
    if (!title) return this.toast.show('یک مورد انتخاب کنید یا عنوان بنویسید', 'error');
    const costs = costFields(this.cost.split, this.cost.total, e.partsCost, e.laborCost);
    const added = nextReminder({ ...e, title }, this.next);
    this.busy.set(true);
    try {
      await this.s.saveLog(
        {
          ...e,
          ...costs,
          title,
          ruleIds: [...e.ruleIds, ...added.map((r) => r.id)],
          providerPhone: latin(e.providerPhone ?? ''),
        },
        this.photos(),
        this.update,
        undefined,
        added,
        this.source ? { source: this.source, resolve: this.outcome === 'yes' } : undefined,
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
