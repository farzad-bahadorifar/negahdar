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
  Bell,
  Bike,
  Calendar,
  CalendarDays,
  Camera,
  Car,
  Check,
  ChevronDown,
  ChevronLeft,
  Clipboard,
  Clock,
  Cloud,
  Copy,
  Download,
  EllipsisVertical,
  ExternalLink,
  FileText,
  Gauge,
  Globe,
  HardDrive,
  History,
  Home,
  ImagePlus,
  Info,
  Layers,
  MessageSquarePlus,
  Monitor,
  Moon,
  NotebookText,
  Package,
  Pencil,
  Plug,
  Plus,
  ReceiptText,
  RefreshCw,
  RotateCw,
  ScanLine,
  Search,
  Settings,
  Share2,
  ShieldAlert,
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
  Bike,
  Plug,
  Package,
  Settings,
  ChevronDown,
  ChevronLeft,
  Plus,
  ArrowRight,
  EllipsisVertical,
  ExternalLink,
  Pencil,
  Trash2,
  Check,
  Clipboard,
  Clock,
  Copy,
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
  Bell,
  Calendar,
  CalendarDays,
  FileText,
  Gauge,
  Globe,
  Camera,
  History,
  Home,
  ImagePlus,
  Info,
  Layers,
  MessageSquarePlus,
  NotebookText,
  RefreshCw,
  RotateCw,
  ScanLine,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wallet,
  Wrench,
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
  tone = signal<'info' | 'success' | 'error'>('info');
  show(message: string, tone: 'info' | 'success' | 'error' = 'success') {
    this.tone.set(tone);
    this.text.set(message);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.text.set(''), 3000);
  }
  async copy(value: string, message: string) {
    try {
      await navigator.clipboard.writeText(value);
      this.show(message);
    } catch {
      this.show('دسترسی به کلیپ‌بورد ممکن نیست', 'error');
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
        <div class="sheet-toast" [attr.data-tone]="toast.tone()" role="status">
          {{ toast.text() }}
        </div>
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
