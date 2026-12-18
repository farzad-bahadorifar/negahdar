import { ConfirmSheet } from './ui';
import { Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { Location } from '@angular/common';
import { Capacitor } from '@capacitor/core';
import { ThemeService } from './core/services/theme.service';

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
