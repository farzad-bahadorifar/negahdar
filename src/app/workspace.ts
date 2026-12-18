import { Component, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AssetStoreService, stamp } from './core/services/asset-store.service';
import { UpdateCheckService } from './core/services/update-check.service';
import { assetPhotoSrc, compressAssetPhoto } from './core/services/compress-image';
import { Asset, MaintenanceRule, ServiceLog } from './core/models/schema.models';
import { fa, formatIntervalDays, parseNumber, unit } from './core/services/numbers';
import { NumberInput } from './number-input';
import { Icon, Sheet, Toast } from './ui';
import { SettingsPage } from './settings';
import { Specs } from './specs';
import { Timeline } from './timeline';
import { QuickLog } from './quick-log';

@Component({
  imports: [
    Icon,
    Sheet,
    FormsModule,
    RouterLink,
    SettingsPage,
    Specs,
    Timeline,
    QuickLog,
    NumberInput,
  ],
  templateUrl: './workspace.html',
})
export class Workspace {
  s = inject(AssetStoreService);
  update = inject(UpdateCheckService);
  router = inject(Router);
  route = inject(ActivatedRoute);
  toast = inject(Toast);
  view = signal<'home' | 'asset' | 'settings'>(
    (this.route.snapshot.data['view'] as 'home' | 'asset' | 'settings') ?? 'home',
  );
  ready = signal(false);
  failed = signal(false);
  tab = signal(0);
  modal = signal('');
  busy = signal(false);
  photoBusy = signal(false);
  a = this.s.active;
  fa = fa;
  unit = unit;
  num = parseNumber;
  photoSrc = assetPhotoSrc;
  draft!: Asset;
  rule!: MaintenanceRule;
  months?: number;
  edited?: ServiceLog;
  selected?: MaintenanceRule;
  groups = [
    { id: 'overdue', title: 'الان وقتشه / عقب‌افتاده', short: 'فوری' },
    { id: 'soon', title: 'نزدیکه — آماده باش', short: 'نزدیک' },
    { id: 'ok', title: 'خیالت راحت', short: 'سالم' },
    { id: 'unset', title: 'ثبت‌نشده', short: 'ثبت‌نشده' },
  ];
  health = computed(() => (this.a() ? this.s.health(this.a()) : []));
  grouped = computed(() =>
    this.groups
      .map((g) => ({ ...g, items: this.health().filter((x) => x.status === g.id) }))
      .filter((g) => g.items.length),
  );
  cards = computed(() =>
    this.s.assets().map((a) => {
      const results = this.s.health(a);
      return {
        a,
        counts: this.groups.map((g) => ({
          ...g,
          count: results.filter((x) => x.status === g.id).length,
        })),
      };
    }),
  );
  overallRadar = computed(() => {
    const totals = { overdue: 0, soon: 0, ok: 0 };
    for (const c of this.cards()) {
      for (const g of c.counts) {
        if (g.id === 'overdue' || g.id === 'soon' || g.id === 'ok') {
          totals[g.id] += g.count;
        }
      }
    }
    return totals;
  });

  constructor() {
    const media = matchMedia('(prefers-color-scheme: dark)');
    const apply = () =>
      (document.documentElement.dataset['theme'] =
        this.s.theme() === 'system' ? (media.matches ? 'dark' : 'light') : this.s.theme());
    effect((cleanup) => {
      apply();
      media.addEventListener('change', apply);
      cleanup(() => media.removeEventListener('change', apply));
    });
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(async (p) => {
      this.modal.set('');
      this.tab.set(0);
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

  openActiveAsset() {
    if (this.a()) {
      this.go('/app/assets/' + this.a().id);
    } else {
      this.toast.show('ابتدا یک وسیله اضافه کنید');
      this.go('/app/home');
    }
  }

  open(name: string) {
    this.toast.text.set('');
    this.modal.set(name);
  }

  create(vehicle: boolean) {
    this.draft = {
      ...stamp(),
      name: '',
      category: vehicle ? 'vehicle' : 'general',
      usageUnit: vehicle ? 'km' : 'none',
      specs: [],
      parts: [],
    };
    this.open('new');
  }

  edit(usage = false) {
    this.draft = structuredClone(this.a());
    this.open(usage ? 'usage' : 'edit');
  }

  async attachAssetPhoto(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    this.photoBusy.set(true);
    try {
      this.draft.photoBase64 = await compressAssetPhoto(file);
    } catch {
      this.toast.show('خواندن تصویر ممکن نیست');
    } finally {
      input.value = '';
      this.photoBusy.set(false);
    }
  }

  removeDraftPhoto() {
    this.draft.photoBase64 = undefined;
  }

  async run(work: () => Promise<void>, message: string) {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await work();
      this.modal.set('');
      this.toast.show(message);
    } catch {
      this.toast.show('ذخیره انجام نشد. مقدارها و فضای دستگاه را بررسی کنید');
    } finally {
      this.busy.set(false);
    }
  }

  saveAsset() {
    const create = this.modal() === 'new';
    const a = {
      ...this.draft,
      name: this.draft.name.trim(),
      currentUsage: this.draft.usageUnit === 'none' ? undefined : this.num(this.draft.currentUsage),
      photoBase64: this.draft.photoBase64 || undefined,
    };
    if (
      !a.name ||
      Number.isNaN(a.currentUsage) ||
      (this.modal() === 'usage' && a.currentUsage == null)
    )
      return this.toast.show('نام و کارکرد را بررسی کنید');
    if (
      !create &&
      a.currentUsage != null &&
      a.currentUsage < (this.a().currentUsage ?? 0) &&
      !confirm('کارکرد از مقدار قبلی کمتر است. اصلاح شود؟')
    )
      return;
    void this.run(async () => {
      await this.s.saveAsset(a, create);
      if (create) this.go('/app/assets/' + a.id);
    }, 'ذخیره شد');
  }

  removeAsset() {
    if (
      confirm(
        '«' +
          this.a().name +
          '» با همهٔ سرویس‌ها، قوانین و عکس‌ها حذف شود؟ این کار برگشت‌پذیر نیست.',
      )
    )
      void this.run(async () => {
        await this.s.deleteAsset(this.a().id);
        await this.router.navigateByUrl(this.home(), { replaceUrl: true });
      }, 'وسیله حذف شد');
  }

  editRule(r?: MaintenanceRule) {
    this.months = undefined;
    this.rule = r
      ? { ...r }
      : { ...stamp(), assetId: this.a().id, title: '', warningThresholdPercent: 85 };
    this.open('rule');
  }

  saveRule() {
    const r = this.rule;
    const m = this.num(this.months) ?? 0;
    const d = this.num(r.intervalDays) ?? 0;
    const t = this.num(r.warningThresholdPercent) ?? 85;
    const u = this.a().usageUnit === 'none' ? undefined : this.num(r.intervalUsage);
    if (
      !r.title.trim() ||
      !Number.isInteger(m) ||
      !Number.isInteger(d) ||
      !(t >= 0 && t <= 100) ||
      (u != null && !(u > 0))
    )
      return this.toast.show('عنوان و فاصله‌های زمانی و کارکرد را بررسی کنید');
    void this.run(
      () =>
        this.s.saveRule({
          ...r,
          title: r.title.trim(),
          intervalDays: d + m * 30 || undefined,
          intervalUsage: u,
          warningThresholdPercent: t,
        }),
      'قانون ذخیره شد',
    );
  }

  deleteRule(r: MaintenanceRule) {
    if (confirm('قانون «' + r.title + '» حذف شود؟ سوابق سرویس باقی می‌مانند.'))
      void this.run(() => this.s.deleteRule(r.id), 'قانون حذف شد');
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

  quick(rule?: MaintenanceRule, log?: ServiceLog) {
    this.selected = rule;
    this.edited = log;
    this.open('log');
  }

  async fromList(a: Asset) {
    await this.s.select(a.id);
    this.quick();
  }
}
