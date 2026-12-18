import { Capacitor } from '@capacitor/core';
import { InjectionToken, Injectable, effect, inject, signal } from '@angular/core';
import type {
  LocalNotificationSchema,
  LocalNotificationsPlugin,
} from '@capacitor/local-notifications';
import { db } from '../db/negahdar.db';
import { Asset, MaintenanceRule, ServiceLog } from '../models/schema.models';
import { AssetStoreService } from './asset-store.service';
import { RadarService } from './radar.service';

export const NOTIFICATION_CHANNEL_ID = 'negahdar_reminders';
export const NOTIFICATION_CHANNEL_NAME = 'یادآور سرویس‌های نگهدار';
export const META_NOTIFICATION_PREFS = 'notificationsPrefs';
export const MONTHLY_CHECKIN_ID = 900001;
export const TEST_NOTIFICATION_ID = 999999;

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

export function buildNotificationPlan(
  assets: readonly Asset[],
  rules: readonly MaintenanceRule[],
  logs: readonly ServiceLog[],
  prefs: NotificationPrefs,
  now = new Date(),
): LocalNotificationSchema[] {
  if (!prefs.enabled) return [];

  const radar = new RadarService();
  const assetMap = new Map(assets.map((a) => [a.id, a]));
  const oneShots: { at: Date; item: LocalNotificationSchema }[] = [];
  const usedIds = new Set<number>([MONTHLY_CHECKIN_ID, TEST_NOTIFICATION_ID]);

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
    if (!calc.lastDate) continue;

    const dueAt = localDateAtHour(calc.lastDate, r.intervalDays, prefs.hour);
    const weekBeforeAt = localDateAtHour(calc.lastDate, r.intervalDays - 7, prefs.hour);

    if (weekBeforeAt && weekBeforeAt.getTime() > now.getTime()) {
      oneShots.push({
        at: weekBeforeAt,
        item: {
          id: allocateId(`rule-7d:${r.id}`),
          title: `یادآور سرویس نزدیک: ${asset.name}`,
          body: `تا ۷ روز دیگر موعد «${r.title}» فرا می‌رسد.`,
          channelId: NOTIFICATION_CHANNEL_ID,
          isExactNotification: false,
          schedule: { at: weekBeforeAt },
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
          isExactNotification: false,
          schedule: { at: dueAt },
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
          isExactNotification: false,
          schedule: { at: warrantyAlertAt },
          extra: { route: `/app/assets/${asset.id}` },
        },
      });
    }
  }

  oneShots.sort((a, b) => a.at.getTime() - b.at.getTime());
  const planned = oneShots.slice(0, 60).map((entry) => entry.item);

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
      isExactNotification: false,
      schedule: {
        at: nextMonth,
        every: 'month',
        repeats: true,
      },
      extra: { route: '/app/home' },
    });
  }

  return planned;
}

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private env = inject(NOTIFICATION_ENV);
  private store = inject(AssetStoreService);

  readonly isNative = this.env.isNativePlatform();
  readonly prefs = signal<NotificationPrefs>(DEFAULT_NOTIFICATION_PREFS);
  readonly scheduledCount = signal(0);
  readonly permissionDenied = signal(false);
  readonly busy = signal(false);

  private loaded = false;
  private debounceTimer = 0;

  constructor() {
    void this.loadPrefs();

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
      if (this.isNative && this.prefs().enabled) {
        await this.rescheduleAll();
      }
    }
  }

  async setEnabled(enabled: boolean): Promise<boolean> {
    this.busy.set(true);
    try {
      if (enabled && this.isNative) {
        const plugin = await this.env.getPlugin();
        let perm = await plugin.checkPermissions();
        if (perm.display !== 'granted') {
          perm = await plugin.requestPermissions();
        }
        if (perm.display !== 'granted') {
          this.permissionDenied.set(true);
          await this.savePrefs({ ...this.prefs(), enabled: false });
          return false;
        }
        this.permissionDenied.set(false);
      }
      await this.savePrefs({ ...this.prefs(), enabled });
      await this.rescheduleAll();
      return enabled;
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

  async rescheduleAll(): Promise<number> {
    if (!this.isNative) {
      this.scheduledCount.set(0);
      return 0;
    }

    try {
      const plugin = await this.env.getPlugin();
      await this.ensureChannel(plugin);

      const pending = await plugin.getPending();
      if (pending.notifications.length) {
        await plugin.cancel({
          notifications: pending.notifications.map((n) => ({ id: n.id })),
        });
      }

      const prefs = this.prefs();
      if (!prefs.enabled) {
        this.scheduledCount.set(0);
        return 0;
      }

      const perm = await plugin.checkPermissions();
      if (perm.display !== 'granted') {
        this.scheduledCount.set(0);
        return 0;
      }

      await this.store.ready;
      const plan = buildNotificationPlan(
        this.store.assets(),
        this.store.rules(),
        this.store.logs(),
        prefs,
        this.env.now(),
      );

      if (plan.length) {
        await plugin.schedule({ notifications: plan });
      }
      this.scheduledCount.set(plan.length);
      return plan.length;
    } catch {
      return 0;
    }
  }

  async sendTestNotification(): Promise<boolean> {
    if (!this.isNative) return false;
    this.busy.set(true);
    try {
      const plugin = await this.env.getPlugin();
      let perm = await plugin.checkPermissions();
      if (perm.display !== 'granted') {
        perm = await plugin.requestPermissions();
      }
      if (perm.display !== 'granted') {
        this.permissionDenied.set(true);
        return false;
      }
      this.permissionDenied.set(false);
      await this.ensureChannel(plugin);
      const fireAt = new Date(this.env.now().getTime() + 3000);
      await plugin.schedule({
        notifications: [
          {
            id: TEST_NOTIFICATION_ID,
            title: 'یادآور آزمایشی نگهدار',
            body: 'اعلان‌های آفلاین روی این دستگاه به درستی کار می‌کنند.',
            channelId: NOTIFICATION_CHANNEL_ID,
            foreground: true,
            isExactNotification: false,
            schedule: { at: fireAt },
          },
        ],
      });
      return true;
    } catch {
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  private async ensureChannel(plugin: LocalNotificationsPlugin): Promise<void> {
    await plugin
      .createChannel({
        id: NOTIFICATION_CHANNEL_ID,
        name: NOTIFICATION_CHANNEL_NAME,
        description: 'یادآور زمان سرویس‌های دوره‌ای و پایان گارانتی وسایل',
        importance: 4,
      })
      .catch(() => {});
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
