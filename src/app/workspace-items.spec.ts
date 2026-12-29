import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Workspace } from './workspace';
import { AssetStoreService, stamp } from './core/services/asset-store.service';
import { UpdateCheckService } from './core/services/update-check.service';
import { db } from './core/db/negahdar.db';
import { vi } from 'vitest';
import { notificationRoute } from './app';
it('limits notification navigation to known local routes', () => {
  const path = '/app/assets/' + stamp().id;
  expect(notificationRoute(path + '?item=' + stamp().id)).toBe(true);
  for (const value of [
    null,
    'https://example.com',
    path + '?item=../',
    path + '/other',
    '/app/settings',
  ])
    expect(notificationRoute(value)).toBe(false);
});

it('routes from Home to the matching item, even with another asset selected', async () => {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'app/home', component: Workspace, data: { view: 'home' } },
        { path: 'app/assets/:id', component: Workspace, data: { view: 'asset' } },
      ]),
      {
        provide: UpdateCheckService,
        useValue: { init: vi.fn(), webUpdateReady: () => false, showBanner: () => false },
      },
    ],
  });
  const scrolling = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  const store = TestBed.inject(AssetStoreService);
  await store.ready;
  const a = {
    ...stamp(),
    name: 'اول',
    usageUnit: 'none' as const,
    category: 'general' as const,
    specs: [],
    parts: [],
  };
  const x = {
    ...stamp(),
    assetId: a.id,
    title: 'آچارکشی',
    kind: 'action' as const,
    status: 'open' as const,
    dueDate: '2025-01-01',
  };
  try {
    await store.saveAsset(a, true);
    await store.saveItem(x);
    await store.saveAsset({ ...a, ...stamp(), name: 'دوم' }, true);
    const harness = await RouterTestingHarness.create();
    const home = await harness.navigateByUrl('/app/home', Workspace);
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(home.upcoming().find((row) => row.itemId === x.id)?.asset.id).toBe(a.id);
    home.query.set('آچارکشی');
    harness.detectChanges();
    const link = harness.routeNativeElement!.querySelector('a.result-head')!;
    expect(link.getAttribute('href')).toContain('?item=' + x.id);
    const dossier = await harness.navigateByUrl(link.getAttribute('href')!, Workspace);
    await vi.waitFor(() => expect(dossier.modal()).toBe('item'));
    harness.detectChanges();
    expect(dossier.item?.id).toBe(x.id);
    expect(store.active().id).toBe(a.id);
    expect(harness.routeNativeElement!.querySelector('item-editor')).toBeTruthy();
    const button = Array.from(
      harness.routeNativeElement!.querySelectorAll('item-editor button'),
    ).find((b) => b.textContent?.includes('ثبت سابقه')) as HTMLButtonElement;
    button.click();
    await vi.waitFor(() => expect(dossier.modal()).toBe('log'));
    harness.detectChanges();
    await harness.fixture.whenStable();
    const save =
      harness.routeNativeElement!.querySelector<HTMLButtonElement>('quick-log .primary.full')!;
    save.click();
    await vi.waitFor(() => expect(store.logs().length).toBe(1));
    expect(store.logs()[0]).toMatchObject({ title: x.title, itemId: x.id, assetId: a.id });
    expect(store.items()[0].status).toBe('resolved');
    const second = { ...x, ...stamp(), title: 'دومین کار' };
    await store.saveItem(second);
    await harness.navigateByUrl('/app/assets/' + a.id + '?item=' + second.id, Workspace);
    await vi.waitFor(() => expect(dossier.item?.id).toBe(second.id));
  } finally {
    scrolling.mockRestore();
    await Promise.all(db.tables.map((t) => t.clear()));
  }
});
