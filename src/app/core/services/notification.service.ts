import type { AssetItem } from '../models/schema.models';
import { Capacitor } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';
import {
  InjectionToken,
  Injectable,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import type {
  LocalNotificationSchema,
  LocalNotificationsPlugin,
} from '@capacitor/local-notifications';
import { Toast } from '../../ui';
import { db } from '../db/negahdar.db';
import { Asset, MaintenanceRule, ServiceLog } from '../models/schema.models';
import { AssetStoreService } from './asset-store.service';
import { RadarService } from './radar.service';

export const NOTIFICATION_CHANNEL_ID = 'negahdar_reminders_v2';
export const NOTIFICATION_CHANNEL_NAME = 'یادآور سرویس‌های نگهدار';
export const NOTIFICATION_SMALL_ICON = 'ic_stat_negahdar';
export const META_NOTIFICATION_PREFS = 'notificationsPrefs';
export const MONTHLY_CHECKIN_ID = 900001;
export const TEST_DELAYED_NOTIFICATION_ID = 999998;
export const TEST_NOTIFICATION_ID = 999999;

const PLUGIN_CALL_TIMEOUT_MS = 5000;
const PERMISSION_PROMPT_TIMEOUT_MS = 20000;

export interface NotificationPrefs {
  enabled: boolean;
  hour: number;
  monthlyUsageCheckin: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: false,
  hour: 10,
  monthlyUsageCheckin: true,
};

export interface NotificationActionResult {
  ok: boolean;
  reason?: string;
}

export type NotificationPermissionSummary = 'unknown' | 'granted' | 'denied' | 'prompt';

export interface NotificationEnv {
  isNativePlatform: () => boolean;
  now: () => Date;
  getPlugin: () => Promise<LocalNotificationsPlugin>;
}

export const NOTIFICATION_ENV = new InjectionToken<NotificationEnv>('NOTIFICATION_ENV', {
  providedIn: 'root',
  factory: () => ({
    isNativePlatform: () => Capacitor.isNativePlatform(),
    now: () => new Date(),
    getPlugin: async () => (await import('@capacitor/local-notifications')).LocalNotifications,
  }),
});

export function hashNotificationId(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const positive = hash >>> 1;
  return Math.max(1, Math.min(899999, (positive % 899999) + 1));
}

function localDateAtHour(isoDay: string, offsetDays: number, hour: number): Date | null {
  const parts = isoDay.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [y, m, d] = parts;
  return new Date(y, m - 1, d + offsetDays, hour, 0, 0, 0);
}

function withTimeout<T>(promise: Promise<T>, ms: number, timeoutMessage: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(timeoutMessage)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      },
    );
  });
}

export function buildNotificationPlan(
  assets: readonly Asset[],
  rules: readonly MaintenanceRule[],
  logs: readonly ServiceLog[],
  prefs: NotificationPrefs,
  now = new Date(),
  items: readonly AssetItem[] = [],
  overflow?: (count: number) => void,
): LocalNotificationSchema[] {
  if (!prefs.enabled) return [];

  const radar = new RadarService();
  const assetMap = new Map(assets.map((a) => [a.id, a]));
  const oneShots: { at: Date; item: LocalNotificationSchema }[] = [];
  const usedIds = new Set<number>([
    MONTHLY_CHECKIN_ID,
    TEST_DELAYED_NOTIFICATION_ID,
    TEST_NOTIFICATION_ID,
  ]);

  const allocateId = (seed: string) => {
    let id = hashNotificationId(seed);
    while (usedIds.has(id)) {
      id = (id % 899999) + 1;
    }
    usedIds.add(id);
    return id;
  };

  for (const r of rules) {
    const asset = assetMap.get(r.assetId);
    if (!asset || !r.intervalDays) continue;

    const calc = radar.calculate(
      r,
      logs,
      asset.usageUnit === 'none' ? undefined : asset.currentUsage,
      now,
    );
    if (!calc.startDate) continue;

    const dueAt = localDateAtHour(calc.startDate, r.intervalDays, prefs.hour);
    const advance = r.intervalDays <= 14 ? 0 : r.intervalDays <= 30 ? 2 : 7;
    const advanceAt =
      advance && localDateAtHour(calc.startDate, r.intervalDays - advance, prefs.hour);

    if (advanceAt && advanceAt.getTime() > now.getTime()) {
      oneShots.push({
        at: advanceAt,
        item: {
          id: allocateId(`rule-7d:${r.id}`),
          title: `یادآور سرویس نزدیک: ${asset.name}`,
          body: `تا ${advance === 2 ? '۲' : '۷'} روز دیگر موعد «${r.title}» فرا می‌رسد.`,
          channelId: NOTIFICATION_CHANNEL_ID,
          smallIcon: NOTIFICATION_SMALL_ICON,
          isExactNotification: false,
          schedule: { at: advanceAt, allowWhileIdle: true },
          extra: { route: `/app/assets/${asset.id}` },
        },
      });
    }

    if (dueAt && dueAt.getTime() > now.getTime()) {
      oneShots.push({
        at: dueAt,
        item: {
          id: allocateId(`rule-due:${r.id}`),
          title: `موعد سرویس رسید: ${asset.name}`,
          body: `امروز زمان انجام «${r.title}» است.`,
          channelId: NOTIFICATION_CHANNEL_ID,
          smallIcon: NOTIFICATION_SMALL_ICON,
          isExactNotification: false,
          schedule: { at: dueAt, allowWhileIdle: true },
          extra: { route: `/app/assets/${asset.id}` },
        },
      });
    }
  }

  for (const asset of assets) {
    if (!asset.warrantyUntil) continue;
    const warrantyAlertAt = localDateAtHour(asset.warrantyUntil, -14, prefs.hour);
    if (warrantyAlertAt && warrantyAlertAt.getTime() > now.getTime()) {
      const providerNote = asset.warrantyProvider ? ` (${asset.warrantyProvider})` : '';
      oneShots.push({
        at: warrantyAlertAt,
        item: {
          id: allocateId(`warranty-14d:${asset.id}`),
          title: `یادآور پایان گارانتی: ${asset.name}`,
          body: `۱۴ روز تا پایان گارانتی${providerNote} باقی مانده است.`,
          channelId: NOTIFICATION_CHANNEL_ID,
          smallIcon: NOTIFICATION_SMALL_ICON,
          isExactNotification: false,
          schedule: { at: warrantyAlertAt, allowWhileIdle: true },
          extra: { route: `/app/assets/${asset.id}` },
        },
      });
    }
  }

  const candidates = items
    .filter((x) => x.status === 'open' && x.notify && x.dueDate && assetMap.has(x.assetId))
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!) || a.id.localeCompare(b.id));
  for (const x of candidates) {
    const at = localDateAtHour(x.dueDate!, 0, prefs.hour);
    if (!at || at <= now) continue;
    oneShots.push({
      at,
      item: {
        id: allocateId('item:' + x.id),
        title: 'موعد پیگیری',
        body: 'برای مشاهدهٔ جزئیات، پرونده را باز کنید.',
        channelId: NOTIFICATION_CHANNEL_ID,
        smallIcon: NOTIFICATION_SMALL_ICON,
        isExactNotification: false,
        schedule: { at, allowWhileIdle: true },
        extra: { route: '/app/assets/' + x.assetId + '?item=' + x.id },
      },
    });
  }

  // Stable sort preserves service and warranty priority on tied dates.
  oneShots.sort((a, b) => a.at.getTime() - b.at.getTime());
  overflow?.(Math.max(0, oneShots.length - 60));
  const planned = oneShots.slice(0, 60).map((x) => x.item);
  if (prefs.monthlyUsageCheckin && assets.some((a) => a.usageUnit !== 'none')) {
    const nextMonth = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 30,
      prefs.hour,
      0,
      0,
      0,
    );
    planned.push({
      id: MONTHLY_CHECKIN_ID,
      title: 'یادآور ثبت کارکرد ماهانه',
      body: 'کارکرد فعلی وسایلتان را در نگهدار به‌روزرسانی کنید تا رادار دقیق بماند.',
      channelId: NOTIFICATION_CHANNEL_ID,
      smallIcon: NOTIFICATION_SMALL_ICON,
      isExactNotification: false,
      schedule: {
        at: nextMonth,
        every: 'month',
        repeats: true,
        allowWhileIdle: true,
      },
      extra: { route: '/app/home' },
    });
  }

  return planned;
}

@Injectable({ providedIn: 'root' })
export class NotificationService implements OnDestroy {
  private env = inject(NOTIFICATION_ENV);
  private store = inject(AssetStoreService);
  private toast = inject(Toast, { optional: true });

  readonly isNative = this.env.isNativePlatform();
  readonly prefs = signal<NotificationPrefs>(DEFAULT_NOTIFICATION_PREFS);
  readonly scheduledCount = signal(0);
  readonly deferredCount = signal(0);
  readonly permissionStatus = signal<NotificationPermissionSummary>('unknown');
  readonly permissionDenied = computed(() => this.permissionStatus() === 'denied');
  readonly lastError = signal('');
  readonly busy = signal(false);
  readonly lastReceived = signal<{ title: string; body: string } | null>(null);

  private loaded = false;
  private debounceTimer = 0;
  private listenerHandle: PluginListenerHandle | null = null;
  private listenerPromise: Promise<void> | null = null;
  private foregroundCallback?: (notification: { title: string; body: string }) => void;

  private readonly onVisibilityChange = () => {
    if (
      typeof document !== 'undefined' &&
      document.visibilityState === 'visible' &&
      this.isNative
    ) {
      void this.refreshDiagnostics();
      if (this.loaded && this.prefs().enabled) void this.rescheduleAll();
    }
  };

  constructor() {
    void this.loadPrefs();

    if (typeof document !== 'undefined' && this.isNative) {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }

    effect(() => {
      const version = this.store.changeVersion();
      const prefs = this.prefs();
      if (!this.loaded || !this.isNative || !prefs.enabled) return;
      if (version >= 0) {
        clearTimeout(this.debounceTimer);
        this.debounceTimer = window.setTimeout(() => void this.rescheduleAll(), 400);
      }
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.debounceTimer);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    void this.listenerHandle?.remove();
  }

  onForegroundNotification(
    callback: (notification: { title: string; body: string }) => void,
  ): void {
    this.foregroundCallback = callback;
  }

  async loadPrefs(): Promise<void> {
    try {
      const row = await db.meta.get(META_NOTIFICATION_PREFS);
      if (row?.value) {
        const parsed = JSON.parse(row.value) as Partial<NotificationPrefs>;
        this.prefs.set({
          enabled: Boolean(parsed.enabled),
          hour: typeof parsed.hour === 'number' ? parsed.hour : 10,
          monthlyUsageCheckin: parsed.monthlyUsageCheckin !== false,
        });
      }
    } catch {
      // Keep defaults if meta cannot be read.
    } finally {
      this.loaded = true;
      if (this.isNative) {
        await this.ensureForegroundListener();
        await this.refreshDiagnostics();
        if (this.prefs().enabled) {
          await this.rescheduleAll();
        }
      }
    }
  }

  async refreshDiagnostics(): Promise<void> {
    if (!this.isNative) return;
    try {
      const plugin = await this.env.getPlugin();
      await this.ensureChannel(plugin);
      const granted = await this.isPermissionGranted(plugin);
      this.permissionStatus.set(granted ? 'granted' : 'denied');
      const pending = await withTimeout(
        plugin.getPending(),
        PLUGIN_CALL_TIMEOUT_MS,
        'دریافت لیست یادآورها زمان‌بر شد',
      );
      this.scheduledCount.set(pending.notifications.length);
    } catch {
      // Keep previous diagnostics without locking UI.
    }
  }

  async setEnabled(enabled: boolean): Promise<NotificationActionResult> {
    if (this.busy()) {
      return { ok: false, reason: 'عملیات قبلی هنوز در حال انجام است' };
    }
    this.busy.set(true);
    this.lastError.set('');
    try {
      if (enabled && this.isNative) {
        const plugin = await this.env.getPlugin();
        await this.ensureForegroundListener();
        await this.ensureChannel(plugin);
        const granted = await this.ensurePermission(plugin);
        if (!granted) {
          const reason = 'مجوز اعلان در تنظیمات گوشی مسدود است';
          this.lastError.set(reason);
          await this.savePrefs({ ...this.prefs(), enabled: false });
          return { ok: false, reason };
        }
      }
      await this.savePrefs({ ...this.prefs(), enabled });
      await this.rescheduleAll();
      return { ok: true };
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'تغییر وضعیت اعلان ممکن نشد';
      this.lastError.set(reason);
      return { ok: false, reason };
    } finally {
      this.busy.set(false);
    }
  }

  async setHour(hour: number): Promise<void> {
    await this.savePrefs({ ...this.prefs(), hour });
    if (this.prefs().enabled) {
      await this.rescheduleAll();
    }
  }

  async setMonthlyCheckin(monthlyUsageCheckin: boolean): Promise<void> {
    await this.savePrefs({ ...this.prefs(), monthlyUsageCheckin });
    if (this.prefs().enabled) {
      await this.rescheduleAll();
    }
  }

  private scheduling = Promise.resolve(0);
  rescheduleAll(): Promise<number> {
    this.scheduling = this.scheduling.then(
      () => this.replacePlan(),
      () => this.replacePlan(),
    );
    return this.scheduling;
  }
  private async replacePlan(): Promise<number> {
    if (!this.isNative) {
      this.deferredCount.set(0);
      this.scheduledCount.set(0);
      return 0;
    }

    try {
      const plugin = await this.env.getPlugin();
      await this.ensureChannel(plugin);

      const pending = await withTimeout(
        plugin.getPending(),
        PLUGIN_CALL_TIMEOUT_MS,
        'بررسی یادآورها با خطا مواجه شد',
      );
      const cancelObsolete = async (keep: Set<number>) => {
        const obsolete = pending.notifications.filter(
          (n) => !keep.has(n.id) && n.id !== TEST_DELAYED_NOTIFICATION_ID,
        );
        if (!obsolete.length) return;
        await withTimeout(
          plugin.cancel({
            notifications: obsolete.map((n) => ({ id: n.id })),
          }),
          PLUGIN_CALL_TIMEOUT_MS,
          'پاک‌سازی یادآورهای قبلی زمان‌بر شد',
        );
      };

      const prefs = this.prefs();
      if (!prefs.enabled) {
        await cancelObsolete(new Set());
        this.deferredCount.set(0);
        this.scheduledCount.set(0);
        return 0;
      }

      const granted = await this.isPermissionGranted(plugin);
      if (!granted) {
        await cancelObsolete(new Set());
        this.permissionStatus.set('denied');
        this.deferredCount.set(0);
        this.scheduledCount.set(0);
        return 0;
      }

      this.permissionStatus.set('granted');
      await this.store.ready;
      const plan = buildNotificationPlan(
        this.store.assets(),
        this.store.rules(),
        this.store.logs(),
        prefs,
        this.env.now(),
        this.store.items(),
        (count) => this.deferredCount.set(count),
      );

      if (plan.length) {
        await withTimeout(
          plugin.schedule({ notifications: plan }),
          PLUGIN_CALL_TIMEOUT_MS,
          'ثبت زمان‌بندی اعلان‌ها ناموفق بود',
        );
      }
      // Submit replacements with stable IDs before removing obsolete schedules.
      await cancelObsolete(new Set(plan.map((n) => n.id)));
      this.scheduledCount.set(plan.length);
      this.lastError.set('');
      return plan.length;
    } catch (err) {
      this.lastError.set(err instanceof Error ? err.message : 'زمان‌بندی اعلان‌ها انجام نشد');
      return 0;
    }
  }

  async sendTestNotification(): Promise<NotificationActionResult> {
    if (!this.isNative) {
      return { ok: false, reason: 'اعلان آزمایشی فقط در نسخه اندروید فعال است' };
    }
    if (this.busy()) {
      return { ok: false, reason: 'لطفاً چند لحظه صبر کنید' };
    }
    this.busy.set(true);
    this.lastError.set('');
    try {
      const plugin = await this.env.getPlugin();
      await this.ensureForegroundListener();
      const granted = await this.ensurePermission(plugin);
      if (!granted) {
        const reason = 'مجوز اعلان در تنظیمات گوشی مسدود است';
        this.lastError.set(reason);
        return { ok: false, reason };
      }

      await this.ensureChannel(plugin);
      await withTimeout(
        plugin.schedule({
          notifications: [
            {
              id: TEST_NOTIFICATION_ID,
              title: 'اعلان آزمایشی نگهدار',
              body: 'اعلان‌های آفلاین و کانال یادآورها با موفقیت کار می‌کنند.',
              channelId: NOTIFICATION_CHANNEL_ID,
              smallIcon: NOTIFICATION_SMALL_ICON,
              foreground: true,
              isExactNotification: false,
            },
          ],
        }),
        PLUGIN_CALL_TIMEOUT_MS,
        'ارسال اعلان فوری پاسخ نداد',
      );
      return { ok: true };
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'ارسال اعلان با خطا مواجه شد';
      this.lastError.set(reason);
      return { ok: false, reason };
    } finally {
      this.busy.set(false);
    }
  }

  async sendDelayedBackgroundTest(): Promise<NotificationActionResult> {
    if (!this.isNative) {
      return { ok: false, reason: 'تست پس‌زمینه فقط در نسخه اندروید فعال است' };
    }
    if (this.busy()) {
      return { ok: false, reason: 'لطفاً چند لحظه صبر کنید' };
    }
    this.busy.set(true);
    this.lastError.set('');
    try {
      const plugin = await this.env.getPlugin();
      await this.ensureForegroundListener();
      const granted = await this.ensurePermission(plugin);
      if (!granted) {
        const reason = 'مجوز اعلان در تنظیمات گوشی مسدود است';
        this.lastError.set(reason);
        return { ok: false, reason };
      }

      await this.ensureChannel(plugin);
      const fireAt = new Date(this.env.now().getTime() + 10_000);
      await withTimeout(
        plugin.schedule({
          notifications: [
            {
              id: TEST_DELAYED_NOTIFICATION_ID,
              title: 'تست یادآور پس‌زمینه نگهدار',
              body: 'یادآور زمان‌بندی‌شده حتی پس از خروج از برنامه به درستی عمل کرد.',
              channelId: NOTIFICATION_CHANNEL_ID,
              smallIcon: NOTIFICATION_SMALL_ICON,
              foreground: true,
              isExactNotification: false,
              schedule: { at: fireAt, allowWhileIdle: true },
            },
          ],
        }),
        PLUGIN_CALL_TIMEOUT_MS,
        'زمان‌بندی تست پس‌زمینه پاسخ نداد',
      );
      return { ok: true };
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'زمان‌بندی تست پس‌زمینه انجام نشد';
      this.lastError.set(reason);
      return { ok: false, reason };
    } finally {
      this.busy.set(false);
    }
  }

  private async ensureForegroundListener(): Promise<void> {
    if (this.listenerHandle || this.listenerPromise) {
      return this.listenerPromise ?? Promise.resolve();
    }
    this.listenerPromise = (async () => {
      try {
        const plugin = await this.env.getPlugin();
        if (typeof plugin.addListener !== 'function') return;
        this.listenerHandle = await plugin.addListener('localNotificationReceived', (notif) => {
          const payload = {
            title: notif.title ?? 'یادآور نگهدار',
            body: notif.body ?? '',
          };
          this.lastReceived.set(payload);
          this.foregroundCallback?.(payload);
          this.toast?.show(`${payload.title}${payload.body ? ': ' + payload.body : ''}`);
        });
      } catch {
        // Ignore if listener cannot be registered.
      } finally {
        this.listenerPromise = null;
      }
    })();
    return this.listenerPromise;
  }

  private async isPermissionGranted(plugin: LocalNotificationsPlugin): Promise<boolean> {
    try {
      const perm = await withTimeout(
        plugin.checkPermissions(),
        PLUGIN_CALL_TIMEOUT_MS,
        'بررسی مجوز اعلان زمان‌بر شد',
      );
      if (perm.display === 'granted') return true;
    } catch {
      // Fallback to areEnabled below.
    }
    if (typeof plugin.areEnabled === 'function') {
      try {
        const res = await withTimeout(
          plugin.areEnabled(),
          PLUGIN_CALL_TIMEOUT_MS,
          'بررسی وضعیت اعلان زمان‌بر شد',
        );
        return Boolean(res?.value);
      } catch {
        return false;
      }
    }
    return false;
  }

  private async ensurePermission(plugin: LocalNotificationsPlugin): Promise<boolean> {
    const check = await withTimeout(
      plugin.checkPermissions(),
      PLUGIN_CALL_TIMEOUT_MS,
      'بررسی مجوز اعلان پاسخ نداد',
    );
    if (check.display === 'granted') {
      this.permissionStatus.set('granted');
      return true;
    }

    const req = await withTimeout(
      plugin.requestPermissions(),
      PERMISSION_PROMPT_TIMEOUT_MS,
      'پاسخ مجوز اعلان دریافت نشد',
    );
    if (req.display === 'granted') {
      this.permissionStatus.set('granted');
      return true;
    }

    const enabledFallback = await this.isPermissionGranted(plugin);
    this.permissionStatus.set(enabledFallback ? 'granted' : 'denied');
    return enabledFallback;
  }

  private async ensureChannel(plugin: LocalNotificationsPlugin): Promise<void> {
    await withTimeout(
      plugin.createChannel({
        id: NOTIFICATION_CHANNEL_ID,
        name: NOTIFICATION_CHANNEL_NAME,
        description: 'یادآور زمان سرویس‌های دوره‌ای و پایان گارانتی وسایل',
        importance: 4,
        visibility: 1,
        vibration: true,
        lights: true,
      }),
      PLUGIN_CALL_TIMEOUT_MS,
      'ساخت کانال اعلان ناموفق بود',
    );
  }

  private async savePrefs(next: NotificationPrefs): Promise<void> {
    this.prefs.set(next);
    try {
      await db.meta.put({ key: META_NOTIFICATION_PREFS, value: JSON.stringify(next) });
    } catch {
      // Ignore storage failures.
    }
  }
}
