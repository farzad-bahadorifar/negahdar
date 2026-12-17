import { Injectable } from '@angular/core';
@Injectable({ providedIn: 'root' })
export class JalaliService {
  private formatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'long' });
  format(date = new Date()) {
    return this.formatter.format(date);
  }
}
