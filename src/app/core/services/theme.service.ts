import { Capacitor } from '@capacitor/core';
import { Injectable, effect, signal } from '@angular/core';

export type Theme = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'negahdar.theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<Theme>(this.readInitial());

  constructor() {
    const media =
      typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
    const apply = () => {
      const mode = this.theme();
      const dark = mode === 'system' ? Boolean(media?.matches) : mode === 'dark';
      if (typeof document !== 'undefined') {
        document.documentElement.dataset['theme'] = dark ? 'dark' : 'light';
      }
      if (Capacitor.isNativePlatform()) {
        void this.syncNativeStatusBar(dark);
      }
    };

    effect((cleanup) => {
      apply();
      media?.addEventListener('change', apply);
      cleanup(() => media?.removeEventListener('change', apply));
    });
  }

  set(value: Theme) {
    this.theme.set(value);
    try {
      localStorage.setItem(STORAGE_KEY, value);
    } catch {
      // Ignore storage restriction errors.
    }
  }

  private readInitial(): Theme {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system';
    } catch {
      return 'system';
    }
  }

  private async syncNativeStatusBar(dark: boolean) {
    try {
      const { StatusBar, Style } = await import('@capacitor/status-bar');
      await StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
      await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light });
      await StatusBar.setBackgroundColor({ color: dark ? '#0d191e' : '#f4f7f8' }).catch(() => {});
    } catch {
      // Ignore when StatusBar plugin is unavailable.
    }
  }
}
