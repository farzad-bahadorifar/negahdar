import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { NumberInput } from './number-input';

@Component({
  imports: [FormsModule, NumberInput],
  template: ` <number-input unitLabel="تومان" [currencyHint]="true" [(ngModel)]="amount" /> `,
})
class TestHost {
  amount?: number;
}

describe('NumberInput component', () => {
  it('formats typed digits live with Persian separators and shows million hint', async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    await fixture.whenStable();

    const host = fixture.componentInstance;
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    const unit = fixture.nativeElement.querySelector('.num-unit') as HTMLElement;
    expect(unit.textContent?.trim()).toBe('تومان');

    input.value = '18000000';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(host.amount).toBe(18000000);
    expect(input.value).toBe('۱۸٬۰۰۰٬۰۰۰');
    const hint = fixture.nativeElement.querySelector('.num-hint') as HTMLElement;
    expect(hint.textContent?.trim()).toBe('۱۸ میلیون تومان');

    input.value = '۲۶۴۰۰۰۰۰';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(host.amount).toBe(26400000);
    expect(input.value).toBe('۲۶٬۴۰۰٬۰۰۰');
    expect(hint.textContent?.trim()).toBe('۲۶٫۴ میلیون تومان');
  });

  it('syncs model updates back into formatted Persian display', async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentInstance.amount = 78350;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('۷۸٬۳۵۰');
    expect(fixture.nativeElement.querySelector('.num-hint')).toBeNull();
  });
});
