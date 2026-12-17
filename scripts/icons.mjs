import sharp from 'sharp';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
const svg = await readFile('assets/icon.svg', 'utf8');
const mark = svg.replace(/<rect[^>]+\/>/, '');
const blank = svg.replace(/<path[^]*<\/svg>/, '</svg>');
async function render(file, size, source = svg, scale = 1) {
  const inset = 512 * (1 - scale);
  const artwork = source
    .replace(
      '<path',
      '<g transform="translate(' + inset + ' ' + inset + ') scale(' + scale + ')"><path',
    )
    .replace('</svg>', source.includes('<path') ? '</g></svg>' : '</svg>');
  await sharp(Buffer.from(artwork)).resize(size, size).png().toFile(file);
}
await render('assets/icon-only.png', 1024);
await render('assets/icon-background.png', 1024, blank);
await render('assets/icon-foreground.png', 1024, mark, 0.76);
await render('assets/splash.png', 2732, svg, 0.23);
await mkdir('public/icons', { recursive: true });
const icons = [];
for (const size of [72, 96, 128, 144, 152, 192, 384, 512]) {
  const file = 'icons/icon-' + size + '.png';
  await render('public/' + file, size);
  icons.push({ src: './' + file, sizes: size + 'x' + size, type: 'image/png', purpose: 'any' });
}
await writeFile(
  'public/manifest.webmanifest',
  JSON.stringify(
    {
      name: 'نگهدار',
      short_name: 'نگهدار',
      dir: 'rtl',
      lang: 'fa',
      theme_color: '#0F766E',
      background_color: '#0F766E',
      display: 'standalone',
      scope: './',
      start_url: './',
      icons,
    },
    null,
    2,
  ),
);
