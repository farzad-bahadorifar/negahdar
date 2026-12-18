import { TestBed } from '@angular/core/testing';
import type { LocalNotificationsPlugin } from '@capacitor/local-notifications';
import { db } from '../db/negahdar.db';
import { Asset, MaintenanceRule, ServiceLog } from '../models/schema.models';
import { AssetStoreService, stamp } from './asset-store.service';
import {
  NOTIFICATION_CHANNEL_ID,
  NOTIFICATION_ENV,
  NotificationService,
  TEST_NOTIFICATION_ID,
  buildNotificationPlan,
} from './notification.service';

describe('buildNotificationPlan', () => {
  const now = new Date(2026, 2, 10, 8, 0, 0); // 2026-03-10 08:00
  const asset: Asset = {
    ...stamp(),
    name: 'خودرو آزمون',
    category: 'vehicle',
    usageUnit: 'km',
    currentUsage: 10000,
    warrantyUntil: '2026-03-30',
    warrantyProvider: 'ایران‌خودرو',
    specs: [],
    parts: [],
  };
  const rule: MaintenanceRule = {
    ...stamp(),
    assetId: asset.id,
    title: 'روغن موتور',
    intervalDays: 30,
    warningThresholdPercent: 85,
  };
  const log: ServiceLog = {
    ...stamp(),
    assetId: asset.id,
    title: 'روغن موتور',
    date: '2026-03-01',
    ruleIds: [rule.id],
    attachmentIds: [],
  };

  it('returns empty list when notifications are disabled', () => {
    expect(
      buildNotificationPlan(
        [asset],
        [rule],
        [log],
        {
          enabled: false,
          hour: 10,
          monthlyUsageCheckin: true,
        },
        now,
      ),
    ).toEqual([]);
  });

  it('schedules 7-day advance, due-day, 14-day warranty, and monthly checkin with inexact alarms', () => {
    const plan = buildNotificationPlan(
      [asset],
      [rule],
      [log],
      { enabled: true, hour: 10, monthlyUsageCheckin: true },
      now,
    );

    expect(plan).toHaveLength(4);
    expect(plan.every((n) => n.channelId === NOTIFICATION_CHANNEL_ID)).toBe(true);
    expect(plan.every((n) => n.isExactNotification === false)).toBe(true);

    expect(
      plan.some((n) => n.title.includes('یادآور پایان گارانتی') && n.body.includes('ایران‌خودرو')),
    ).toBe(true);
    expect(
      plan.some((n) => n.title.includes('یادآور سرویس نزدیک') && n.body.includes('روغن موتور')),
    ).toBe(true);
    expect(plan.some((n) => n.title.includes('موعد سرویس رسید'))).toBe(true);
    expect(
      plan.some((n) => n.title.includes('یادآور ثبت کارکرد ماهانه') && n.schedule?.repeats),
    ).toBe(true);
  });

  it('skips past reminder dates cleanly', () => {
    const pastLog: ServiceLog = { ...log, date: '2025-01-01' };
    const plan = buildNotificationPlan(
      [{ ...asset, warrantyUntil: '2026-03-15' }],
      [rule],
      [pastLog],
      { enabled: true, hour: 10, monthlyUsageCheckin: false },
      now,
    );
    expect(plan).toEqual([]);
  });
});

describe('NotificationService', () => {
  let mockPlugin: {
    checkPermissions: ReturnType<typeof vi.fn>;
    requestPermissions: ReturnType<typeof vi.fn>;
    createChannel: ReturnType<typeof vi.fn>;
    getPending: ReturnType<typeof vi.fn>;
    cancel: ReturnType<typeof vi.fn>;
    schedule: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
    mockPlugin = {
      checkPermissions: vi.fn(async () => ({ display: 'granted' })),
      requestPermissions: vi.fn(async () => ({ display: 'granted' })),
      createChannel: vi.fn(async () => {}),
      getPending: vi.fn(async () => ({ notifications: [{ id: 123 }] })),
      cancel: vi.fn(async () => {}),
      schedule: vi.fn(async () => ({ notifications: [] })),
    };
    TestBed.configureTestingModule({
      providers: [
        {
          provide: NOTIFICATION_ENV,
          useValue: {
            isNativePlatform: () => true,
            now: () => new Date(2026, 2, 10, 8, 0, 0),
            getPlugin: async () => mockPlugin as unknown as LocalNotificationsPlugin,
          },
        },
      ],
    });
  });

  afterEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
    TestBed.resetTestingModule();
  });

  it('enables notifications, reschedules on asset save, and sends 3-second test notification', async () => {
    const store = TestBed.inject(AssetStoreService);
    await store.ready;
    await store.saveAsset(
      {
        ...stamp(),
        name: 'پژو',
        category: 'vehicle',
        usageUnit: 'km',
        currentUsage: 50000,
        specs: [],
        parts: [],
      },
      true,
    );

    const svc = TestBed.inject(NotificationService);
    await svc.loadPrefs();
    const enabled = await svc.setEnabled(true);
    expect(enabled).toBe(true);
    expect(mockPlugin.createChannel).toHaveBeenCalled();
    expect(mockPlugin.cancel).toHaveBeenCalledWith({ notifications: [{ id: 123 }] });
    expect(mockPlugin.schedule).toHaveBeenCalled();
    expect(svc.scheduledCount()).toBe(1);

    const testSent = await svc.sendTestNotification();
    expect(testSent).toBe(true);
    const lastCall = mockPlugin.schedule.mock.calls.at(-1)?.[0];
    expect(lastCall.notifications[0]).toMatchObject({
      id: TEST_NOTIFICATION_ID,
      foreground: true,
      isExactNotification: false,
    });
  });
});
