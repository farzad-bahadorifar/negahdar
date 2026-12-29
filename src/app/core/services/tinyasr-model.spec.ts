import { vi } from 'vitest';
import { TinyAsrModel, verifiedBytes } from './tinyasr-model';

const sample = {
  bytes: 3,
  sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
};
afterEach(() => vi.unstubAllGlobals());
it('accepts a complete model only when its hash matches', async () => {
  expect(Array.from(await verifiedBytes(new Response('abc'), sample))).toEqual([97, 98, 99]);
  for (const body of ['ab', 'abcd', 'abd']) {
    await expect(verifiedBytes(new Response(body), sample)).rejects.toThrow();
  }
});
it('rejects a truncated cached bundle locally', async () => {
  vi.stubGlobal('caches', { open: async () => ({ match: async () => new Response('bad') }) });
  const download = vi.fn();
  vi.stubGlobal('fetch', download);
  await expect(new TinyAsrModel().offline()).rejects.toThrow('ناقص');
  expect(download).not.toHaveBeenCalled();
});
it('keeps offline reads local and never replaces an existing model on failure', async () => {
  const cache = { match: vi.fn(), put: vi.fn(), delete: vi.fn() };
  vi.stubGlobal('caches', { open: async () => cache });
  const request = vi.fn(async () => new Response('error', { status: 503 }));
  vi.stubGlobal('fetch', request);
  const model = new TinyAsrModel();
  expect(await model.offline()).toBeUndefined();
  const controller = new AbortController();
  controller.abort();
  await expect(model.install(controller.signal)).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
  await expect(model.install(new AbortController().signal)).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(1);
  expect(cache.put).not.toHaveBeenCalled();
  await model.remove();
  expect(cache.delete).toHaveBeenCalledOnce();
});
