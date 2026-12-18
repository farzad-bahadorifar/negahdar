import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { Asset } from '../models/schema.models';
import { AssetStoreService, stamp } from './asset-store.service';
import { ENTRY_ENV, landingEntryGuard, shouldRedirectToApp } from './entry-routing';

describe('Entry smart routing', () => {
  const sampleAsset: Asset = {
    ...stamp(),
    name: 'خودرو آزمون',
    category: 'vehicle',
    usageUnit: 'km',
    specs: [],
    parts: [],
  };

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('redirects immediately on native Capacitor or standalone PWA even with 0 assets', async () => {
    const emptyStore = { ready: Promise.resolve(), assets: signal<Asset[]>([]) };

    expect(
      await shouldRedirectToApp(
        { isNativePlatform: () => true, isStandalonePwa: () => false },
        emptyStore,
      ),
    ).toBe(true);

    expect(
      await shouldRedirectToApp(
        { isNativePlatform: () => false, isStandalonePwa: () => true },
        emptyStore,
      ),
    ).toBe(true);
  });

  it('shows landing for first-time web visitors with 0 assets and redirects returning visitors', async () => {
    const emptyStore = { ready: Promise.resolve(), assets: signal<Asset[]>([]) };
    const populatedStore = { ready: Promise.resolve(), assets: signal<Asset[]>([sampleAsset]) };
    const webEnv = { isNativePlatform: () => false, isStandalonePwa: () => false };

    expect(await shouldRedirectToApp(webEnv, emptyStore)).toBe(false);
    expect(await shouldRedirectToApp(webEnv, populatedStore)).toBe(true);
  });

  it('evaluates landingEntryGuard to /app/home UrlTree or true accordingly', async () => {
    const assetsSignal = signal<Asset[]>([]);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ENTRY_ENV,
          useValue: { isNativePlatform: () => false, isStandalonePwa: () => false },
        },
        {
          provide: AssetStoreService,
          useValue: { ready: Promise.resolve(), assets: assetsSignal },
        },
      ],
    });

    const router = TestBed.inject(Router);
    const firstResult = await TestBed.runInInjectionContext(() =>
      landingEntryGuard({} as never, {} as never),
    );
    expect(firstResult).toBe(true);

    assetsSignal.set([sampleAsset]);
    const secondResult = await TestBed.runInInjectionContext(() =>
      landingEntryGuard({} as never, {} as never),
    );
    expect(secondResult instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(secondResult as UrlTree)).toBe('/app/home');
  });
});
