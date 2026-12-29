import type { z } from 'zod';
import type { item, asset, rule, log, attachment, envelope } from './schema.validation';
export const SCHEMA_VERSION = 2;
export type AssetItem = z.infer<typeof item>;
// Optional receipt and baseline fields are inferred from the v1 validators.
export interface Asset extends z.infer<typeof asset> {}
export interface MaintenanceRule extends z.infer<typeof rule> {}
export interface ServiceLog extends z.infer<typeof log> {}
export interface Attachment extends z.infer<typeof attachment> {}
export interface BackupEnvelope extends z.infer<typeof envelope> {}
