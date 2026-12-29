// Compressed model only. Keep out of the application shell and user backups.
export const persianModel = {
  url: 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239/models/fa.tzf.gz',
  bytes: 35815690,
  sha256: '88dce8f9af55e337f325834222808017fe5764a35e5a8ac52375b4779808e71f',
} as const;

export const bilingualModel = {
  url: persianModel.url.replace('/fa.tzf.gz', '/en-fa.tzf.gz'),
  bytes: 30111631,
  sha256: '026ec5da9f9eede7619f2c18e1fe2766a389dd6368f998572d2edc7cb9e36411',
};
export const vadModel = {
  url: persianModel.url.replace('/fa.tzf.gz', '/silero_vad.onnx.gz'),
  bytes: 1936861,
  sha256: '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13',
};
export async function verifiedBytes(
  response: Response,
  expected: { bytes: number; sha256: string },
  signal?: AbortSignal,
  progress?: (n: number) => void,
) {
  signal?.throwIfAborted();
  if (response.status !== 200 || !response.body) throw Error('فایل مدل در دسترس نیست');
  const reader = response.body.getReader();
  const data = new Uint8Array(expected.bytes);
  let offset = 0;
  const cancel = () => {
    void reader.cancel().catch(() => {});
  };
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    while (true) {
      const { value, done } = await reader.read();
      signal?.throwIfAborted();
      if (done) break;
      if (offset + value.length > data.length) {
        cancel();
        throw Error('اندازهٔ مدل نامعتبر است');
      }
      data.set(value, offset);
      offset += value.length;
      progress?.(offset);
    }
  } finally {
    signal?.removeEventListener('abort', cancel);
    reader.releaseLock();
  }
  if (offset !== data.length) throw Error('فایل مدل ناقص است');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  signal?.throwIfAborted();
  if (Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('') !== expected.sha256)
    throw Error('محتوای مدل معتبر نیست');
  return data;
}

// Only install() may contact the model host. Offline reads never trigger a download.
export const selectedModel = bilingualModel;
export class TinyAsrModel {
  private readonly key = selectedModel.url + '?bundle=' + vadModel.sha256;
  private cache() {
    return caches.open('negahdar-tinyasr-fa-v1');
  }
  async installed() {
    const keys = await (await this.cache()).keys();
    return keys.some((k) => k.url === this.key);
  }
  private static pending = Promise.resolve();
  private serialize(work: () => Promise<void>) {
    const run = TinyAsrModel.pending.then(work);
    TinyAsrModel.pending = run.catch(() => {});
    return run;
  }
  install(signal: AbortSignal, progress?: (percent: number) => void) {
    return this.serialize(() => this.download(signal, progress));
  }
  private async download(signal: AbortSignal, progress?: (percent: number) => void) {
    signal.throwIfAborted();
    const cache = await this.cache();
    let done = 0;
    const files: BlobPart[] = [];
    for (const m of [selectedModel, vadModel]) {
      signal.throwIfAborted();
      const response = await fetch(m.url, {
        signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
      });
      const data = await verifiedBytes(response, m, signal, (n) =>
        progress?.(Math.floor((100 * (done + n)) / (selectedModel.bytes + vadModel.bytes))),
      );
      signal.throwIfAborted();
      files.push(data);
      done += m.bytes;
    }
    // A single Cache.put atomically replaces both parts, including on quota failure.
    signal.throwIfAborted();
    await cache.put(this.key, new Response(new Blob(files)));
  }
  async offline(signal?: AbortSignal) {
    const cache = await this.cache();
    signal?.throwIfAborted();
    const response = await cache.match(this.key);
    if (!response) return;
    const bundle = await response.blob();
    if (bundle.size !== selectedModel.bytes + vadModel.bytes) throw Error('بستهٔ صوتی ناقص است');
    const a = new Response(bundle.slice(0, selectedModel.bytes));
    const b = new Response(bundle.slice(selectedModel.bytes));
    return {
      model: await verifiedBytes(a, selectedModel, signal),
      vad: await verifiedBytes(b, vadModel, signal),
    };
  }
  remove() {
    return this.serialize(() => this.clear());
  }
  private async clear() {
    const cache = await this.cache();
    await cache.delete(this.key);
  }
}
