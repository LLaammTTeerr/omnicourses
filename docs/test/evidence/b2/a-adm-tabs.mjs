// Measures the section tabs of the administration screens (nav [data-test=admin-tabs]) at 360 and 1280 px: how many rows
// they wrap to, each tab's size, and how much of the container's width they use. Read-only; same set-up as a-adm-screens.mjs.
// Run: node docs/test/evidence/b2/a-adm-tabs.mjs
import path from 'node:path';
import { BASE, EVIDENCE, chromium, log, newPage, settle, signIn, sleep } from './b-lib.mjs';

const TOUCH_TARGET_PX = 44;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: false, slowMo: 200 });
log(`Chrome ${browser.version()} (headed) against ${BASE}`);

for (const email of ['b2-a1@example.com', 'b2-a3@example.com']) {
  const page = await newPage(browser, { width: 1280, height: 800, lang: 'vi' });
  await signIn(page, email);
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: width === 360 ? 780 : 800 });
    await page.goto(`${BASE}/admin/import`, { waitUntil: 'networkidle' });
    await settle(page, 600);
    const m = await page.evaluate(() => {
      const nav = document.querySelector('[data-test=admin-tabs]');
      const box = nav.getBoundingClientRect();
      const tabs = [...nav.querySelectorAll('a')].map((a) => { const r = a.getBoundingClientRect(); return { label: a.textContent.trim(), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top - box.top), right: Math.round(r.right - box.left) }; });
      const rows = [...new Set(tabs.map((t) => t.top))].length;
      const firstRow = tabs.filter((t) => t.top === tabs[0].top);
      return { container: { w: Math.round(box.width), h: Math.round(box.height) }, rows, tabs, firstRowUsed: Math.max(...firstRow.map((t) => t.right)), parentW: Math.round(nav.parentElement.getBoundingClientRect().width) };
    });
    log(`${email} · ${width} px: container ${m.container.w}×${m.container.h} px in a ${m.parentW} px column; ${m.tabs.length} tabs on ${m.rows} row(s); first row uses ${m.firstRowUsed} of ${m.container.w} px`);
    for (const t of m.tabs) log(`    ${t.label}: ${t.w} × ${t.h} px${t.h < TOUCH_TARGET_PX ? ` (under ${TOUCH_TARGET_PX} px high)` : ''}`);
    await page.locator('[data-test=admin-tabs]').screenshot({ path: path.join(EVIDENCE, `a-adm-tabs-${email.slice(3, 5)}-${width}.png`) });
    await sleep(1200);
  }
  await page.context().close();
}
await browser.close();
