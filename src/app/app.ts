import { ConfirmSheet } from './ui';
import { Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { Location } from '@angular/common';
import { Capacitor } from '@capacitor/core';
import { ThemeService } from './core/services/theme.service';

const uuid = '[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}';
const assetRoute = new RegExp('^/app/assets/' + uuid + '(?:[?]item=' + uuid + ')?$', 'i');
export function notificationRoute(route: unknown): route is string {
  return typeof route === 'string' && (route === '/app/home' || assetRoute.test(route));
}

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ConfirmSheet],
  template: '<div class="status-shield" aria-hidden="true"></div><router-outlet /><confirm-sheet/>',
})
export class App {
  router = inject(Router);
  location = inject(Location);
  theme = inject(ThemeService);

  constructor() {
    if (Capacitor.getPlatform() === 'android') {
      void import('@capacitor/local-notifications').then(({ LocalNotifications }) =>
        LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
          const route: unknown = notification.extra?.route;
          if (!notificationRoute(route)) return;
          if (
            document.querySelector('dialog[open]') &&
            !window.confirm('فرم باز است. تغییرات ذخیره‌نشده کنار گذاشته شود و اعلان باز شود؟')
          )
            return;
          void this.router.navigateByUrl(route);
        }),
      );
      void import('@capacitor/app').then(({ App }) =>
        App.addListener('backButton', ({ canGoBack }) => {
          const dialog = Array.from(document.querySelectorAll('dialog[open]')).at(-1);
          if (dialog) {
            dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
            return;
          }
          if (this.router.url === '/app/home' || this.router.url === '/') {
            void App.exitApp();
          } else if (canGoBack && history.state?.navigationId > 1) {
            this.location.back();
          } else {
            void this.router.navigateByUrl('/app/home', { replaceUrl: true });
          }
        }),
      );
    }
  }
}
