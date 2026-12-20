import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'https://leopepsi0987-hub.github.io/ironhowl-rebuilt/editor/build-110.html';
const OUT = 'shots';
fs.mkdirSync(OUT, { recursive: true });
const logs = [];

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
page.on('console', (m) => { const t = m.text(); if (t.indexOf('skins') !== -1 || m.type() === 'error' || t.indexOf('dl') === -1) logs.push(m.type() + ': ' + t.slice(0, 220)); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));

await ctx.addInitScript(() => {
  try {
    localStorage.setItem('ih_wallet', JSON.stringify({ coins: 99999, owned: { skin: [], op: [], dance: [], pet: [], car: [], outfit: ['s01'] } }));
    localStorage.setItem('ih_sel', JSON.stringify({ outfit: 's01' }));
  } catch (e) {}
});

await page.route('**/skins-wire.js', async (route) => {
  const resp = await route.fetch();
  let body = await resp.text();
  body += `
window.__DBG = {
  info() {
    const meshes = [];
    if (lobbyChar) lobbyChar.traverse((n) => { if (n.isMesh && n.material) { const ms = Array.isArray(n.material) ? n.material : [n.material]; meshes.push(ms.map((m) => m.name + '|' + ((m.map && m.map.image && (m.map.image.currentSrc || m.map.image.src)) || 'noimg')).join(',')); } });
    const G = lobbyActions && lobbyActions.getSettings ? lobbyActions.getSettings() : null;
    return { scene: !!lobbyScene, lc: !!lobbyChar, tracked: tracked.size, ready: window.__IH_SKINS_READY, tex: Array.from(texState.keys()).map((k) => k.split('/').pop() + ':' + texState.get(k).state), state: G && G.state, sel: G && G.sel && { outfit: G.sel.outfit, op: G.sel.op }, meshes: meshes.slice(0, 8) };
  },
  poke() { if (!lobbyChar) return 'no-char'; try { applyWanted(lobbyChar); return 'ok'; } catch (e) { return 'err ' + e.message; } },
  resync() { if (!lobbyChar) return 'no-char'; try { lobbyChar.__outfitId = null; syncOutfit(lobbyChar, 's01'); return 'ok'; } catch (e) { return 'err ' + e.message; } },
  names() { const out = []; let scene = lobbyScene; if (!scene) return out; scene.traverse((n) => { if (n.isMesh && n.material) { const ms = Array.isArray(n.material) ? n.material : [n.material]; out.push(ms.map((m) => m.name).join(',')); } }); return out.slice(0, 30); }
};
`;
  await route.fulfill({ response: resp, body });
});

try {
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => { const m = document.getElementById('menu'); return m && getComputedStyle(m).display !== 'none'; }, null, { timeout: 240000 });
  await page.waitForTimeout(8000);
  logs.push('DBG1 ' + JSON.stringify(await page.evaluate(() => window.__DBG && window.__DBG.info())));
  logs.push('NAMES ' + JSON.stringify(await page.evaluate(() => window.__DBG && window.__DBG.names())));
  logs.push('POKE ' + JSON.stringify(await page.evaluate(() => window.__DBG && window.__DBG.poke())));
  await page.waitForTimeout(5000);
  logs.push('DBG2 ' + JSON.stringify(await page.evaluate(() => window.__DBG && window.__DBG.info())));
  await page.screenshot({ path: OUT + '/debug_lobby.png' });
} catch (e) {
  logs.push('FAILED: ' + String((e && e.message) || e));
}
fs.writeFileSync(OUT + '/debug.log', logs.join('\n'));
console.log(logs.join('\n'));
await browser.close();
process.exit(0);
