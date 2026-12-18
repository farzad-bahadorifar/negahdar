import { Capacitor } from '@capacitor/core';
import { EnvironmentInjector, InjectionToken, inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import type { AssetStoreService } from './asset-store.service';

export interface EntryEnv {
  isNativePlatform: () => boolean;
  isStandalonePwa: () => boolean;
}

export const ENTRY_ENV = new InjectionToken<EntryEnv>('ENTRY_ENV', {
  providedIn: 'root',
  factory: () => ({
    isNativePlatform: () => Capacitor.isNativePlatform(),
    isStandalonePwa: () =>
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(display-mode: standalone)').matches) ||
      (typeof navigator !== 'undefined' &&
        (navigator as { standalone?: boolean }).standalone === true),
  }),
});

export async function shouldRedirectToApp(
  env: EntryEnv,
  store: Pick<AssetStoreService, 'ready' | 'assets'>,
): Promise<boolean> {
  if (env.isNativePlatform() || env.isStandalonePwa()) return true;
  try {
    await store.ready;
    return store.assets().length >= 1;
  } catch {
    return false;
  }
}

export const landingEntryGuard: CanActivateFn = async () => {
  const env = inject(ENTRY_ENV);
  const router = inject(Router);
  const injector = inject(EnvironmentInjector);

  if (env.isNativePlatform() || env.isStandalonePwa()) {
    return router.createUrlTree(['/app/home']);
  }

  const { AssetStoreService } = await import('./asset-store.service');
  const store = injector.get(AssetStoreService);
  return (await shouldRedirectToApp(env, store)) ? router.createUrlTree(['/app/home']) : true;
};
