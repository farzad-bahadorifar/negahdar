import sharp from 'sharp';
import assert from 'node:assert/strict';

const res = 'android/app/src/main/res';

async function check(file, size, background = false) {
  const { data, info } = await sharp(file)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(info.width, size, file);
  assert.equal(info.height, size, file);
  let teal = false;
  let amber = false;
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, a] = data.subarray(i, i + 4);
    if (a < 220) continue;
    if (r < 65 && g >= 60 && g <= 140 && b >= 55 && b <= 135 && Math.abs(g - b) < 25) teal = true;
    if (r > 195 && g >= 120 && g <= 190 && b < 70) amber = true;
    if (teal && (amber || background)) break;
  }
  assert(teal && (amber || background), file);
}

for (const name of ['icon-only', 'icon-foreground', 'icon-background', 'splash']) {
  await check(
    'assets/' + name + '.png',
    name === 'splash' ? 2732 : 1024,
    name === 'icon-background',
  );
}

for (const [density, size] of Object.entries({
  ldpi: 36,
  mdpi: 48,
  hdpi: 72,
  xhdpi: 96,
  xxhdpi: 144,
  xxxhdpi: 192,
})) {
  for (const suffix of ['', '_round', '_foreground', '_background']) {
    await check(
      res + '/mipmap-' + density + '/ic_launcher' + suffix + '.png',
      size,
      suffix === '_background',
    );
  }
}

console.log('Verified 4 source PNGs and 24 Android launcher PNGs');
