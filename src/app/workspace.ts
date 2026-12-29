import { decompose, periods } from './core/services/log-entry';
import { ConfirmService } from './ui';
import { publishedFeatures } from './core/services/release-features';
import { ItemEditor } from './item-editor';
import { attention, kinds, statuses } from './core/services/capture';
import type { AssetItem } from './core/models/schema.models';
import { viewChild, DestroyRef } from '@angular/core';
import { globalSearch, totalCost, upcomingWarranty } from './core/services/global-search';
import { ReceiptPhoto } from './receipt';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AssetStoreService, stamp } from './core/services/asset-store.service';
import { JalaliService } from './core/services/jalali.service';
import { NotificationService } from './core/services/notification.service';
import { buildPdfReportModel } from './core/services/pdf-report-model';
import { UpdateCheckService } from './core/services/update-check.service';
import { assetPhotoSrc, compressAssetPhoto } from './core/services/compress-image';
import {
  APPLIANCE_PRESETS,
  ASSET_TEMPLATES,
  AppliancePresetId,
  AssetTemplateMeta,
  categoryIcon,
} from './core/templates/asset-templates';
import { Asset, MaintenanceRule, ServiceLog } from './core/models/schema.models';
import { fa, formatIntervalDays, parseNumber, unit } from './core/services/numbers';
import { FeedbackSheet } from './feedback-sheet';
import { JalaliDateField } from './jalali-date-field';
import { NumberInput } from './number-input';
import { Icon, Sheet, Toast } from './ui';
import { SettingsPage } from './settings';
import { Specs } from './specs';
import { Timeline } from './timeline';
import { QuickLog } from './quick-log';

@Component({
  imports: [
    ItemEditor,
    ReceiptPhoto,
    Icon,
    Sheet,
    FormsModule,
    RouterLink,
    SettingsPage,
    Specs,
    Timeline,
    QuickLog,
    NumberInput,
    JalaliDateField,
    FeedbackSheet,
  ],
  templateUrl: './workspace.html',
})
export class Workspace {
  confirmation = inject(ConfirmService);
  s = inject(AssetStoreService);
  j = inject(JalaliService);
  notif = inject(NotificationService);
  update = inject(UpdateCheckService);
  router = inject(Router);
  route = inject(ActivatedRoute);
  toast = inject(Toast);

  view = signal<'home' | 'asset' | 'settings'>(
    (this.route.snapshot.data['view'] as 'home' | 'asset' | 'settings') ?? 'home',
  );
  ready = signal(false);
  failed = signal(false);

  modal = signal('');
  busy = signal(false);
  photoBusy = signal(false);
  pdfBusy = signal(false);
  feedbackOpen = signal(false);
  a = this.s.active;
  fa = fa;
  unit = unit;
  num = parseNumber;
  photoSrc = assetPhotoSrc;
  categoryIcon = categoryIcon;
  templates = ASSET_TEMPLATES;
  appliancePresets = APPLIANCE_PRESETS;
  appliancePreset: AppliancePresetId = 'water-filter';
  draft!: Asset;
  rule!: MaintenanceRule;
  periods = periods;
  intervalDraft = decompose();
  presets = [30, 90, 180, 365, 1095];
  durationLabel = formatIntervalDays;
  usageUnits = ['none', 'km', 'hours'] as const;
  edited?: ServiceLog;
  publishedFeatures = publishedFeatures;
  today = signal(this.j.today());
  kinds = kinds;
  statuses = statuses;
  item?: AssetItem;
  source?: AssetItem;
  ruleSource?: AssetItem;
  expanded = signal(false);
  pending = computed(() =>
    this.s
      .currentItems()
      .filter((x) => x.status === 'open')
      .sort(
        (a, b) =>
          (a.dueDate || '~').localeCompare(b.dueDate || '~') ||
          b.createdAt.localeCompare(a.createdAt),
      ),
  );
  history = computed(() =>
    this.s
      .currentItems()
      .filter((x) => x.status !== 'open')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  );
  capture(row?: AssetItem) {
    if (!row && this.view() === 'home' && this.s.assets().length > 1) {
      this.open('pickItem');
      return;
    }
    this.item = row;
    this.open('item');
  }
  async pickItem(asset: Asset) {
    await this.s.select(asset.id);
    if (this.modal() === 'pickItem' && this.a().id === asset.id) {
      this.item = undefined;
      this.open('item');
    }
  }
  suggestRule(x: { source: AssetItem; draft: MaintenanceRule }) {
    this.editRule(x.draft);
    this.ruleSource = x.source;
  }
  selected?: MaintenanceRule;
  groups = [
    { id: 'overdue', title: 'الان وقتشه / عقب‌افتاده', short: 'فوری' },
    { id: 'soon', title: 'نزدیکه — آماده باش', short: 'نزدیک' },
    { id: 'ok', title: 'خیالت راحت', short: 'سالم' },
    { id: 'unset', title: 'ثبت‌نشده', short: 'ثبت‌نشده' },
  ];
  health = computed(() =>
    this.a() ? this.s.health(this.a(), new Date(this.today() + 'T12:00:00')) : [],
  );
  grouped = computed(() =>
    this.groups
      .map((g) => ({ ...g, items: this.health().filter((x) => x.status === g.id) }))
      .filter((g) => g.items.length),
  );
  cards = computed(() =>
    this.s.assets().map((a) => {
      const results = this.s.health(a, new Date(this.today() + 'T12:00:00'));
      return {
        a,
        results,
        counts: this.groups.map((g) => ({
          ...g,
          count: results.filter((x) => x.status === g.id).length,
        })),
      };
    }),
  );

  specs = viewChild(Specs);
  query = signal('');
  cost = totalCost;
  hits = computed(() =>
    globalSearch(this.query(), this.s.assets(), this.s.logs(), this.s.rules(), this.s.items()),
  );
  startNow = true;
  focusWarranty = false;
  category(a: Asset) {
    return this.templates.find((t) => t.category === a.category)?.title;
  }
  upcoming = computed(() => {
    const items: {
      asset: Asset;
      title: string;
      rule?: MaintenanceRule;
      itemId?: string;
      urgent: boolean;
      remaining: string;
    }[] = [];
    for (const { a, results } of this.cards()) {
      for (const r of results)
        if (r.status === 'overdue' || r.status === 'soon')
          items.push({
            asset: a,
            title: r.rule.title,
            rule: r.rule,
            urgent: r.status === 'overdue',
            remaining: [
              r.remainingDays != null ? this.left(r.remainingDays, 'روز') : '',
              r.remainingUsage != null ? this.left(r.remainingUsage, unit[a.usageUnit]) : '',
            ]
              .filter(Boolean)
              .join(' · '),
          });
      const days = upcomingWarranty(a.warrantyUntil, new Date(this.today() + 'T12:00:00'));
      if (days != null)
        items.push({
          asset: a,
          title: 'پایان گارانتی',
          urgent: days <= 0,
          remaining: days === 0 ? 'امروز' : this.left(days, 'روز'),
        });
    }
    const today = this.today();
    const assets = new Map(this.s.assets().map((a) => [a.id, a]));
    for (const x of attention(this.s.items(), today)) {
      const asset = assets.get(x.assetId);
      if (asset && x.dueDate)
        items.push({
          asset,
          itemId: x.id,
          title: x.title,
          urgent: x.dueDate <= today,
          remaining:
            x.dueDate === today
              ? 'امروز'
              : (x.dueDate < today ? 'گذشته · ' : '') + this.j.format(x.dueDate),
        });
    }
    return items.sort((a, b) => Number(b.urgent) - Number(a.urgent));
  });
  start(r: MaintenanceRule) {
    if (
      !r.intervalDays &&
      (!r.intervalUsage || this.a().currentUsage == null || this.a().usageUnit === 'none')
    ) {
      if (r.intervalUsage && this.a().usageUnit !== 'none') this.edit(true);
      else this.editRule(r);
      this.toast.show('ابتدا فاصلهٔ زمانی یا کارکرد فعلی را وارد کنید', 'info');
      return;
    }
    void this.run(
      () =>
        this.s.saveRule({
          ...r,
          baselineDate: this.j.today(),
          baselineUsage: this.a().currentUsage,
        }),
      'یادآور فعال شد',
    );
  }
  constructor() {
    let timer: number;
    const updateDay = () => {
      this.today.set(this.j.today());
      const midnight = new Date();
      midnight.setHours(24, 0, 0, 0);
      clearTimeout(timer);
      timer = window.setTimeout(updateDay, midnight.getTime() - Date.now() + 100);
    };
    updateDay();
    document.addEventListener('visibilitychange', updateDay);
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', updateDay);
    });
    const focusItem = () => {
      const snapshot = this.route.snapshot;
      const id = snapshot.paramMap.get('id');
      const target = snapshot.queryParamMap.get('item');
      if (!target || !id || this.a()?.id !== id) return;
      const row = this.s.items().find((x) => x.id === target && x.assetId === id);
      if (!row) return;
      this.capture(row);
      void this.router.navigate([], {
        relativeTo: this.route,
        replaceUrl: true,
        queryParams: { item: null },
        queryParamsHandling: 'merge',
      });
    };
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.ready() && this.view() === 'asset') focusItem();
    });
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(async (p) => {
      this.modal.set('');

      window.scrollTo(0, 0);
      const currentView =
        (this.route.snapshot.data['view'] as 'home' | 'asset' | 'settings') ?? 'home';
      this.view.set(currentView);
      try {
        await this.s.ready;
        if (currentView === 'asset') {
          const id = p.get('id');
          if (!this.s.assets().length) {
            await this.router.navigateByUrl('/app/home', { replaceUrl: true });
            return;
          }
          if (id && this.s.assets().some((a) => a.id === id)) {
            await this.s.select(id);
            this.expanded.set(false);
            focusItem();
          } else {
            await this.router.navigateByUrl(this.home(), { replaceUrl: true });
            return;
          }
        }
        this.ready.set(true);
        this.update.init();
      } catch {
        this.failed.set(true);
      }
    });
  }

  home() {
    return this.a() ? '/app/assets/' + this.a().id : '/app/home';
  }

  go(url: string) {
    this.modal.set('');
    void this.router.navigateByUrl(url);
  }

  addEntry() {
    if (!this.s.assets().length) this.open('choose');
    else if (this.view() === 'asset' || this.s.assets().length === 1) this.quick();
    else this.open('pick');
  }
  open(name: string) {
    this.toast.text.set('');
    this.modal.set(name);
  }

  openTemplateRequest() {
    this.modal.set('');
    this.feedbackOpen.set(true);
  }

  createTemplate(t: AssetTemplateMeta) {
    this.startNow = true;
    this.focusWarranty = false;
    this.appliancePreset = 'water-filter';
    this.draft = {
      ...stamp(),
      name: '',
      category: t.category,
      usageUnit: t.defaultUsageUnit,
      specs: [],
      parts: [],
    };
    this.open('new');
  }

  selectedApplianceRuleCount(): number {
    return this.appliancePresets.find((p) => p.id === this.appliancePreset)?.rules.length ?? 2;
  }

  edit(usage = false, warranty = false) {
    this.focusWarranty = warranty;
    if (warranty)
      setTimeout(
        () => document.querySelector('.warranty-details')?.scrollIntoView({ block: 'start' }),
        80,
      );
    this.draft = structuredClone(this.a());
    this.open(usage ? 'usage' : 'edit');
  }

  async attachAssetPhoto(input: HTMLInputElement, warranty = false) {
    const file = input.files?.[0];
    if (!file) return;
    this.photoBusy.set(true);
    try {
      this.draft[warranty ? 'warrantyPhotoBase64' : 'photoBase64'] = await compressAssetPhoto(file);
    } catch {
      this.toast.show('خواندن تصویر ممکن نیست', 'error');
    } finally {
      input.value = '';
      this.photoBusy.set(false);
    }
  }

  removeDraftPhoto() {
    this.draft.photoBase64 = undefined;
  }

  async exportPdf() {
    if (this.pdfBusy() || !this.a()) return;
    this.pdfBusy.set(true);
    this.modal.set('');
    try {
      const model = buildPdfReportModel(this.a(), this.s.currentRules(), this.s.currentLogs(), {
        jalali: this.j,
      });
      const { exportAssetLogbookPdf } = await import('./core/services/pdf-export.service');
      await exportAssetLogbookPdf(model);
      this.toast.show('فایل PDF آماده شد');
    } catch {
      this.toast.show('ساخت فایل PDF ممکن نشد', 'error');
    } finally {
      this.pdfBusy.set(false);
    }
  }

  async run(work: () => Promise<void>, message: string) {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await work();
      this.modal.set('');
      this.toast.show(message);
    } catch {
      this.toast.show('ذخیره انجام نشد. مقدارها و فضای دستگاه را بررسی کنید', 'error');
    } finally {
      this.busy.set(false);
    }
  }

  async saveAsset() {
    const create = this.modal() === 'new';
    const a: Asset = {
      ...this.draft,
      name: this.draft.name.trim(),
      currentUsage: this.draft.usageUnit === 'none' ? undefined : this.num(this.draft.currentUsage),
      photoBase64: this.draft.photoBase64 || undefined,
      purchaseDate: this.draft.purchaseDate || undefined,
      warrantyUntil: this.draft.warrantyUntil || undefined,
      warrantyProvider: this.draft.warrantyProvider?.trim() || undefined,
    };
    if (
      !a.name ||
      Number.isNaN(a.currentUsage) ||
      (this.modal() === 'usage' && a.currentUsage == null)
    )
      return this.toast.show('نام و کارکرد را بررسی کنید', 'error');
    if (
      !create &&
      a.currentUsage != null &&
      a.currentUsage < (this.a().currentUsage ?? 0) &&
      !(await this.confirmation.ask(
        'کارکرد از مقدار قبلی کمتر است. اصلاح شود؟',
        'اصلاح کارکرد',
        false,
      ))
    )
      return;
    void this.run(async () => {
      await this.s.saveAsset(
        a,
        create,
        this.appliancePreset,
        this.startNow ? a.purchaseDate?.slice(0, 10) || this.j.today() : undefined,
      );
      if (create) this.go('/app/assets/' + a.id);
    }, 'ذخیره شد');
  }

  async removeAsset() {
    if (
      await this.confirmation.ask(
        '«' +
          this.a().name +
          '» با همهٔ پیگیری‌ها، سرویس‌ها، یادآورها و عکس‌ها حذف شود؟ این کار برگشت‌پذیر نیست.',
      )
    )
      void this.run(async () => {
        await this.s.deleteAsset(this.a().id);
        await this.router.navigateByUrl(this.home(), { replaceUrl: true });
      }, 'وسیله حذف شد');
  }

  editRule(r?: MaintenanceRule) {
    this.ruleSource = undefined;
    this.intervalDraft = decompose(r?.intervalDays);
    this.rule = r
      ? { ...r }
      : { ...stamp(), assetId: this.a().id, title: '', warningThresholdPercent: 85 };
    this.open('rule');
  }

  preset(days: number) {
    this.intervalDraft = decompose(days);
  }
  saveRule() {
    const r = this.rule;
    const d = (this.intervalDraft.count ?? 0) * this.intervalDraft.factor;
    const u = this.a().usageUnit === 'none' ? undefined : this.num(r.intervalUsage);
    if (!r.title.trim() || (!d && !u) || !Number.isInteger(d) || (u != null && !(u > 0)))
      return this.toast.show('نام یادآور و فاصلهٔ زمانی یا کارکرد را وارد کنید', 'error');
    void this.run(
      () =>
        this.s.saveRule(
          {
            ...r,
            title: r.title.trim(),
            intervalDays: d || undefined,
            intervalUsage: u,
            warningThresholdPercent: r.warningThresholdPercent ?? 85,
          },
          this.ruleSource,
        ),
      'یادآور ذخیره شد',
    );
  }

  async deleteRule(r: MaintenanceRule) {
    if (await this.confirmation.ask('یادآور «' + r.title + '» حذف شود؟ سوابق سرویس باقی می‌مانند.'))
      void this.run(() => this.s.deleteRule(r.id), 'یادآور حذف شد');
  }

  interval(r: MaintenanceRule) {
    const schedule = [
      r.intervalUsage && this.a().usageUnit !== 'none'
        ? fa(r.intervalUsage) + ' ' + unit[this.a().usageUnit]
        : '',
      r.intervalDays ? formatIntervalDays(r.intervalDays) : '',
    ]
      .filter(Boolean)
      .join(' یا ');
    const base = schedule ? 'هر ' + schedule : '';
    return [base, r.seasonHint].filter(Boolean).join(' · ');
  }

  left(value: number, u: string) {
    return fa(Math.abs(value)) + ' ' + u + (value < 0 ? ' گذشته' : ' مانده');
  }

  quick(rule?: MaintenanceRule, log?: ServiceLog, source?: AssetItem) {
    this.source = source;
    this.selected = rule;
    this.edited = log;
    this.open('log');
  }

  async fromList(a: Asset, r?: MaintenanceRule) {
    await this.s.select(a.id);
    this.quick(r);
  }
}
