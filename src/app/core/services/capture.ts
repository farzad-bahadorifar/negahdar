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
const distanceWords = new Map(
  Object.entries({
    یک: 1,
    دو: 2,
    سه: 3,
    چهار: 4,
    پنج: 5,
    شش: 6,
    هفت: 7,
    هشت: 8,
    نه: 9,
    ده: 10,
    دوازده: 12,
    پانزده: 15,
    بیست: 20,
    سی: 30,
    چهل: 40,
    پنجاه: 50,
    شصت: 60,
    هفتاد: 70,
    هشتاد: 80,
    نود: 90,
  }),
);
export function suggest(
  text: string,
  day: string,
  unit: Asset['usageUnit'],
): Suggestion | undefined {
  // Only fold complete thousands groups inside a recurring distance.
  const input = normalize(text).replace(
    /(^| )هر (\d{1,2})[,٬](\d{3}) کیلومتر(?= |[.]?$)/g,
    '$1هر $2$3 کیلومتر',
  );
  if (/[\n]/.test(text) || /[،,؛؟?!]/.test(input)) return;
  const s = input.replace(/[.]$/, '').replace(/پس فردا/g, 'پسفردا');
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
  if (/نمی|ندار|نیفتاد/.test(s)) return;
  if (
    /(?:^| )(?:چراغ (?:چک|روغن|abs|ای بی اس) روشن (?:شده|مونده|مانده)|(?:لنت|ترمز|تسمه|تسمه تایم) (?:سوت می ?زن(?:ه|د)|صدا می ?دهد?)|باتری (?:خوابیده|خالی شده))$/.test(
      s,
    )
  )
    return { route: 'item', kind: 'issue' };
  if (/هنوز/.test(s)) return;
  if (
    /(?:^| )(?:روغن (?:از دست می ?دهد?|کم می ?کن(?:ه|د))|نشتی روغن دار(?:ه|د)|چراغ روغن روشن مونده)$/.test(
      s,
    )
  )
    return { route: 'item', kind: 'issue' };
  const n = s
    .replace(/(^| )هر (\d{1,2}|[آ-ی]+) هزار(?= کیلومتر(?: |$))/g, (match, prefix, word) => {
      const count = Number(word) || distanceWords.get(word);
      return count ? prefix + 'هر ' + count * 1000 : match;
    })
    .replace(/(^| )یک(?= (?:روز|هفته)(?: |$))/g, (_, p) => p + '1')
    .replace(/(^| )دو(?= (?:روز|هفته)(?: |$))/g, (_, p) => p + '2');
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
