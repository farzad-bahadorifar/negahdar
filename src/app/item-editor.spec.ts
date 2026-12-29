import { TestBed } from '@angular/core/testing';
import { ItemEditor } from './item-editor';
import { AssetStoreService, stamp } from './core/services/asset-store.service';
import { db } from './core/db/negahdar.db';
import { NotificationService } from './core/services/notification.service';
import { vi } from 'vitest';

describe('Quick capture sheet', () => {
  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: NotificationService, useValue: { isNative: false } }],
    });
    if (!HTMLDialogElement.prototype.showModal) HTMLDialogElement.prototype.showModal = vi.fn();
    const store = TestBed.inject(AssetStoreService);
    await store.ready;
    await store.saveAsset(
      { ...stamp(), name: 'یخچال', category: 'general', usageUnit: 'none', specs: [], parts: [] },
      true,
    );
  });
  it('keeps the sheet above a simulated keyboard and removes viewport listeners', async () => {
    const viewport = Object.assign(new EventTarget(), { height: window.innerHeight, offsetTop: 0 });
    vi.stubGlobal('visualViewport', viewport);
    try {
      const fixture = TestBed.createComponent(ItemEditor);
      fixture.detectChanges();
      await fixture.whenStable();
      const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
      viewport.height = 260;
      viewport.offsetTop = 20;
      viewport.dispatchEvent(new Event('resize'));
      expect(dialog.style.bottom).toBe(window.innerHeight - 280 + 'px');
      expect(dialog.style.getPropertyValue('--visible-height')).toBe('260px');
      viewport.offsetTop = 40;
      viewport.dispatchEvent(new Event('scroll'));
      expect(dialog.style.bottom).toBe(window.innerHeight - 300 + 'px');
      fixture.destroy();
      viewport.height = 500;
      viewport.dispatchEvent(new Event('resize'));
      expect(dialog.style.getPropertyValue('--visible-height')).toBe('260px');
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('appends approved speech without saving or overwriting typed text', async () => {
    const fixture = TestBed.createComponent(ItemEditor);
    fixture.detectChanges();
    const editor = fixture.componentInstance;
    editor.draft.title = 'تعمیرگاه';
    editor.appendSpeech('روغن رو عوض نکردم');
    expect(editor.draft.title).toBe('تعمیرگاه روغن رو عوض نکردم');
    expect(editor.suggestion).toBeUndefined();
    expect(await db.items.count()).toBe(0);
    expect(await db.logs.count()).toBe(0);
  });
  it('guards a dirty draft on Android back and preserves it when editing resumes', async () => {
    const fixture = TestBed.createComponent(ItemEditor);
    fixture.detectChanges();
    await fixture.whenStable();
    const editor = fixture.componentInstance;
    const closed = vi.fn();
    editor.close.subscribe(closed);
    editor.draft.title = 'در عقب باز نمی‌شود';
    fixture.nativeElement
      .querySelector('dialog')
      .dispatchEvent(new Event('cancel', { cancelable: true }));
    fixture.detectChanges();
    expect(editor.discard()).toBe(true);
    expect(closed).not.toHaveBeenCalled();
    const buttons = Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button'));
    buttons.find((b) => b.textContent.includes('ادامهٔ ویرایش'))!.click();
    expect(editor.draft.title).toBe('در عقب باز نمی‌شود');
    expect(editor.discard()).toBe(false);
  });
  afterEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });
  it('requires explicit acceptance of a date and persists the reviewed action', async () => {
    const fixture = TestBed.createComponent(ItemEditor);
    fixture.detectChanges();
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const textarea = root.querySelector('textarea')!;
    textarea.value = 'فردا به تعمیرکار زنگ بزنم';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const editor = fixture.componentInstance;
    expect(editor.draft.dueDate).toBeUndefined();
    expect(await db.items.count()).toBe(0);
    const button = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent.includes('پیشنهاد'),
    )!;
    button.click();
    fixture.detectChanges();
    await editor.save();
    expect(await db.items.toArray()).toMatchObject([
      { title: textarea.value, kind: 'action', dueDate: editor.j.today(1), notify: false },
    ]);
    expect(await db.logs.count()).toBe(0);
  });
  it('keeps the complete note when a suggested rule is cancelled; closes it only on confirmation', async () => {
    const fixture = TestBed.createComponent(ItemEditor);
    fixture.detectChanges();
    const editor = fixture.componentInstance;
    editor.draft.title = 'هر دو هفته باد لاستیک';
    editor.analyze();
    let result: Parameters<typeof editor.rule.emit>[0] | undefined;
    editor.rule.subscribe((x) => (result = x));
    await editor.save('open', 'rule');
    const pending = editor.s.currentItems()[0];
    expect(pending.status).toBe('open');
    const count = await db.rules.count();
    await editor.s.saveRule(result!.draft, result!.source);
    expect(await db.rules.count()).toBe(count + 1);
    expect(editor.s.currentItems()[0]).toMatchObject({ status: 'resolved', title: pending.title });
    await expect(editor.s.saveRule(result!.draft, result!.source)).rejects.toThrow();
  });
});
