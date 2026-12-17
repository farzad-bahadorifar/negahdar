import Dexie, { Table } from 'dexie';
import {
  Asset,
  MaintenanceRule,
  ServiceLog,
  Attachment,
  SCHEMA_VERSION,
} from '../models/schema.models';
export class NegahdarDb extends Dexie {
  assets!: Table<Asset, string>;
  rules!: Table<MaintenanceRule, string>;
  logs!: Table<ServiceLog, string>;
  attachments!: Table<Attachment, string>;
  meta!: Table<{ key: string; value: string }, string>;
  constructor() {
    super('negahdar');
    this.version(SCHEMA_VERSION).stores({
      assets: 'id, category',
      rules: 'id, assetId',
      logs: 'id, assetId, *ruleIds, date',
      attachments: 'id, logId',
      meta: 'key',
    });
  }
}
export const db = new NegahdarDb();
