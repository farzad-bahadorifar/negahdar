import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { VoiceEntry } from './voice';
import { TinyAsrModel } from './core/services/tinyasr-model';
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
it('groups long numbers without changing the original, decimal or leading zeros', () => {
  const voice = TestBed.createComponent(VoiceEntry).componentInstance;
  voice.text = '۱۲۳۴۵۰ کیلومتر 05000 و 12.1234';
  expect(voice.numberPreview()).toBe('۱۲۳٬۴۵۰ · ۰۵٬۰۰۰');
  expect(voice.text).toBe('۱۲۳۴۵۰ کیلومتر 05000 و 12.1234');
});
it('does not request the mic on entry or download when already installed', async () => {
  const getUserMedia = vi.fn();
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  vi.spyOn(TinyAsrModel.prototype, 'installed').mockResolvedValue(true);
  const voice = TestBed.createComponent(VoiceEntry).componentInstance;
  vi.spyOn(voice, 'supported').mockReturnValue(true);
  await voice.ngOnInit();
  expect(voice.available()).toBe(true);
  expect(getUserMedia).not.toHaveBeenCalled();
});
it('restores edited speech if a second recording is denied', async () => {
  vi.stubGlobal('navigator', {
    mediaDevices: {
      getUserMedia: async () => {
        throw Error('denied');
      },
    },
  });
  const v = TestBed.createComponent(VoiceEntry).componentInstance;
  v.stage.set('review');
  v.text = 'تسمه تایم ۱۰ هزار';
  await v.start();
  expect(v.stage()).toBe('error');
  v.dismiss();
  expect(v.stage()).toBe('review');
  expect(v.text).toBe('تسمه تایم ۱۰ هزار');
});
it('keeps acceptance in the sheet footer for a short viewport', () => {
  const fixture = TestBed.createComponent(VoiceEntry);
  if (!HTMLDialogElement.prototype.showModal) HTMLDialogElement.prototype.showModal = vi.fn();
  const v = fixture.componentInstance;
  v.stage.set('review');
  v.text = 'ترمز سوت می‌زنه';
  fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('.sheet-footer button')?.textContent).toContain(
    'افزودن به یادداشت',
  );
});
it('stops a late microphone grant after cancellation', async () => {
  const stop = vi.fn();
  vi.stubGlobal('navigator', {
    mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop }] }) },
  });
  const voice = TestBed.createComponent(VoiceEntry).componentInstance;
  const pending = voice.start();
  voice.cancel();
  await pending;
  expect(stop).toHaveBeenCalledOnce();
  expect(voice.stage()).toBe('idle');
});
it('releases the mic at 15s and discards a late worker result', async () => {
  vi.useFakeTimers();
  const stop = vi.fn(),
    terminate = vi.fn();
  vi.stubGlobal('navigator', {
    mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop }] }) },
  });
  vi.stubGlobal(
    'MediaRecorder',
    class {
      state = 'inactive';
      onstop?: () => void;
      start() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
        this.onstop?.();
      }
    },
  );
  vi.stubGlobal(
    'OfflineAudioContext',
    class {
      async decodeAudioData() {
        return { getChannelData: () => new Float32Array([0.3]) };
      }
    },
  );
  let reply: (r: unknown) => void;
  vi.stubGlobal(
    'Worker',
    class {
      onmessage!: (r: unknown) => void;
      postMessage() {
        reply = this.onmessage;
      }
      terminate = terminate;
    },
  );
  vi.spyOn(TinyAsrModel.prototype, 'offline').mockResolvedValue({
    model: new Uint8Array(2),
    vad: new Uint8Array(2),
  });
  const voice = TestBed.createComponent(VoiceEntry).componentInstance;
  await voice.start();
  expect(voice.stage()).toBe('record');
  await vi.advanceTimersByTimeAsync(15000);
  expect(stop).toHaveBeenCalled();
  expect(voice.stage()).toBe('process');
  voice.cancel();
  reply!({ data: { text: 'نباید اضافه شود' } });
  expect(terminate).toHaveBeenCalled();
  expect(voice.text).toBe('');
  expect(voice.stage()).toBe('idle');
});
it('keeps edited speech until explicit approval and prevents duplicate insertion', () => {
  const fixture = TestBed.createComponent(VoiceEntry),
    voice = fixture.componentInstance;
  const insert = vi.fn();
  voice.insert.subscribe(insert);
  voice.text = 'روغن رو عوض نکردم';
  voice.stage.set('review');
  vi.spyOn(window, 'confirm').mockReturnValue(false);
  voice.dismiss();
  expect(voice.stage()).toBe('review');
  fixture.componentRef.setInput('remaining', 1);
  voice.accept();
  expect(insert).not.toHaveBeenCalled();
  fixture.componentRef.setInput('remaining', 100);
  voice.accept();
  voice.accept();
  expect(insert).toHaveBeenCalledExactlyOnceWith('روغن رو عوض نکردم');
});
