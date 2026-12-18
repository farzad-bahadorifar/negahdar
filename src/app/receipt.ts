import { Component, Input, inject } from '@angular/core';
import { AssetStoreService } from './core/services/asset-store.service';
import { Icon } from './ui';
@Component({
  selector: 'receipt-photo',
  imports: [Icon],
  template: `@if (source(); as url) {
    <button class="receipt" (click)="viewer.showModal()">
      <img class="thumb" [src]="url" alt="نمایش عکس" />
    </button>
    <dialog #viewer class="viewer" (cancel)="viewer.close()">
      <button aria-label="بستن" (click)="viewer.close()"><i icon="X"></i></button>
      @if (viewer.open) {
        <img [src]="url" alt="تصویر کامل" />
      }
    </dialog>
  }`,
})
export class ReceiptPhoto {
  @Input() id?: string;
  @Input() src?: string;
  s = inject(AssetStoreService);
  source() {
    if (this.src) return this.src;
    const p = this.s.photos().find((x) => x.id === this.id);
    return p ? 'data:' + p.mimeType + ';base64,' + p.dataBase64 : '';
  }
}
