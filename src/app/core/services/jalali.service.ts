import { Injectable } from '@angular/core';
import { toGregorian, toJalaali, isValidJalaaliDate, jalaaliMonthLength } from 'jalaali-js';
const pad = (n: number) => String(n).padStart(2, '0');
@Injectable({ providedIn: 'root' })
export class JalaliService {
  months = 'فروردین اردیبهشت خرداد تیر مرداد شهریور مهر آبان آذر دی بهمن اسفند'.split(' ');
  days = jalaaliMonthLength;
  today(offset = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
  }
  fromISO(iso: string) {
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
    return toJalaali(y, m, d);
  }
  toISO(y: number, m: number, d: number) {
    if (!isValidJalaaliDate(y, m, d)) throw Error('تاریخ نامعتبر');
    const { gy, gm, gd } = toGregorian(y, m, d);
    return [gy, pad(gm), pad(gd)].join('-');
  }
  format(iso = this.today()) {
    const { jy, jm, jd } = this.fromISO(iso);
    return [jd, this.months[jm - 1], jy].join(' ').replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d]);
  }
}
