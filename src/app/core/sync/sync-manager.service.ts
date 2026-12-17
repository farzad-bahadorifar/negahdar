import { Injectable } from '@angular/core';
import { SyncProvider } from './sync-provider.interface';
import { BackupEnvelope } from '../models/schema.models';
export class LocalOnlySyncProvider implements SyncProvider {
  readonly id = 'local';
  readonly displayName = 'فقط روی این دستگاه';
  readonly status = 'local';
  isConfigured() {
    return true;
  }
  async connect() {}
  async disconnect() {}
  async push(_envelope: BackupEnvelope) {}
  async pull() {
    return null;
  }
}
abstract class FutureProvider implements SyncProvider {
  abstract id: string;
  abstract displayName: string;
  readonly availableInPhase2 = true;
  readonly status = 'unavailable';
  isConfigured() {
    return false;
  }
  async connect(): Promise<never> {
    throw Error('در فاز دوم فعال می‌شود');
  }
  async disconnect() {}
  push(_envelope: BackupEnvelope) {
    return this.connect();
  }
  pull() {
    return this.connect();
  }
}
export class GoogleDriveSyncProvider extends FutureProvider {
  id = 'google-drive';
  displayName = 'Google Drive';
}
export class WebDavSyncProvider extends FutureProvider {
  id = 'webdav';
  displayName = 'WebDAV';
}
export class NestJsSyncProvider extends FutureProvider {
  id = 'nestjs';
  displayName = 'NestJS';
}
@Injectable({ providedIn: 'root' })
export class SyncManagerService {
  readonly providers: readonly SyncProvider[] = [
    new LocalOnlySyncProvider(),
    new GoogleDriveSyncProvider(),
    new WebDavSyncProvider(),
    new NestJsSyncProvider(),
  ];
  active: SyncProvider = this.providers[0];
}
