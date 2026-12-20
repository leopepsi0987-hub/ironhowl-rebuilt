import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'https://leopepsi0987-hub.github.io/ironhowl-rebuilt/editor/build-110.html';
const OUT = 'shots';
fs.mkdirSync(OUT, { recursive: true });
const logs = [];

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
page.on('console', (m) => { const t = m.text(); if (t.indexOf('[dl]') === -1 && (m.type() === 'error' || t.indexOf('skins') !== -1)) logs.push(m.type() + ': ' + t.slice(0, 240)); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));

await ctx.addInitScript(() => {
  try {
    localStorage.setItem('ih_wallet', JSON.stringify({ coins: 99999, owned: { skin: [], op: [], dance: [], pet: [], car: [], outfit: ['s01'] } }));
    localStorage.setItem('ih_sel', JSON.stringify({ outfit: 's01' }));
  } catch (e) {}
});

await page.route('**/skins-wire.js', async (route) => {
  let resp = await route.fetch();
  let body = await resp.text();
  const hasFix = (s) => s.indexOf('Object3D.prototype.add') !== -1;
  if (!hasFix(body)) {
    try {
      const r2 = await route.fetch({ url: route.request().url() + '?cb=' + Date.now() });
      const b2 = await r2.text();
      if (hasFix(b2)) { resp = r2; body = b2; }
    } catch (e) { logs.push('cache-bust fetch failed: ' + e.message); }
  }
  logs.push('skins-wire served has fix: ' + hasFix(body));
  body += `
window.__DBG = { info() { const maps = []; if (lobbyChar) lobbyChar.traverse((n) => { if (n.isMesh && n.material) { const ms = Array.isArray(n.material) ? n.material : [n.material]; ms.forEach((m) => maps.push(m.name + '=' + ((m.map && m.map.image && (m.map.image.currentSrc || m.map.image.src)) || 'none').split('/').pop())); } }); return { scene: !!lobbyScene, lc: !!lobbyChar, tracked: tracked.size, clothed: lobbyChar ? (lobbyChar.__outfitId || null) : null, tex: Array.from(texState.keys()).map((k) => k.split('/').pop() + ':' + texState.get(k).state), maps: maps.slice(0, 12) }; } };
`;
  await route.fulfill({ response: resp, body });
});

const clickShop = (panel) => page.evaluate((p) => { const b = document.querySelector('#menu .lbtn[data-panel="' + p + '"]'); if (!b) return false; b.click(); return true; }, panel);
const clickTab = (name) => page.evaluate((n) => { const b = [...document.querySelectorAll('#sheetbox .rtab')].find((x) => (x.textContent || '').trim() === n); if (!b) return false; b.click(); return true; }, name);
const closeSheet = () => page.evaluate(() => { const s = document.getElementById('sheet'); if (s) s.classList.remove('open'); });
const clickCard = (label) => page.evaluate((l) => { const cards = [...document.querySelectorAll('#sheetbox .cards .card')]; const c = cards.find((x) => (x.textContent || '').toUpperCase().includes(l)); if (!c) return false; c.click(); return true; }, label);
const dbg = () => page.evaluate(() => (window.__DBG ? window.__DBG.info() : null));

let up = false;
for (let attempt = 1; attempt <= 4 && !up; attempt++) {
  try {
    await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => { const m = document.getElementById('menu'); return m && getComputedStyle(m).display !== 'none'; }, null, { timeout: 90000 });
    up = true;
    logs.push('menu up on attempt ' + attempt);
  } catch (e) {
    logs.push('attempt ' + attempt + ' failed: ' + String((e && e.message) || e).slice(0, 120));
    await page.waitForTimeout(15000);
  }
}

try {
  if (!up) throw new Error('page never came up');
  await page.waitForFunction(() => window.__IH_SKINS_READY === true, null, { timeout: 90000 }).catch(() => logs.push('skins-ready wait timed out'));
  await page.waitForTimeout(6000);
  logs.push('lobby s01: ' + JSON.stringify(await dbg()));
  await page.screenshot({ path: OUT + '/lobby_s01.png' });

  await clickShop('shop');
  await page.waitForSelector('#sheet.open #sheetbox .rtab', { timeout: 30000 });
  await page.waitForTimeout(500);
  logs.push('outfits tab click: ' + (await clickTab('OUTFITS')));
  await page.waitForFunction(() => document.querySelectorAll('#sheetbox .cards .card').length > 0, null, { timeout: 30000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: OUT + '/shop_outfits.png' });
  logs.push('cards: ' + (await page.evaluate(() => document.querySelectorAll('#sheetbox .cards .card').length)));

  logs.push('buy s03: ' + (await clickCard('DESERT FANG')));
  await page.waitForTimeout(1500);
  await closeSheet();
  await page.waitForTimeout(700);

  await clickShop('backpack');
  await page.waitForSelector('#sheet.open #sheetbox .rtab', { timeout: 30000 });
  await page.waitForTimeout(400);
  await clickTab('OUTFITS');
  await page.waitForFunction(() => document.querySelectorAll('#sheetbox .cards .card').length > 0, null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: OUT + '/backpack_outfits.png' });
  logs.push('equip s03: ' + (await clickCard('DESERT FANG')));
  await page.waitForTimeout(1000);
  await closeSheet();
  await page.waitForTimeout(6000);
  logs.push('lobby s03: ' + JSON.stringify(await dbg()));
  await page.screenshot({ path: OUT + '/lobby_s03.png' });

  await clickShop('backpack');
  await page.waitForSelector('#sheet.open #sheetbox .rtab', { timeout: 30000 });
  await page.waitForTimeout(400);
  await clickTab('OUTFITS');
  await page.waitForFunction(() => document.querySelectorAll('#sheetbox .cards .card').length > 0, null, { timeout: 30000 });
  await page.waitForTimeout(1000);
  logs.push('equip s01: ' + (await clickCard('SCRAPWOLF')));
  await page.waitForTimeout(1000);
  await closeSheet();
  await page.waitForTimeout(6000);
  logs.push('lobby s01 again: ' + JSON.stringify(await dbg()));
  await page.screenshot({ path: OUT + '/lobby_s01_again.png' });
} catch (e) {
  logs.push('FAILED: ' + String((e && e.message) || e));
  try { await page.screenshot({ path: OUT + '/failure.png' }); } catch (e2) {}
}
fs.writeFileSync(OUT + '/console.log', logs.join('\n'));
console.log(logs.join('\n'));
await browser.close();
process.exit(0);
