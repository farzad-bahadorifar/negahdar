import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';

const SOURCE_ICON = 'assets/icon-source.png';

async function extractForeground(sourcePath) {
  const { data, info } = await sharp(sourcePath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const total = w * h;
  const bg = new Uint8Array(total);
  const out = Buffer.from(data);

  const isBgTeal = (idx) => {
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    return r < 92 && g > r + 15 && b > r + 10;
  };

  const queue = [];
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const idx = y * w + x;
    if (bg[idx] || !isBgTeal(idx)) return;
    bg[idx] = 1;
    queue.push(idx);
  };

  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }
  // Also flood-fill the circular hole inside the top-right amber ring of the tag.
  push(Math.round(w * 0.696), Math.round(h * 0.303));

  let head = 0;
  while (head < queue.length) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    push(x - 1, y);
    push(x + 1, y);
    push(x, y - 1);
    push(x, y + 1);
  }

  for (let idx = 0; idx < total; idx++) {
    if (bg[idx]) {
      out[idx * 4 + 3] = 0;
    }
  }

  // Soften 1px outer fringe bordering transparent background to eliminate dark teal halo.
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (bg[idx]) continue;
      if (bg[idx - 1] || bg[idx + 1] || bg[idx - w] || bg[idx + w]) {
        const o = idx * 4;
        const r = out[o];
        const g = out[o + 1];
        if (r < 150 && g < 165) {
          const factor = Math.max(0.2, Math.min(1, (r - 30) / 115));
          out[o + 3] = Math.round(out[o + 3] * factor);
        }
      }
    }
  }

  return sharp(out, { raw: { width: w, height: h, channels: 4 } })
    .png()
    .toBuffer();
}

const bgSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#157A72"/>
      <stop offset="100%" stop-color="#0C534E"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#g)"/>
</svg>`;

const foregroundBuf = await extractForeground(SOURCE_ICON);
await sharp(SOURCE_ICON).resize(1024, 1024).png().toFile('assets/icon-only.png');
await sharp(Buffer.from(bgSvg)).resize(1024, 1024).png().toFile('assets/icon-background.png');
await sharp(foregroundBuf).resize(1024, 1024).png().toFile('assets/icon-foreground.png');

const splashMark = await sharp(foregroundBuf).resize(960, 960).png().toBuffer();
await sharp(Buffer.from(bgSvg))
  .resize(2732, 2732)
  .composite([{ input: splashMark, gravity: 'center' }])
  .png()
  .toFile('assets/splash.png');

await mkdir('public/icons', { recursive: true });
const icons = [];
for (const size of [72, 96, 128, 144, 152, 192, 384, 512]) {
  const file = 'icons/icon-' + size + '.png';
  await sharp(SOURCE_ICON)
    .resize(size, size)
    .png()
    .toFile('public/' + file);
  icons.push({ src: './' + file, sizes: size + 'x' + size, type: 'image/png', purpose: 'any' });
}

await writeFile(
  'public/manifest.webmanifest',
  JSON.stringify(
    {
      name: 'negahdar',
      short_name: 'negahdar',
      dir: 'rtl',
      lang: 'fa',
      theme_color: '#0F766E',
      background_color: '#0F766E',
      display: 'standalone',
      scope: './',
      start_url: './app/home',
      icons,
    },
    null,
    2,
  ) + '\n',
);
