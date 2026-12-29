import { recognize } from '../public/asr/engine.mjs';
import { readFileSync as read } from 'node:fs';
import { gunzipSync as gz } from 'node:zlib';
import { createHash } from 'node:crypto';
import { persianModel, bilingualModel, vadModel } from '../src/app/core/services/tinyasr-model.ts';
const wasm = read(new URL('../public/asr/tinyasr.wasm', import.meta.url));
process.chdir(process.argv[2]);
function load(m) {
  const b = read(m.url.split('/').pop());
  if (createHash('sha256').update(b).digest('hex') !== m.sha256) throw Error('hash');
  return gz(b);
}
const vad = load(vadModel),
  models = [load(persianModel), load(bilingualModel)];
const norm = (s) =>
  s
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/ +/)
    .filter(Boolean);
function errors(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (const word of a) {
    const row = [prev[0] + 1];
    b.forEach((v, i) =>
      row.push(Math.min(row[i] + 1, prev[i + 1] + 1, prev[i] + Number(v !== word))),
    );
    prev = row;
  }
  return prev.at(-1);
}
// Spoken equivalents for the numeric vocabulary in this corpus. Preserve incorrect magnitudes.
const spoken = (s) =>
  norm(
    s
      .replace(/[۰-۹]/g, (c) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)))
      .replace(
        /\d+/g,
        (n) =>
          ({
            1: 'یک',
            2: 'دو',
            3: 'سه',
            24: 'بیست و چهار',
            25: 'بیست و پنج',
            26: 'بیست و شش',
            500: 'پنصد',
            1000: 'هزار',
            3000: 'سه هزار',
            5000: 'پنج هزار',
            10000: 'ده هزار',
            20000: 'بیست هزار',
            30000: 'سی هزار',
            50000: 'پنجاه هزار',
          })[n] ?? n,
      ),
  );
const totals = {};
const times = [[], []];
for (const { id, sentence, group = 'all' } of JSON.parse(
  read(process.argv[3] ?? 'refs.txt', 'utf8'),
)) {
  if (!Number.isSafeInteger(id)) throw Error('id');
  const file = read(id + '.wav'),
    pos = file.indexOf('data') + 8;
  const fmt = file.indexOf('fmt ') + 8;
  if (
    pos < 8 ||
    fmt < 8 ||
    file.readUInt16LE(fmt) !== 1 ||
    file.readUInt32LE(fmt + 4) !== 16000 ||
    file.readUInt16LE(fmt + 2) !== 1 ||
    file.readUInt16LE(fmt + 14) !== 16
  )
    throw Error('PCM16 mono 16kHz required');
  const pcm = Float32Array.from(
    { length: file.readUInt32LE(pos - 4) / 2 },
    (_, i) => file.readInt16LE(pos + i * 2) / 32768,
  );
  const scores = (totals[group] ??= [0, 0, 0, 0, 0]);
  scores[0] += norm(sentence).length;
  const out = [id, sentence];
  for (const [i, m] of models.entries()) {
    const start = performance.now();
    const text = await recognize(wasm, m, vad, pcm);
    times[i].push(Math.round(performance.now() - start));
    scores[i + 3] += errors(spoken(sentence), spoken(text));
    scores[i + 1] += errors(norm(sentence), norm(text));
    out.push(text);
  }
  console.log(out.join(' | '));
}
console.log(
  totals,
  times.map((t) => t.sort((a, b) => a - b)[Math.floor(t.length / 2)]),
);
