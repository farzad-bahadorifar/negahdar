import { recognize } from './engine.mjs';
async function unpack(input) {
  const stream = new Blob([input]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
self.onmessage = async ({ data: { model, vad, pcm } }) => {
  try {
    const runtime = await fetch(new URL('./tinyasr.wasm', import.meta.url));
    if (!runtime.ok) throw Error();
    const text = await recognize(
      await runtime.arrayBuffer(),
      await unpack(model),
      await unpack(vad),
      pcm,
    );
    self.postMessage({ text });
  } catch {
    self.postMessage({ failed: true });
  }
};
