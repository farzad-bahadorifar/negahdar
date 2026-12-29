// TinyASR c2e03f2, single-threaded SIMD. One instance per short dictation.
export async function recognize(wasm, model, vad, pcm) {
  if (!pcm.length || pcm.length > 16000 * 30) throw Error('duration');
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', wasm));
  if (
    Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('') !==
    'feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7'
  )
    throw Error('runtime');
  const { instance } = await WebAssembly.instantiate(wasm, {
    env: { now: () => performance.now() / 1000 },
  });
  const x = instance.exports;
  const put = (b) => {
    const p = x.tinyasr_alloc(b.length);
    if (!p) throw Error('allocation');
    new Uint8Array(x.memory.buffer, p, b.length).set(b);
    return p;
  };
  const read = (p) => {
    const bytes = new Uint8Array(x.memory.buffer);
    const end = bytes.indexOf(0, p);
    if (end < 0) throw Error('text');
    return new TextDecoder().decode(bytes.subarray(p, end));
  };
  const err = put(new Uint8Array(512)),
    a = put(model),
    b = put(vad);
  const m = x.tinyasr_load(a, model.length, b, vad.length, err, 512);
  if (!m) throw Error(read(err));
  x.tinyasr_dealloc(a, model.length);
  x.tinyasr_dealloc(b, vad.length);
  const lang = put(new Uint8Array([102, 97, 0]));
  const f = x.tinyasr_file_new(m, lang, 1, err, 512);
  if (!f) throw Error(read(err));
  let result = [];
  function drain() {
    for (let p; (p = x.tinyasr_file_next(f));) {
      const words = JSON.parse(read(p));
      result.push(
        words
          .map((w) => w.text.trim())
          .join(' ')
          .replace(/ +([.،؛!؟,])/g, '$1'),
      );
    }
  }
  try {
    for (let i = 0; i < pcm.length; i += 80000) {
      const chunk = pcm.subarray(i, i + 80000);
      const p = put(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength));
      x.tinyasr_file_push(f, p, chunk.length);
      x.tinyasr_dealloc(p, chunk.byteLength);
      drain();
    }
    x.tinyasr_file_finish(f);
    drain();
    return result.join(' ').trim();
  } finally {
    x.tinyasr_file_free(f);
    x.tinyasr_free(m);
  }
}
