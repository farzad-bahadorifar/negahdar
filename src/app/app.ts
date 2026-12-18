import { Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { Location } from '@angular/common';
import { Capacitor } from '@capacitor/core';

@Component({ selector: 'app-root', imports: [RouterOutlet], template: '<router-outlet />' })
export class App {
  router = inject(Router);
  location = inject(Location);
  constructor() {
    if (Capacitor.getPlatform() === 'android')
      void import('@capacitor/app').then(({ App }) =>
        App.addListener('backButton', ({ canGoBack }) => {
          const dialog = document.querySelector('dialog[open]');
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
