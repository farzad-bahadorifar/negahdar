import type { Asset, AssetItem } from '../models/schema.models';
import { normalize } from './global-search';
export const kinds = {
  capture: 'یادداشت',
  issue: 'مشکل',
  action: 'پیگیری',
  purchase: 'خرید آینده',
};
export const statuses = { open: 'باز', resolved: 'بسته', dismissed: 'منتفی' };
type Suggestion =
  | { route: 'item'; kind: AssetItem['kind']; dueDate?: string }
  | { route: 'rule'; title: string; days?: number; usage?: number }
  | { route: 'log' };
export function shiftDay(day: string, n: number) {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function localDay(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
export function attention(items: AssetItem[], today: string) {
  const end = shiftDay(today, 7);
  return items
    .filter((x) => x.status === 'open' && !!x.dueDate && x.dueDate <= end)
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!) || a.id.localeCompare(b.id));
}
// Pure interpretation. The caller owns the original text, reference day and any writes.
export function suggest(
  text: string,
  day: string,
  unit: Asset['usageUnit'],
): Suggestion | undefined {
  if (/[\n،,؛؟?!]/.test(text)) return;
  const s = normalize(text)
    .replace(/[.]$/, '')
    .replace(/پس فردا/g, 'پسفردا');
  if (
    !s ||
    /شاید|احتمال|اگر|اگه|ولی|نکرد|نشد|نخرید|نیست|قیمت|تومن|تومان|ریال|میلیون|پیش| و | بعدش | سپس |[.]/.test(
      s,
    )
  )
    return;
  if (
    /(?:^| )(?:باز|بسته|روشن|خاموش|سرد|گرم|خنک|کار|شارژ) نمی ?(?:شه|شود|کنه|کند|گیره|گیرد|خوره|خورد)$/.test(
      s,
    ) ||
    /(?:گیر داره|خرابه|می لرزه|میلرزه|صدا می ده|خالی می شه|می کشه)$/.test(s)
  )
    return { route: 'item', kind: 'issue' };
  if (/هنوز|نمی/.test(s)) return;
  const n = s
    .replace(/(^| )پنج هزار(?= |$)/g, (_, p) => p + '5000')
    .replace(/(^| )یک(?= |$)/g, (_, p) => p + '1')
    .replace(/(^| )دو(?= |$)/g, (_, p) => p + '2');
  if (/(کردم|خریدم) .+/.test(n)) return;
  const recurring = n.match(/^(.*?)هر (\d{1,5}) (روز|هفته|کیلومتر)(?: |$)(.*)$/);
  if (recurring && (!recurring[1] || recurring[1].endsWith(' '))) {
    const [, before, count, u, after] = recurring;
    const title = (before + after).trim();
    if (!+count || !title || /کردم|خریدم|دیگه|دیگر|فردا|هر /.test(title)) return;
    if (u === 'کیلومتر') return unit === 'km' ? { route: 'rule', title, usage: +count } : undefined;
    const days = +count * (u === 'هفته' ? 7 : 1);
    return days <= 3650 ? { route: 'rule', title, days } : undefined;
  }
  if (/(?:^| )هر |کیلومتر|هزار|هفته بعد|ماه/.test(n)) return;
  const dates = [
    ...n.matchAll(/(?:^| )(امروز|پسفردا|فردا|(\d{1,3}) (روز|هفته) (دیگه|دیگر))(?= |$)/g),
  ];
  if (dates.length > 1) return;
  if (dates.length) {
    const [, word, count, u] = dates[0];
    if (/کردم|خریدم/.test(n) || count === '0') return;
    const days = count
      ? +count * (u === 'هفته' ? 7 : 1)
      : word === 'امروز'
        ? 0
        : word === 'فردا'
          ? 1
          : 2;
    return {
      route: 'item',
      kind: /بخرم$/.test(s) ? 'purchase' : 'action',
      dueDate: shiftDay(day, days),
    };
  }
  if (/بخرم$|باید .*بخر/.test(s)) return { route: 'item', kind: 'purchase' };
  if (/باید|زنگ بزنم|آچار ?کشی/.test(s)) return { route: 'item', kind: 'action' };
  if (/^[^0-9]+ (عوض کردم|تعویض کردم|تعمیر کردم|خریدم)$/.test(s)) return { route: 'log' };
  return undefined;
}
