import Dexie, { Table } from 'dexie';
import { Asset, MaintenanceRule, ServiceLog, Attachment, AssetItem } from '../models/schema.models';
export class NegahdarDb extends Dexie {
  assets!: Table<Asset, string>;
  rules!: Table<MaintenanceRule, string>;
  logs!: Table<ServiceLog, string>;
  attachments!: Table<Attachment, string>;
  meta!: Table<{ key: string; value: string }, string>;
  items!: Table<AssetItem, string>;
  constructor(name = 'negahdar') {
    super(name);
    this.version(1).stores({
      assets: 'id, category',
      rules: 'id, assetId',
      logs: 'id, assetId, *ruleIds, date',
      attachments: 'id, logId',
      meta: 'key',
    });
    this.version(2).stores({ items: 'id, assetId', logs: 'id, assetId, *ruleIds, date, itemId' });
  }
}
export const db = new NegahdarDb();
