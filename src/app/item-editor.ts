import { Component, computed, inject, input, output, signal, OnInit } from '@angular/core';
import { VoiceEntry } from './voice';
import { FormsModule } from '@angular/forms';
import { AssetItem, MaintenanceRule } from './core/models/schema.models';
import { AssetStoreService, stamp } from './core/services/asset-store.service';
import { JalaliService } from './core/services/jalali.service';
import { NotificationService } from './core/services/notification.service';
import { suggest, kinds, statuses, localDay } from './core/services/capture';
import { fa } from './core/services/numbers';
import { ConfirmService, Sheet, Toast } from './ui';
import { JalaliDateField } from './jalali-date-field';

@Component({
  selector: 'item-editor',
  imports: [VoiceEntry, FormsModule, Sheet, JalaliDateField],
  templateUrl: './item-editor.html',
})
export class ItemEditor implements OnInit {
  original = input<AssetItem>();
  close = output<void>();
  log = output<AssetItem>();
  rule = output<{ source: AssetItem; draft: MaintenanceRule }>();
  s = inject(AssetStoreService);
  linked = computed(() => {
    const row = this.original();
    return row ? this.s.currentLogs().filter((l) => l.itemId === row.id) : [];
  });
  j = inject(JalaliService);
  notif = inject(NotificationService);
  confirm = inject(ConfirmService);
  toast = inject(Toast);
  asset = this.s.active();
  busy = signal(false);
  kinds = kinds;
  statuses = statuses;
  fa = fa;
  choices = Object.keys(kinds) as AssetItem['kind'][];
  draft: AssetItem = {
    ...stamp(),
    assetId: this.asset.id,
    title: '',
    kind: 'capture',
    status: 'open',
  };
  suggestion?: ReturnType<typeof suggest>;

  discard = signal(false);
  private initial = '';
  readonly touchScreen =
    typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  appendSpeech(text: string) {
    const value = this.draft.title + (this.draft.title ? ' ' : '') + text;
    if (value.length > 4000) return;
    this.draft.title = value;
    this.analyze();
  }
  requestClose() {
    if (this.busy()) return;
    if (this.initial !== JSON.stringify(this.draft)) this.discard.set(true);
    else this.close.emit();
  }
  ngOnInit() {
    const row = this.original();
    if (row) this.draft = { ...row };
    this.initial = JSON.stringify(this.draft);
    this.analyze();
  }
  analyze() {
    this.suggestion =
      this.draft.kind === 'capture' && this.draft.status === 'open'
        ? suggest(this.draft.title, localDay(new Date(this.draft.createdAt)), this.asset.usageUnit)
        : undefined;
  }
  choose(kind: AssetItem['kind']) {
    this.draft.kind = kind;
    this.analyze();
  }
  accept() {
    const x = this.suggestion;
    if (x?.route !== 'item') return;
    if (x.dueDate && this.draft.dueDate !== x.dueDate) {
      this.draft.dueDate = x.dueDate;
      this.draft.notify = false;
    }
    this.choose(x.kind);
  }
  currentHour() {
    return new Date().getHours();
  }
  dateChanged(value?: string) {
    this.draft.dueDate = value || undefined;
    if (!value || value < this.j.today()) this.draft.notify = false;
  }
  async remove() {
    const row = this.original();
    if (
      !row ||
      this.busy() ||
      !(await this.confirm.ask('این مورد حذف شود؟ سوابق و هزینه‌های ثبت‌شده باقی می‌مانند.'))
    )
      return;
    await this.execute(async () => {
      await this.s.deleteItem(row);
      this.close.emit();
      this.toast.show('مورد حذف شد');
    });
  }
  async execute(work: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await work();
    } catch {
      this.toast.show(
        'ذخیره تأیید نشد. اطلاعات، فضای دستگاه و آخرین وضعیت پیگیری را بررسی کنید.',
        'error',
      );
    } finally {
      this.busy.set(false);
    }
  }
  async save(status = this.draft.status, route?: 'log' | 'rule') {
    const old = this.original();
    const suggestion = this.suggestion;
    const title = this.draft.title.trim();
    if (!title) return this.toast.show('متن پیگیری را بنویسید', 'error');
    const rawText =
      old?.rawText ??
      (old?.kind === 'capture' && old.title !== title
        ? old.title
        : this.draft.title !== title
          ? this.draft.title
          : undefined);
    const row: AssetItem = {
      ...this.draft,
      title,
      rawText,
      status,
      resolvedAt: status === 'open' ? undefined : (old?.resolvedAt ?? new Date().toISOString()),
      notify: status === 'open' && !!this.draft.dueDate && !!this.draft.notify,
    };
    await this.execute(async () => {
      if (this.s.active()?.id !== row.assetId) throw Error();
      await this.s.saveItem(row, old);
      if (this.s.refreshFailed()) {
        this.close.emit();
        return;
      }
      const source = this.s.items().find((x) => x.id === row.id);
      if (!source) throw Error();
      if (route === 'log') this.log.emit(source);
      else if (route === 'rule' && suggestion?.route === 'rule') {
        this.rule.emit({
          source,
          draft: {
            ...stamp(),
            assetId: source.assetId,
            title: suggestion.title,
            intervalDays: suggestion.days,
            intervalUsage: suggestion.usage,
            warningThresholdPercent: 85,
          },
        });
      } else {
        this.close.emit();
        this.toast.show('ذخیره شد');
      }
    });
  }
}
