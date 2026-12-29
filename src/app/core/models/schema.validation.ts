import { z } from 'zod';
import { toJalaali } from 'jalaali-js';
const supportedDay = (value: string) => {
  try {
    const [y, m, d] = value.slice(0, 10).split('-').map(Number);
    toJalaali(y, m, d);
    return true;
  } catch {
    return false;
  }
};
const calendarDay = z.iso.date().refine(supportedDay);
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
  purchaseDate: z.union([date, calendarDay]).refine(supportedDay).optional(),
  warrantyUntil: z.union([date, calendarDay]).refine(supportedDay).optional(),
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
  baselineDate: calendarDay.optional(),
  baselineUsage: amount,
  intervalUsage: z.number().positive().optional(),
  intervalDays: z.int().positive().optional(),
  seasonHint: text.optional(),
  warningThresholdPercent: z.number().min(0).max(100).default(85),
});
export const item = z
  .object({
    ...base,
    assetId: id,
    title: text.trim().min(1).max(4000),
    kind: z.enum(['capture', 'issue', 'action', 'purchase']),
    status: z.enum(['open', 'resolved', 'dismissed']),
    rawText: text.max(4000).optional(),
    notes: text.max(4000).optional(),
    nextAction: text.max(500).optional(),
    fallbackAction: text.max(500).optional(),
    dueDate: calendarDay.optional(),
    notify: z.boolean().optional(),
    resolvedAt: date.optional(),
  })
  .refine(
    (x) =>
      (x.status === 'open') === !x.resolvedAt &&
      (!x.notify || (x.status === 'open' && !!x.dueDate)),
  );
export const log = z.object({
  itemId: id.optional(),
  ...base,
  assetId: id,
  ruleIds: z.array(id),
  title: text.min(1),
  date: z.union([date, calendarDay]).refine(supportedDay),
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
export const legacyEnvelope = z.object({
  app: z.literal('negahdar'),
  schemaVersion: z.literal(1),
  exportedAt: date,
  data: z.object({
    assets: z.array(asset),
    rules: z.array(rule),
    logs: z.array(log),
    attachments: z.array(attachment),
    items: z.never().optional(),
  }),
});
export const envelope = legacyEnvelope.extend({
  schemaVersion: z.literal(2),
  data: legacyEnvelope.shape.data.extend({ items: z.array(item) }),
});
