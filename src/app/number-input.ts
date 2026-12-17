import {
  Component,
  ElementRef,
  Input,
  ViewChild,
  computed,
  forwardRef,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import {
  formatNumberForInput,
  formatNumericInput,
  formatReadableCurrency,
  parseNumber,
} from './core/services/numbers';

@Component({
  selector: 'number-input',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => NumberInput),
      multi: true,
    },
  ],
  template: `
    <div class="num-field" [class.num-disabled]="disabled()">
      <input
        #field
        type="text"
        [attr.inputmode]="allowDecimal ? 'decimal' : 'numeric'"
        [attr.aria-label]="ariaLabel || null"
        [placeholder]="placeholder"
        [disabled]="disabled()"
        [value]="displayText()"
        (keydown)="onKeyDown($event)"
        (input)="onInput($event)"
        (blur)="onBlur()"
      />
      @if (unitLabel) {
        <span class="num-unit">{{ unitLabel }}</span>
      }
    </div>
    @if (readableHint()) {
      <small class="num-hint">{{ readableHint() }}</small>
    }
  `,
})
export class NumberInput implements ControlValueAccessor {
  @Input() unitLabel = '';
  @Input() allowDecimal = false;
  @Input() currencyHint = false;
  @Input() placeholder = '';
  @Input() ariaLabel = '';
  @ViewChild('field') fieldRef?: ElementRef<HTMLInputElement>;

  displayText = signal('');
  currentValue = signal<number | undefined>(undefined);
  disabled = signal(false);

  readableHint = computed(() =>
    this.currencyHint ? formatReadableCurrency(this.currentValue()) : '',
  );

  private onChange: (value: number | undefined) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(raw: unknown): void {
    const parsed = typeof raw === 'number' ? raw : parseNumber(raw);
    const value = parsed != null && !Number.isNaN(parsed) ? parsed : undefined;
    this.currentValue.set(value);

    const active =
      this.fieldRef && typeof document !== 'undefined'
        ? document.activeElement === this.fieldRef.nativeElement
        : false;
    if (
      active &&
      this.allowDecimal &&
      this.displayText().endsWith('٫') &&
      parseNumber(this.displayText()) === value
    ) {
      return;
    }

    const formatted = formatNumberForInput(value, this.allowDecimal);
    this.displayText.set(formatted);
    if (this.fieldRef && this.fieldRef.nativeElement.value !== formatted) {
      this.fieldRef.nativeElement.value = formatted;
    }
  }

  registerOnChange(fn: (value: number | undefined) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  onKeyDown(event: KeyboardEvent): void {
    const input = event.target as HTMLInputElement;
    if (
      event.key === 'Backspace' &&
      input.selectionStart != null &&
      input.selectionStart === input.selectionEnd &&
      input.selectionStart > 1 &&
      input.value[input.selectionStart - 1] === '٬'
    ) {
      // Skip backward over thousand separator so Backspace removes the digit before it.
      const pos = input.selectionStart - 1;
      input.setSelectionRange(pos, pos);
    }
  }

  onInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const raw = input.value;
    const caret = input.selectionStart ?? raw.length;
    const tokensBefore = this.countNumericTokens(raw.slice(0, caret));

    const { display, value } = formatNumericInput(raw, this.allowDecimal);
    this.displayText.set(display);
    this.currentValue.set(value);

    if (input.value !== display) {
      input.value = display;
    }

    const nextCaret = this.caretForTokens(display, tokensBefore);
    try {
      input.setSelectionRange(nextCaret, nextCaret);
    } catch {
      // Ignore selection errors on unsupported inputs.
    }

    this.onChange(value);
  }

  onBlur(): void {
    if (this.allowDecimal && this.displayText().endsWith('٫')) {
      const cleaned = formatNumberForInput(this.currentValue(), true);
      this.displayText.set(cleaned);
      if (this.fieldRef) this.fieldRef.nativeElement.value = cleaned;
    }
    this.onTouched();
  }

  private isNumericToken(ch: string): boolean {
    if ((ch >= '0' && ch <= '9') || (ch >= '۰' && ch <= '۹') || (ch >= '٠' && ch <= '٩')) {
      return true;
    }
    return this.allowDecimal && (ch === '.' || ch === '٫');
  }

  private countNumericTokens(slice: string): number {
    let count = 0;
    for (const ch of slice) {
      if (this.isNumericToken(ch)) count++;
    }
    return count;
  }

  private caretForTokens(formatted: string, targetTokens: number): number {
    if (targetTokens <= 0) return 0;
    let count = 0;
    for (let i = 0; i < formatted.length; i++) {
      if (this.isNumericToken(formatted[i])) {
        count++;
        if (count === targetTokens) return i + 1;
      }
    }
    return formatted.length;
  }
}
