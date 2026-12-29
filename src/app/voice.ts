import { Component, signal, output, input, OnDestroy, HostListener } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Sheet } from './ui';
import { TinyAsrModel, selectedModel, vadModel } from './core/services/tinyasr-model';
import { fa, latin, toPersianDigits } from './core/services/numbers';

@Component({
  selector: 'voice-entry',
  styles: [
    ':host{display:flex;align-items:center;gap:6px;flex-wrap:wrap} textarea{font-size:16px;max-width:100%} .voice-check { overflow-wrap:anywhere; font-weight:600; } button {min-height:44px} progress{width:100%}',
  ],
  imports: [Sheet, FormsModule],
  template: `
    @if (available()) {
      <button class="soft" type="button" (click)="start()">ضبط صدا</button>
      <button class="link" type="button" (click)="open()">بستهٔ گفتار</button>
    } @else {
      <button class="soft" type="button" (click)="open()">ورود صوتی</button>
    }
    @if (stage() !== 'idle') {
      <sheet title="ورود صوتی" (close)="dismiss()">
        <div aria-live="polite">
          @switch (stage()) {
            @case ('setup') {
              <p>
                یک بار بستهٔ گفتار را از Hugging Face بگیر. بعد از آن بدون اینترنت هم می‌توانی صحبت
                کنی. صدایت روی همین دستگاه پردازش می‌شود.
              </p>
              <button class="primary full" (click)="install()">
                دریافت بسته · {{ fa(size) }} مگابایت
              </button>
            }
            @case ('download') {
              <p>دریافت بسته · {{ fa(progress()) }}٪</p>
              <progress [value]="progress()" max="100"></progress>
            }
            @case ('ready') {
              <p>تا ۱۵ ثانیه صحبت کن، مثلاً «در عقب باز نمی‌شه». بعد می‌تونی متن رو اصلاح کنی.</p>
              <button class="primary full" (click)="start()">شروع ضبط</button>
              <button class="link" (click)="remove()">حذف بستهٔ گفتار از دستگاه</button>
            }
            @case ('permission') {
              <p>در انتظار دسترسی به میکروفون…</p>
            }
            @case ('record') {
              <p>در حال ضبط · {{ fa(left()) }} ثانیه باقی مانده</p>
              <button class="primary full" (click)="stop()">پایان و تبدیل به متن</button>
            }
            @case ('process') {
              <p>ضبط تمام شد. در حال تبدیل روی دستگاه…</p>
            }
            @case ('review') {
              <label
                >متن را بررسی کن، به‌خصوص اعداد و عبارت‌های منفی
                <textarea rows="4" dir="auto" [(ngModel)]="text"></textarea>
              </label>
              @if (numberPreview(); as preview) {
                <p class="voice-check">
                  برای بررسی صفرها · <bdi>{{ preview }}</bdi>
                </p>
              }
              @if (text.trim().length > remaining()) {
                <p>برای افزودن به نوشتهٔ قبلی، متن را کوتاه‌تر کن.</p>
              }

              <button class="soft" (click)="redo()">ضبط دوباره</button>
            }
            @case ('error') {
              <p role="alert">{{ message() }}</p>
              @if (retry()) {
                <button class="soft" (click)="start()">دوباره ضبط کن</button>
              }
              @if (repair()) {
                <button class="soft" (click)="stage.set('setup')">بررسی دریافت دوباره</button>
              }
            }
            @default {
              <p>در حال بررسی بسته…</p>
            }
          }
        </div>
        @if (stage() === 'review') {
          <div sheet-footer>
            <button
              class="primary full"
              [disabled]="!text.trim() || text.trim().length > remaining()"
              (click)="accept()"
            >
              افزودن به یادداشت
            </button>
          </div>
        }
        <button class="link" (click)="dismiss()">
          {{
            previous
              ? 'بازگشت به متن قبلی'
              : stage() === 'record'
                ? 'لغو ضبط'
                : stage() === 'download'
                  ? 'لغو دریافت'
                  : stage() === 'process'
                    ? 'لغو تبدیل'
                    : 'بازگشت به تایپ'
          }}
        </button>
      </sheet>
    }
  `,
})
export class VoiceEntry implements OnDestroy {
  remaining = input(4000);
  insert = output<string>();
  fa = fa;
  size = Math.round((selectedModel.bytes + vadModel.bytes) / 1e6);
  stage = signal('idle');
  left = signal(15);
  progress = signal(0);
  message = signal('');
  retry = signal(false);
  repair = signal(false);
  text = '';
  private store = new TinyAsrModel();
  private controller = new AbortController();
  private recorder?: MediaRecorder;
  private stream?: MediaStream;
  private timer?: number;
  private timeout?: number;
  private worker?: Worker;
  private chunks: Blob[] = [];
  available = signal(false);
  async ngOnInit() {
    const { signal } = this.controller;
    try {
      if (this.supported() && (await this.store.installed()) && !signal.aborted)
        this.available.set(true);
    } catch {}
  }
  supported() {
    return !!(
      navigator.mediaDevices &&
      globalThis.MediaRecorder &&
      globalThis.DecompressionStream &&
      globalThis.Worker &&
      globalThis.WebAssembly &&
      globalThis.OfflineAudioContext &&
      globalThis.crypto?.subtle
    );
  }
  numberPreview() {
    const numbers = latin(this.text).match(/\d+(?:[.,٫٬]\d+)*/g) ?? [];
    return numbers
      .filter((n) => /^\d{4,}$/.test(n))
      .map((n) => toPersianDigits(n.replace(/\B(?=(\d{3})+(?!\d))/g, '٬')))
      .join(' · ');
  }
  dismiss() {
    if (this.previous) {
      this.restorePrevious();
      return;
    }
    if (
      this.stage() === 'review' &&
      this.text.trim() &&
      !window.confirm('متن صوتی هنوز اضافه نشده. کنار گذاشته شود؟')
    )
      return;
    this.cancel();
  }
  previous = '';
  redo() {
    if (!this.text.trim() || window.confirm('پس از تشخیص صدای جدید، متن فعلی جایگزین شود؟'))
      void this.start();
  }
  private restorePrevious() {
    const saved = this.previous;
    this.cancel();
    this.text = saved;
    this.stage.set('review');
  }
  private release() {
    window.clearInterval(this.timer);
    window.clearTimeout(this.timeout);
    this.worker?.terminate();
    this.worker = undefined;
    if (this.recorder) {
      this.recorder.onstop = null;
      this.recorder.ondataavailable = null;
      this.recorder.onerror = null;
      if (this.recorder.state !== 'inactive') this.recorder.stop();
    }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    this.recorder = undefined;
    this.chunks = [];
  }
  private fail(msg: string, retry = false, repair = false) {
    this.controller.abort();
    this.release();
    this.message.set(msg);
    this.retry.set(retry);
    if (repair) this.available.set(false);
    this.repair.set(repair);
    this.stage.set('error');
  }
  cancel() {
    this.previous = '';
    this.controller.abort();
    this.release();
    this.text = '';
    this.stage.set('idle');
  }
  ngOnDestroy() {
    this.cancel();
  }
  @HostListener('document:visibilitychange') hide() {
    if (document.hidden && ['record', 'permission', 'process'].includes(this.stage()))
      this.dismiss();
  }
  async open() {
    this.cancel();
    this.controller = new AbortController();
    const { signal } = this.controller;
    this.stage.set('check');
    if (!this.supported()) {
      this.fail('ورود صوتی روی این دستگاه در دسترس نیست. می‌توانی تایپ کنی.');
      return;
    }
    try {
      const installed = await this.store.installed();
      if (!signal.aborted) {
        this.available.set(installed);
        this.stage.set(installed ? 'ready' : 'setup');
      }
    } catch {
      if (!signal.aborted) this.fail('فضای ذخیرهٔ آفلاین در دسترس نیست.');
    }
  }
  async install() {
    this.controller = new AbortController();
    const { signal } = this.controller;
    this.stage.set('download');
    this.progress.set(0);
    try {
      await this.store.install(signal, (p) => {
        if (!signal.aborted) this.progress.set(p);
      });
      if (!signal.aborted) {
        this.available.set(true);
        this.stage.set('ready');
      }
    } catch {
      if (!signal.aborted)
        this.fail('دریافت کامل نشد. اینترنت و فضای خالی دستگاه را بررسی کن.', false, true);
    }
  }
  async remove() {
    if (!window.confirm('بستهٔ صوتی حذف شود؟ برای استفادهٔ دوباره باید آن را دانلود کنی.')) return;
    const { signal } = this.controller;
    this.stage.set('check');
    try {
      await this.store.remove();
      if (!signal.aborted) {
        this.available.set(false);
        this.stage.set('setup');
      }
    } catch {
      if (!signal.aborted) this.fail('حذف بسته انجام نشد.');
    }
  }
  async start() {
    const backup = this.stage() === 'review' ? this.text : this.previous;
    this.cancel();
    this.previous = backup;
    this.controller = new AbortController();
    const { signal } = this.controller;
    this.stage.set('permission');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1 },
        video: false,
      });
      if (signal.aborted) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.stream = stream;
      const rec = (this.recorder = new MediaRecorder(stream));
      rec.ondataavailable = (e) => {
        if (!signal.aborted) this.chunks.push(e.data);
      };
      rec.onerror = () => {
        if (!signal.aborted) this.fail('ضبط قطع شد.', true);
      };
      rec.onstop = () => {
        if (!signal.aborted) void this.convert(signal, rec.mimeType);
      };
      rec.start();
      this.left.set(15);
      this.stage.set('record');
      this.timer = window.setInterval(() => {
        this.left.update((n) => n - 1);
        if (this.left() <= 0) this.stop();
      }, 1000);
    } catch {
      if (!signal.aborted)
        this.fail('ضبط شروع نشد. اجازهٔ میکروفون و دسترسی دستگاه را بررسی کن.', true);
    }
  }
  stop() {
    if (this.stage() !== 'record') return;
    this.stage.set('process');
    window.clearInterval(this.timer);
    if (this.recorder?.state === 'recording') this.recorder.stop();
    this.stream?.getTracks().forEach((t) => t.stop());
  }
  private async convert(signal: AbortSignal, type: string) {
    const blob = new Blob(this.chunks, { type });
    this.release();
    this.stage.set('process');
    this.timeout = window.setTimeout(
      () => this.fail('تبدیل طول کشید. یک جملهٔ کوتاه‌تر بگو.', true),
      90000,
    );
    try {
      const decoder = new OfflineAudioContext(1, 1, 16000);
      const buf = await decoder.decodeAudioData(await blob.arrayBuffer());
      if (signal.aborted) return;
      const pcm = buf.getChannelData(0).slice(0, 16000 * 15);
      if (!pcm.some((n) => Math.abs(n) > 0.001)) {
        this.fail('صدایی شنیده نشد. نزدیک‌تر صحبت کن.', true);
        return;
      }
      const files = await this.store.offline(signal);
      if (signal.aborted) return;
      if (!files) {
        this.fail('بستهٔ گفتار در دسترس نیست.', false, true);
        return;
      }
      const worker = (this.worker = new Worker(new URL('asr/worker.mjs', document.baseURI), {
        type: 'module',
      }));
      worker.onerror = () => {
        if (!signal.aborted) this.fail('موتور گفتار روی این دستگاه اجرا نشد.');
      };
      worker.onmessage = ({ data }) => {
        if (signal.aborted) return;
        this.release();
        if (data.failed) {
          this.fail('پردازش انجام نشد. سازگاری دستگاه و فضای خالی را بررسی کن.');
          return;
        }
        if (!data.text) {
          this.fail('جمله‌ای تشخیص داده نشد. دوباره واضح‌تر بگو.', true);
          return;
        }
        this.previous = '';
        this.text = data.text;
        this.stage.set('review');
      };
      worker.postMessage({ ...files, pcm }, [files.model.buffer, files.vad.buffer, pcm.buffer]);
    } catch {
      if (!signal.aborted) this.fail('فایل ضبط یا بستهٔ گفتار قابل خواندن نیست.', true, true);
    }
  }
  accept() {
    const t = this.text.trim();
    if (this.stage() === 'review' && t && t.length <= this.remaining()) {
      this.insert.emit(t);
      this.cancel();
    }
  }
}
