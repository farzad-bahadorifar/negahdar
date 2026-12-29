import { suggest, attention } from './capture';
import { globalSearch } from './global-search';
import { stamp } from './asset-store.service';
const test = (s: string) => suggest(s, '2026-12-31', 'km');
it.each([
  'در عقب باز نمی‌شه',
  'ماشین روشن نمیشه',
  'ماشین روغن از دست می‌دهد.',
  'ماشین روغن کم می‌کنه',
  'چراغ روغن روشن مونده',
  'چراغ ABS روشن شده',
  'چراغ ای بی اس روشن مونده',
  'لنت سوت می‌زنه',
  'تسمه تایم صدا می‌دهد',
  'باتری خوابیده',
  'کولر خنک نمی‌کنه',
  'یخچال درست کار نمی‌کند',
  'در عقب هنوز گیر داره',
])('detects a malfunction: %s', (s) => expect(test(s)).toMatchObject({ kind: 'issue' }));
it('does not interpret a word ending with هر as recurrence', () =>
  expect(test('شهر فردا تماس بگیرم')).toMatchObject({ dueDate: '2027-01-01' }));
it.each([
  'هر دو هفته باد لاستیک',
  'هر ۲ هفته باد لاستیک',
  'هر ۱۴ روز باد لاستیک',
  'هر ١٤ روز باد لاستیک',
])('recognizes %s', (s) =>
  expect(test(s)).toMatchObject({ route: 'rule', days: 14, title: 'باد لاستیک' }),
);
it.each([
  'دو هفته پیش',
  'روغن رو عوض نکردم',
  'ماشین روغن کم نمی‌کنه',
  'ماشین نشتی روغن نداره',
  'ترمز سوت نمی‌زنه',
  'هر ۵,۰۰ کیلومتر فیلتر',
  'هر ۵٫۵ هزار کیلومتر روغن',
  'هر چند هزار کیلومتر روغن',
  'شاید لازم باشه روغن عوض بشه',
  'قیمت لاستیک رو پرسیدم',
  'مکانیک گفت شاید بلبرینگ باشه',
  'دو تومن شد',
  'روغن رو عوض کردم، در خرابه',
  '   ',
  '۵۰۰۰ کیلومتر دیگه',
  'هر پنج هزار کیلومتر',
  'شماره قطعه OF-12',
  'لاستیک نخریدم',
])('abstains for %s', (s) => expect(test(s)).toBeUndefined());
it('anchors calendar days to original input and recognizes compatible units', () => {
  expect(test('فردا به تعمیرکار زنگ بزنم')).toMatchObject({ dueDate: '2027-01-01' });
  expect(test('پس‌فردا آچارکشی')).toMatchObject({ dueDate: '2027-01-02' });
  expect(test('دو هفته دیگه آچارکشی')).toMatchObject({ dueDate: '2027-01-14' });
  expect(test('هر پنج هزار کیلومتر روغن موتور')).toMatchObject({ usage: 5000 });
  expect(suggest('هر ۵۰۰۰ کیلومتر روغن', '2026-12-31', 'none')).toBeUndefined();
});
it.each(['ده هزار', '۱۰ هزار', '۱۰٬۰۰۰', '10,000', '١٠٠٠٠'])(
  'understands distance %s without rewriting the part name',
  (amount) => {
    expect(test('هر ' + amount + ' کیلومتر فیلتر مرحله دو')).toMatchObject({
      route: 'rule',
      usage: 10000,
      title: 'فیلتر مرحله دو',
    });
  },
);
it('keeps intent separate from completed history', () => {
  for (const s of ['لاستیک خریدم', 'روغن رو عوض کردم']) expect(test(s)?.route).toBe('log');
  for (const s of ['باید لاستیک بخرم', 'فیلتر یخچال بخرم'])
    expect(test(s)).toMatchObject({ kind: 'purchase' });
  expect(test('در عقب گیر داره')).toMatchObject({ kind: 'issue' });
  expect(test('باید روغن رو عوض کنم')).toMatchObject({ kind: 'action' });
});
it('finds closed notes by original text and only shows open deadlines within a week', () => {
  const a = {
    ...stamp(),
    name: 'الف',
    category: 'general' as const,
    usageUnit: 'none' as const,
    parts: [],
    specs: [],
  };
  const x = {
    ...stamp(),
    assetId: a.id,
    title: 'خرید',
    rawText: 'كالا‌ی ١۲',
    status: 'open' as const,
    kind: 'purchase' as const,
    dueDate: '2026-01-08',
  };
  const closed = { ...x, status: 'dismissed' as const, resolvedAt: x.createdAt };
  expect(globalSearch('کالا ی 12', [a], [], [], [closed])[0].item).toBe(closed);
  expect(
    attention(
      [closed, x, { ...x, dueDate: undefined }, { ...x, dueDate: '2026-01-09' }],
      '2026-01-01',
    ),
  ).toEqual([x]);
});
