// Reproduces "the footer rides up while a page has not loaded yet": opens the public home page signed out, and delays every
// script of /assets except the ones index.html itself loads (the entry and its preloads), so only the route's own chunk is late.
// Read-only. Run: node docs/test/evidence/b2/a-shell-footer.mjs
import path from 'node:path';
import { BASE, EVIDENCE, chromium, log, sleep } from './b-lib.mjs';

const DELAY_MS = 4000;
const html = await (await fetch(`${BASE}/`)).text();
const early = new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]));
log(`index.html loads ${early.size} script(s) itself; every other script is delayed ${DELAY_MS} ms`);

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: false, slowMo: 200 });
for (const [width, height] of [[1280, 800], [360, 780]]) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: 'light' });
  await context.addInitScript(() => localStorage.setItem('omnicourse.lang', 'vi'));
  await context.route('**/assets/**/*.js', async (route) => {
    if (!early.has(new URL(route.request().url()).pathname)) await sleep(DELAY_MS);
    await route.continue();
  });
  const page = await context.newPage();
  await page.goto(`${BASE}/`, { waitUntil: 'commit' });
  await page.waitForSelector('footer', { timeout: 20000 });
  const probe = () => page.evaluate(() => {
    const footer = document.querySelector('footer').getBoundingClientRect();
    const main = document.querySelector('main#main').getBoundingClientRect();
    return { viewport: innerHeight, mainHeight: Math.round(main.height), footerTop: Math.round(footer.top), footerBottom: Math.round(footer.bottom) };
  });
  const loading = await probe();
  await page.screenshot({ path: path.join(EVIDENCE, `a-shell-footer-loading-${width}.png`) });
  log(`${width} px, page not loaded yet: main ${loading.mainHeight} px high, footer from ${loading.footerTop} to ${loading.footerBottom} px of a ${loading.viewport} px window`);
  await page.waitForSelector('main#main h1, main#main h2', { timeout: 20000 });
  await sleep(800);
  const loaded = await probe();
  await page.screenshot({ path: path.join(EVIDENCE, `a-shell-footer-loaded-${width}.png`) });
  log(`${width} px, page loaded: main ${loaded.mainHeight} px high, footer from ${loaded.footerTop} to ${loaded.footerBottom} px (jump of ${loaded.footerTop - loading.footerTop} px)`);
  await context.close();
}
await browser.close();
