import {
  Component,
  ElementRef,
  Injectable,
  Input,
  OnChanges,
  afterNextRender,
  inject,
  output,
  signal,
} from '@angular/core';
import {
  Activity,
  ArrowRight,
  CalendarDays,
  Camera,
  Car,
  Check,
  ChevronDown,
  ChevronLeft,
  Clipboard,
  Cloud,
  Copy,
  Download,
  EllipsisVertical,
  ExternalLink,
  Gauge,
  Globe,
  HardDrive,
  History,
  Home,
  ImagePlus,
  Info,
  Layers,
  Monitor,
  Moon,
  NotebookText,
  Package,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  RotateCw,
  ScanLine,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Wallet,
  Wrench,
  X,
  createElement,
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
  Home,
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
  Globe,
  Camera,
  Wallet,
  Wrench,
  Info,
  RefreshCw,
  RotateCw,
  Sparkles,
  ExternalLink,
  Smartphone,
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
    <div class="sheet-shell">
      <div class="row heading">
        <h2 id="sheet-title" class="text-start">{{ title }}</h2>
        <button type="button" class="close-btn" aria-label="بستن" (click)="close.emit()">
          <i icon="X"></i>
        </button>
      </div>
      <div class="sheet-body">
        <ng-content />
        <div class="error" role="alert">{{ toast.text() }}</div>
      </div>
      <div class="sheet-footer">
        <ng-content select="[sheet-footer]" />
      </div>
    </div>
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
