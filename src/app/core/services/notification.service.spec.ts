import { TestBed } from '@angular/core/testing';
import type { LocalNotificationsPlugin } from '@capacitor/local-notifications';
import { Toast } from '../../ui';
import { db } from '../db/negahdar.db';
import { Asset, MaintenanceRule, ServiceLog } from '../models/schema.models';
import { AssetStoreService, stamp } from './asset-store.service';
import {
  NOTIFICATION_CHANNEL_ID,
  NOTIFICATION_ENV,
  NotificationService,
  TEST_DELAYED_NOTIFICATION_ID,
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

  it('schedules both reminders from a baseline without logs', () => {
    const plan = buildNotificationPlan(
      [{ ...asset, warrantyUntil: undefined }],
      [{ ...rule, baselineDate: '2026-03-01' }],
      [],
      { enabled: true, hour: 10, monthlyUsageCheckin: false },
      now,
    );
    expect(plan.map((n) => n.schedule?.at)).toEqual([
      new Date(2026, 2, 29, 10),
      new Date(2026, 2, 31, 10),
    ]);
  });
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

  it('limits short cycles to the due day and only schedules opted-in open items', () => {
    const prefs = { enabled: true, hour: 10, monthlyUsageCheckin: false };
    const x = {
      ...stamp(),
      title: 'private',
      kind: 'issue' as const,
      status: 'open' as const,
      assetId: asset.id,
      dueDate: '2026-03-16',
      notify: true,
    };
    const plan = buildNotificationPlan(
      [{ ...asset, warrantyUntil: undefined }],
      [{ ...rule, intervalDays: 14 }],
      [log],
      prefs,
      now,
      [
        x,
        { ...x, notify: false },
        { ...x, status: 'resolved' },
        { ...x, status: 'dismissed' },
        { ...x, dueDate: undefined },
        { ...x, dueDate: '2025-01-01' },
      ],
    );
    expect(plan).toHaveLength(2);
    expect(plan[1].schedule?.at).toEqual(new Date(2026, 2, 16, 10));
    expect(JSON.stringify(plan)).not.toContain('private');
    const many = Array.from({ length: 75 }, () => ({ ...x, id: crypto.randomUUID() }));
    const full = buildNotificationPlan([asset], [], [], prefs, now, many);
    expect(full).toHaveLength(60);
    expect(new Set(full.map((n) => n.id)).size).toBe(60);
    expect(full[0].title).toContain('گارانتی');
    const overflow = vi.fn();
    const urgent = buildNotificationPlan(
      [asset],
      Array.from({ length: 65 }, () => ({
        ...rule,
        id: crypto.randomUUID(),
        baselineDate: '2026-03-10',
      })),
      [],
      prefs,
      now,
      [{ ...x, dueDate: '2026-03-11' }],
      overflow,
    );
    expect(urgent[0].extra.route).toContain(x.id);
    expect(overflow).toHaveBeenCalledWith(72);
    expect(
      buildNotificationPlan([asset], [{ ...rule, intervalDays: 90 }], [log], prefs, now)[0].title,
    ).toContain('گارانتی');
    expect(
      buildNotificationPlan([asset], [{ ...rule, intervalDays: 90 }], [log], prefs, now)[1].schedule
        ?.at,
    ).toEqual(new Date(2026, 4, 23, 10));
  });
  it('schedules 7-day advance, due-day, 14-day warranty, and monthly checkin with inexact alarms', () => {
    const plan = buildNotificationPlan(
      [asset],
      [{ ...rule, intervalDays: 90 }],
      [log],
      { enabled: true, hour: 10, monthlyUsageCheckin: true },
      now,
    );

    expect(plan).toHaveLength(4);
    expect(plan.every((n) => n.channelId === NOTIFICATION_CHANNEL_ID)).toBe(true);
    expect(plan.every((n) => n.isExactNotification === false)).toBe(true);
    expect(plan.every((n) => n.schedule?.allowWhileIdle === true)).toBe(true);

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
  let receivedListener: ((notif: { title?: string; body?: string }) => void) | null = null;
  let toastSpy: { show: ReturnType<typeof vi.fn> };
  let mockPlugin: {
    checkPermissions: ReturnType<typeof vi.fn>;
    requestPermissions: ReturnType<typeof vi.fn>;
    areEnabled: ReturnType<typeof vi.fn>;
    createChannel: ReturnType<typeof vi.fn>;
    getPending: ReturnType<typeof vi.fn>;
    cancel: ReturnType<typeof vi.fn>;
    schedule: ReturnType<typeof vi.fn>;
    addListener: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
    receivedListener = null;
    toastSpy = { show: vi.fn() };
    mockPlugin = {
      checkPermissions: vi.fn(async () => ({ display: 'granted' })),
      requestPermissions: vi.fn(async () => ({ display: 'granted' })),
      areEnabled: vi.fn(async () => ({ value: true })),
      createChannel: vi.fn(async () => {}),
      getPending: vi.fn(async () => ({ notifications: [{ id: 123 }] })),
      cancel: vi.fn(async () => {}),
      schedule: vi.fn(async () => ({ notifications: [] })),
      addListener: vi.fn(
        async (_event: string, cb: (notif: { title?: string; body?: string }) => void) => {
          receivedListener = cb;
          return { remove: vi.fn(async () => {}) };
        },
      ),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: Toast, useValue: toastSpy },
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

  it('enables notifications, creates high-importance channel first, and dispatches instant test without schedule', async () => {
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
    expect(enabled).toEqual({ ok: true });
    expect(mockPlugin.createChannel).toHaveBeenCalledWith(
      expect.objectContaining({
        id: NOTIFICATION_CHANNEL_ID,
        importance: 4,
      }),
    );
    expect(mockPlugin.cancel).toHaveBeenCalledWith({ notifications: [{ id: 123 }] });
    expect(mockPlugin.schedule).toHaveBeenCalled();
    expect(svc.scheduledCount()).toBe(1);

    mockPlugin.createChannel.mockClear();
    mockPlugin.schedule.mockClear();

    const testResult = await svc.sendTestNotification();
    expect(testResult).toEqual({ ok: true });
    expect(svc.busy()).toBe(false);
    expect(mockPlugin.createChannel).toHaveBeenCalledWith(
      expect.objectContaining({
        id: NOTIFICATION_CHANNEL_ID,
        importance: 4,
        visibility: 1,
      }),
    );
    const createOrder = mockPlugin.createChannel.mock.invocationCallOrder[0];
    const scheduleOrder = mockPlugin.schedule.mock.invocationCallOrder[0];
    expect(createOrder).toBeLessThan(scheduleOrder);

    const sentNotif = mockPlugin.schedule.mock.calls[0][0].notifications[0];
    expect(sentNotif).toMatchObject({
      id: TEST_NOTIFICATION_ID,
      channelId: NOTIFICATION_CHANNEL_ID,
      foreground: true,
      isExactNotification: false,
    });
    expect(sentNotif.schedule).toBeUndefined();
  });

  it('returns clear failure reason when permission is denied without calling schedule', async () => {
    mockPlugin.checkPermissions.mockResolvedValue({ display: 'denied' });
    mockPlugin.requestPermissions.mockResolvedValue({ display: 'denied' });
    mockPlugin.areEnabled.mockResolvedValue({ value: false });

    const svc = TestBed.inject(NotificationService);
    await svc.loadPrefs();

    const res = await svc.sendTestNotification();
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('مسدود');
    expect(mockPlugin.schedule).not.toHaveBeenCalled();
    expect(svc.permissionDenied()).toBe(true);
    expect(svc.lastError()).toContain('مسدود');
    expect(svc.busy()).toBe(false);
  });

  it('schedules 10-second delayed background test with allowWhileIdle and inexact alarm', async () => {
    const svc = TestBed.inject(NotificationService);
    await svc.loadPrefs();

    const res = await svc.sendDelayedBackgroundTest();
    expect(res).toEqual({ ok: true });
    expect(svc.busy()).toBe(false);

    const sentNotif = mockPlugin.schedule.mock.calls.at(-1)?.[0].notifications[0];
    expect(sentNotif).toMatchObject({
      id: TEST_DELAYED_NOTIFICATION_ID,
      channelId: NOTIFICATION_CHANNEL_ID,
      foreground: true,
      isExactNotification: false,
    });
    expect(sentNotif.schedule?.allowWhileIdle).toBe(true);
    expect(sentNotif.schedule?.at).toEqual(new Date(2026, 2, 10, 8, 0, 10));
  });

  it('captures schedule rejection in lastError rather than swallowing silently', async () => {
    mockPlugin.schedule.mockRejectedValue(new Error('Alarm limit exceeded'));

    const svc = TestBed.inject(NotificationService);
    await svc.loadPrefs();

    const res = await svc.sendTestNotification();
    expect(res).toEqual({ ok: false, reason: 'Alarm limit exceeded' });
    expect(svc.lastError()).toBe('Alarm limit exceeded');
    expect(svc.busy()).toBe(false);
  });

  it('triggers foreground notification callback and toast on localNotificationReceived', async () => {
    const svc = TestBed.inject(NotificationService);
    await svc.loadPrefs();

    const received: Array<{ title: string; body: string }> = [];
    svc.onForegroundNotification((n) => received.push(n));

    await svc.sendTestNotification();
    expect(receivedListener).toBeTypeOf('function');

    receivedListener?.({
      title: 'اعلان آزمایشی نگهدار',
      body: 'تست دریافت شد',
    });

    expect(received).toEqual([{ title: 'اعلان آزمایشی نگهدار', body: 'تست دریافت شد' }]);
    expect(svc.lastReceived()).toEqual({
      title: 'اعلان آزمایشی نگهدار',
      body: 'تست دریافت شد',
    });
    expect(toastSpy.show).toHaveBeenCalledWith('اعلان آزمایشی نگهدار: تست دریافت شد');
  });
});
