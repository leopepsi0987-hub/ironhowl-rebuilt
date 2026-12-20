import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = 'https://leopepsi0987-hub.github.io/ironhowl-rebuilt/editor/build-110.html';
const OUT = 'shots';
fs.mkdirSync(OUT, { recursive: true });
const logs = [];

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage'],
});
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text().slice(0, 300)); });
page.on('pageerror', (e) => logs.push('pageerror: ' + String(e.message).slice(0, 300)));

await ctx.addInitScript(() => {
  try {
    localStorage.setItem('ih_wallet', JSON.stringify({ coins: 99999, owned: { skin: [], op: [], dance: [], pet: [], car: [], outfit: ['s01'] } }));
    localStorage.setItem('ih_sel', JSON.stringify({ outfit: 's01' }));
  } catch (e) {}
});

const clickShop = (panel) => page.evaluate((p) => {
  const b = document.querySelector('#menu .lbtn[data-panel="' + p + '"]');
  if (!b) return false;
  b.click();
  return true;
}, panel);
const clickTab = (name) => page.evaluate((n) => {
  const b = [...document.querySelectorAll('#sheetbox .rtab')].find((x) => (x.textContent || '').trim() === n);
  if (!b) return false;
  b.click();
  return true;
}, name);
const closeSheet = () => page.evaluate(() => { const s = document.getElementById('sheet'); if (s) s.classList.remove('open'); });
const clickCard = (label) => page.evaluate((l) => {
  const cards = [...document.querySelectorAll('#sheetbox .cards .card')];
  const c = cards.find((x) => (x.textContent || '').toUpperCase().includes(l));
  if (!c) return false;
  c.click();
  return true;
}, label);
const stateInfo = () => page.evaluate(() => ({
  ready: window.__IH_SKINS_READY,
  title: document.title,
  buildtag: (document.getElementById('buildtag') || {}).textContent || '',
  cards: document.querySelectorAll('#sheetbox .cards .card').length,
  imgs: [...document.querySelectorAll('#sheetbox .cards .card img')].slice(0, 6).map((i) => (i.complete ? i.naturalWidth : -1)),
  wallet: (() => { try { return JSON.parse(localStorage.getItem('ih_wallet') || '{}').owned; } catch (e) { return null; } })(),
  sel: (() => { try { return JSON.parse(localStorage.getItem('ih_sel') || '{}'); } catch (e) { return null; } })(),
}));

try {
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => {
    const m = document.getElementById('menu');
    return m && getComputedStyle(m).display !== 'none';
  }, null, { timeout: 240000 });
  await page.waitForFunction(() => window.__IH_SKINS_READY === true, null, { timeout: 90000 }).catch(() => logs.push('skins-ready wait timed out'));
  await page.waitForTimeout(5000);
  await page.screenshot({ path: OUT + '/lobby_s01.png' });
  logs.push('lobby: ' + JSON.stringify(await stateInfo()));

  await clickShop('shop');
  await page.waitForSelector('#sheet.open #sheetbox .rtab', { timeout: 30000 });
  await page.waitForTimeout(600);
  logs.push('outfits tab click: ' + (await clickTab('OUTFITS')));
  await page.waitForFunction(() => document.querySelectorAll('#sheetbox .cards .card').length > 0, null, { timeout: 30000 });
  await page.waitForTimeout(3000);
  logs.push('shop outfits: ' + JSON.stringify(await stateInfo()));
  await page.screenshot({ path: OUT + '/shop_outfits.png' });

  await clickCard('DESERT FANG');
  await page.waitForTimeout(2000);
  logs.push('after buy s14: ' + JSON.stringify(await stateInfo()));
  await closeSheet();
  await page.waitForTimeout(800);

  await clickShop('backpack');
  await page.waitForSelector('#sheet.open #sheetbox .rtab', { timeout: 30000 });
  await page.waitForTimeout(600);
  logs.push('backpack outfits tab click: ' + (await clickTab('OUTFITS')));
  await page.waitForFunction(() => document.querySelectorAll('#sheetbox .cards .card').length > 0, null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: OUT + '/backpack_outfits.png' });
  logs.push('backpack outfits: ' + JSON.stringify(await stateInfo()));

  await clickCard('DESERT FANG');
  await page.waitForTimeout(1200);
  await closeSheet();
  await page.waitForTimeout(6000);
  logs.push('lobby s14: ' + JSON.stringify(await stateInfo()));
  await page.screenshot({ path: OUT + '/lobby_s14.png' });

  await clickShop('backpack');
  await page.waitForSelector('#sheet.open #sheetbox .rtab', { timeout: 30000 });
  await page.waitForTimeout(500);
  await clickTab('OUTFITS');
  await page.waitForFunction(() => document.querySelectorAll('#sheetbox .cards .card').length > 0, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  await clickCard('SCRAPWOLF');
  await page.waitForTimeout(1200);
  await closeSheet();
  await page.waitForTimeout(6000);
  await page.screenshot({ path: OUT + '/lobby_s01_again.png' });
  logs.push('lobby s01 again: ' + JSON.stringify(await stateInfo()));
} catch (e) {
  logs.push('FAILED: ' + String(e && e.message || e));
  try { await page.screenshot({ path: OUT + '/failure.png' }); } catch (e2) {}
}
fs.writeFileSync(OUT + '/console.log', logs.join('\n'));
console.log(logs.join('\n'));
await browser.close();
process.exit(0);
