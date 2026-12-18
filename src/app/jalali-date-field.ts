import { Component, Input, forwardRef, inject, signal } from '@angular/core';
import { ControlValueAccessor, FormsModule, NG_VALUE_ACCESSOR } from '@angular/forms';
import { JalaliService } from './core/services/jalali.service';
import { fa } from './core/services/numbers';

@Component({
  selector: 'jalali-date-field',
  imports: [FormsModule],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => JalaliDateField),
      multi: true,
    },
  ],
  template: `
    <div class="jalali-field">
      <div class="row">
        <span class="field-label">{{ label }}</span>
        @if (hasValue()) {
          <button type="button" class="link compact-btn" (click)="clear()">پاک کردن</button>
        } @else {
          <button type="button" class="soft compact-btn" (click)="setToday()">تنظیم تاریخ</button>
        }
      </div>
      @if (hasValue()) {
        <div class="date">
          <select aria-label="روز" [(ngModel)]="jd" (ngModelChange)="emitDate()">
            @for (d of days(); track d) {
              <option [ngValue]="d">{{ fa(d) }}</option>
            }
          </select>
          <select aria-label="ماه" [(ngModel)]="jm" (ngModelChange)="onMonthOrYearChange()">
            @for (m of j.months; track m) {
              <option [ngValue]="$index + 1">{{ m }}</option>
            }
          </select>
          <select aria-label="سال" [(ngModel)]="jy" (ngModelChange)="onMonthOrYearChange()">
            @for (y of years; track y) {
              <option [ngValue]="y">{{ fa(y).replace('٬', '') }}</option>
            }
          </select>
        </div>
      } @else {
        <small>تنظیم نشده</small>
      }
    </div>
  `,
})
export class JalaliDateField implements ControlValueAccessor {
  @Input() label = '';
  j = inject(JalaliService);
  fa = fa;

  hasValue = signal(false);
  jd = 1;
  jm = 1;
  jy = this.j.fromISO(this.j.today()).jy;
  years = Array.from({ length: 35 }, (_, i) => this.jy + 10 - i);

  private onChange: (val: string | undefined) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(val: string | undefined | null): void {
    if (!val) {
      this.hasValue.set(false);
      return;
    }
    try {
      const parsed = this.j.fromISO(val);
      this.jy = parsed.jy;
      this.jm = parsed.jm;
      this.jd = parsed.jd;
      if (!this.years.includes(this.jy)) {
        this.years = [...this.years, this.jy].sort((a, b) => b - a);
      }
      this.hasValue.set(true);
    } catch {
      this.hasValue.set(false);
    }
  }

  registerOnChange(fn: (val: string | undefined) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  days(): number[] {
    return Array.from({ length: this.j.days(this.jy, this.jm) }, (_, i) => i + 1);
  }

  setToday(): void {
    const today = this.j.fromISO(this.j.today());
    this.jy = today.jy;
    this.jm = today.jm;
    this.jd = today.jd;
    this.hasValue.set(true);
    this.emitDate();
  }

  clear(): void {
    this.hasValue.set(false);
    this.onChange(undefined);
    this.onTouched();
  }

  onMonthOrYearChange(): void {
    this.jd = Math.min(this.jd, this.days().length);
    this.emitDate();
  }

  emitDate(): void {
    this.onChange(this.j.toISO(this.jy, this.jm, this.jd));
    this.onTouched();
  }
}
