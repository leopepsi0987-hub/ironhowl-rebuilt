import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'https://leopepsi0987-hub.github.io/ironhowl-rebuilt/editor/build-110.html';
const OUT = 'shots';
fs.mkdirSync(OUT, { recursive: true });
const logs = [];

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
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
window.__R = { n: 0, state: 'none', hasLobbyActions: false };
const __prevRender = THREE.WebGLRenderer.prototype.render;
window.__PATCHED_BEFORE = String(__prevRender).indexOf('lobbyScene') !== -1;
THREE.WebGLRenderer.prototype.render = function (s, c) { window.__R.n++; try { window.__R.state = (lobbyActions && lobbyActions.getSettings ? lobbyActions.getSettings().state : 'no-actions'); window.__R.hasLobbyActions = !!lobbyActions; window.__R.lastSceneType = s && s.type; } catch (e) { window.__R.state = 'err ' + e.message; } return __prevRender.apply(this, arguments); };
window.__DBG = {
  info() {
    return { scene: !!lobbyScene, lc: !!lobbyChar, tracked: tracked.size, ready: window.__IH_SKINS_READY, tex: Array.from(texState.keys()).map((k) => k.split('/').pop() + ':' + texState.get(k).state), R: window.__R, patchedBefore: window.__PATCHED_BEFORE, hasRender: typeof THREE.WebGLRenderer.prototype.render };
  }
};
`;
  await route.fulfill({ response: resp, body });
});

try {
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => { const m = document.getElementById('menu'); return m && getComputedStyle(m).display !== 'none'; }, null, { timeout: 240000 });
  await page.waitForTimeout(9000);
  logs.push('DBG ' + JSON.stringify(await page.evaluate(() => window.__DBG && window.__DBG.info())));
} catch (e) {
  logs.push('FAILED: ' + String((e && e.message) || e));
}
fs.writeFileSync(OUT + '/debug.log', logs.join('\n'));
console.log(logs.join('\n'));
await browser.close();
process.exit(0);
