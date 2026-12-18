import { Component, Input, forwardRef, inject, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { JalaliService } from './core/services/jalali.service';
import { fa, toPersianDigits } from './core/services/numbers';
import { Sheet, Icon } from './ui';
@Component({
  selector: 'jalali-date-field',
  imports: [Sheet, Icon],
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => JalaliDateField), multi: true },
  ],
  template: ` <div class="row calendar-row">
      <button class="outline" (click)="open()">
        <i icon="CalendarDays"></i>{{ label }} {{ value() ? j.format(value()!) : 'انتخاب تاریخ' }}
      </button>
      @if (quick) {
        <button class="soft" (click)="commit(j.today())">امروز</button
        ><button class="soft" (click)="commit(j.today(-1))">دیروز</button>
      }
    </div>
    @if (show()) {
      <sheet [title]="label" (close)="show.set(false)">
        <div class="year-step">
          <button aria-label="سال قبل" [disabled]="jy <= 1" (click)="year(jy - 1)">‹</button
          ><b>{{ digits('' + jy) }}</b
          ><button aria-label="سال بعد" [disabled]="jy >= 3177" (click)="year(jy + 1)">›</button>
        </div>
        <div class="calendar years">
          @for (y of years; track y) {
            <button [class.picked]="jy === y" (click)="year(y)">{{ digits('' + y) }}</button>
          }
        </div>
        <div class="calendar months">
          @for (m of j.months; track m) {
            <button [class.picked]="jm === $index + 1" (click)="month($index + 1)">{{ m }}</button>
          }
        </div>
        <div class="calendar days">
          @for (d of days(); track d) {
            <button [class.picked]="jd === d" (click)="jd = d">{{ fa(d) }}</button>
          }
        </div>
        <div sheet-footer class="line">
          @if (!quick) {
            <button class="danger" (click)="commit(undefined)">پاک کردن تاریخ</button>
          }
          <button class="primary" (click)="accept()">تأیید تاریخ</button>
        </div>
      </sheet>
    }`,
})
export class JalaliDateField implements ControlValueAccessor {
  @Input() label = 'تاریخ';
  @Input() quick = false;
  j = inject(JalaliService);
  digits = toPersianDigits;
  fa = fa;
  value = signal<string | undefined>(undefined);
  show = signal(false);
  jy = this.j.fromISO(this.j.today()).jy;
  jm = 1;
  jd = 1;
  years = Array.from({ length: 5 }, (_, i) => this.jy + i - 2);
  private change: (s?: string) => void = () => {};
  private touch = () => {};
  registerOnChange(fn: (s?: string) => void) {
    this.change = fn;
  }
  registerOnTouched(fn: () => void) {
    this.touch = fn;
  }
  writeValue(s?: string) {
    this.value.set(s);
  }
  open() {
    const d = this.j.fromISO(this.value() || this.j.today());
    this.jy = d.jy;
    this.jm = d.jm;
    this.jd = d.jd;
    this.show.set(true);
  }
  days() {
    return Array.from({ length: this.j.days(this.jy, this.jm) }, (_, i) => i + 1);
  }
  year(y: number) {
    this.jy = y;
    this.month(this.jm);
  }
  month(m: number) {
    this.jm = m;
    this.jd = Math.min(this.jd, this.days().length);
  }
  accept() {
    this.commit(this.j.toISO(this.jy, this.jm, this.jd));
  }
  commit(s?: string) {
    this.value.set(s);
    this.change(s);
    this.touch();
    this.show.set(false);
  }
}
