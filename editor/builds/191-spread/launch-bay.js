// Build 191 departure hall module (gzip+base64 packed source, split across
// five small text files). world.js imports { makeLaunchBay } synchronously;
// decoding starts at module load, long before Play builds the waiting map.
const PARTS = ['hall-pack-1.txt', 'hall-pack-2.txt', 'hall-pack-3.txt', 'hall-pack-4.txt', 'hall-pack-5.txt'];
const ready = (async () => {
  const base = new URL('./', import.meta.url).href;
  const texts = await Promise.all(PARTS.map((p) => fetch(base + p).then((r) => {
    if (!r.ok) throw new Error('pack ' + p + ' ' + r.status);
    return r.text();
  })));
  const PACK = texts.map((t) => t.replace(/^#[^\n]*\n?/, '')).join('').replace(/\s+/g, '');
  const bin = Uint8Array.from(atob(PACK), (c) => c.charCodeAt(0));
  const buf = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  let src = new TextDecoder().decode(buf);
  if (!src.startsWith('import ')) throw new Error('hall pack decode mismatch');
  const self = new URL('./launch-bay.js', import.meta.url).href;
  const abs = (f) => JSON.stringify(new URL(f, self).href);
  src = src
    .replaceAll("'./assets.js'", abs('assets.js'))
    .replaceAll("'./livery.js'", abs('livery.js'))
    .replaceAll("'./world.js'", abs('world.js'))
    .replaceAll('import.meta.url', JSON.stringify(self));
  return import(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
})();
let mod = null, err = null;
ready.then((m) => { mod = m; }, (e) => { err = e; console.warn('[hall] packed module failed', e); });
export const LAUNCH_SECONDS = 25;
export const BOARD_SECONDS = 15;
export function launchTiming(elapsed, seconds = LAUNCH_SECONDS, boardSeconds = BOARD_SECONDS) {
  if (mod && mod.launchTiming) return mod.launchTiming(elapsed, seconds, boardSeconds);
  const t = Math.max(0, Math.min(elapsed, seconds + boardSeconds + 1));
  const left = Math.max(0, Math.ceil(seconds - t));
  const o = Math.max(0, Math.min(1, (t - (seconds - .9)) / 1.15));
  const door = o * o * (3 - 2 * o);
  const boardLeft = Math.max(0, Math.ceil(seconds + boardSeconds - t));
  const phase = t < seconds ? 'wait' : t < seconds + boardSeconds ? 'board' : 'timeout';
  return { left, door, open: t >= seconds, boardLeft, phase, done: t >= seconds + boardSeconds, cinematic: false };
}
export function makeLaunchBay() {
  if (!mod) throw new Error(err ? ('hall module failed: ' + (err.message || err)) : 'hall module still decoding');
  return mod.makeLaunchBay();
}
