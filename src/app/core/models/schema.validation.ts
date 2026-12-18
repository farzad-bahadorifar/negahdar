import { z } from 'zod';
const id = z.uuid(),
  text = z.string(),
  amount = z.number().nonnegative().optional(),
  date = z.iso.datetime({ offset: true });
const base = { id, createdAt: date, updatedAt: date };
export const asset = z.object({
  ...base,
  name: text.min(1),
  category: z.enum(['vehicle', 'motorcycle', 'bicycle', 'appliance', 'general']),
  usageUnit: z.enum(['none', 'km', 'hours']),
  currentUsage: amount,
  warrantyPhotoBase64: text.optional(),
  photoBase64: text.optional(),
  purchaseDate: z.union([date, z.iso.date()]).optional(),
  warrantyUntil: z.union([date, z.iso.date()]).optional(),
  warrantyProvider: text.optional(),
  specs: z.array(z.object({ key: text, value: text })),
  parts: z.array(
    z.object({
      id: text,
      name: text,
      brand: text.optional(),
      partCode: text.optional(),
      note: text.optional(),
    }),
  ),
  notes: text.optional(),
});
export const rule = z.object({
  ...base,
  assetId: id,
  title: text.min(1),
  baselineDate: z.iso.date().optional(),
  baselineUsage: amount,
  intervalUsage: z.number().positive().optional(),
  intervalDays: z.int().positive().optional(),
  seasonHint: text.optional(),
  warningThresholdPercent: z.number().min(0).max(100).default(85),
});
export const log = z.object({
  ...base,
  assetId: id,
  ruleIds: z.array(id),
  title: text.min(1),
  date: z.union([date, z.iso.date()]),
  usageAtService: amount,
  totalCost: amount,
  partsCost: amount,
  laborCost: amount,
  brand: text.optional(),
  partCode: text.optional(),
  providerName: text.optional(),
  providerPhone: text.optional(),
  notes: text.optional(),
  attachmentIds: z.array(id),
});
export const attachment = z.object({
  id,
  logId: id,
  mimeType: z.enum(['image/webp', 'image/jpeg']),
  dataBase64: z.base64().min(1),
  sizeBytes: z.int().positive(),
  createdAt: date,
});
export const envelope = z.object({
  app: z.literal('negahdar'),
  schemaVersion: z.int(),
  exportedAt: date,
  data: z.object({
    assets: z.array(asset),
    rules: z.array(rule),
    logs: z.array(log),
    attachments: z.array(attachment),
  }),
});
