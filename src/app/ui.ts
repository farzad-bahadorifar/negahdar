import {
  Component,
  ElementRef,
  Injectable,
  Input,
  inject,
  signal,
  output,
  afterNextRender,
  OnChanges,
} from '@angular/core';
import {
  createElement,
  Car,
  Package,
  Settings,
  ChevronDown,
  ChevronLeft,
  Plus,
  ArrowRight,
  EllipsisVertical,
  Pencil,
  Trash2,
  Check,
  Clipboard,
  Copy,
  History,
  ScanLine,
  ShieldCheck,
  ImagePlus,
  Download,
  Upload,
  X,
  Cloud,
  HardDrive,
  Sun,
  Moon,
  Monitor,
  ReceiptText,
  Search,
  Activity,
  NotebookText,
  Layers,
  CalendarDays,
  Gauge,
  Camera,
  Wallet,
  Info,
} from 'lucide';
const icons = {
  Car,
  Package,
  Settings,
  ChevronDown,
  ChevronLeft,
  Plus,
  ArrowRight,
  EllipsisVertical,
  Pencil,
  Trash2,
  Check,
  Clipboard,
  Copy,
  History,
  ScanLine,
  ShieldCheck,
  ImagePlus,
  Download,
  Upload,
  X,
  Cloud,
  HardDrive,
  Sun,
  Moon,
  Monitor,
  ReceiptText,
  Search,
  Activity,
  NotebookText,
  Layers,
  CalendarDays,
  Gauge,
  Camera,
  Wallet,
  Info,
};
@Component({ selector: 'i[icon]', template: '' })
export class Icon implements OnChanges {
  @Input({ required: true }) icon!: keyof typeof icons;
  el = inject(ElementRef);
  ngOnChanges() {
    const svg = createElement(icons[this.icon]);
    svg.setAttribute('aria-hidden', 'true');
    this.el.nativeElement.replaceChildren(svg);
  }
}
@Injectable({ providedIn: 'root' })
export class Toast {
  text = signal('');
  private timer = 0;
  show(message: string) {
    this.text.set(message);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.text.set(''), 3000);
  }
  async copy(value: string, message: string) {
    try {
      await navigator.clipboard.writeText(value);
      this.show(message);
    } catch {
      this.show('دسترسی به کلیپ‌بورد ممکن نیست');
    }
  }
}
@Component({
  selector: 'sheet',
  imports: [Icon],
  template: `<dialog
    (cancel)="$event.preventDefault(); close.emit()"
    (click)="outside($event)"
    aria-labelledby="sheet-title"
  >
    <section>
      <div class="row heading">
        <h2 id="sheet-title">{{ title }}</h2>
        <button aria-label="بستن" (click)="close.emit()"><i icon="X"></i></button>
      </div>
      <ng-content />
      <div class="error" role="alert">{{ toast.text() }}</div>
    </section>
  </dialog>`,
})
export class Sheet {
  @Input() title = '';
  close = output<void>();
  toast = inject(Toast);
  el = inject(ElementRef);
  constructor() {
    afterNextRender(() => this.el.nativeElement.querySelector('dialog').showModal());
  }
  outside(e: MouseEvent) {
    if ((e.target as HTMLElement).tagName === 'DIALOG') this.close.emit();
  }
}
