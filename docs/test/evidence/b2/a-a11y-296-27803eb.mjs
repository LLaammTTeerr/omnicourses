// Retest of #296 (fixed by #299) on staging 27803eb: the paste dialog at 360 px, light and dark. Transcript → Paste
// grades table, TRN-01f's text plus 20 more valid lines and 15 bad ones, so that the line errors and the preview both
// scroll. From the paste box, Tab must reach the error list and then the preview; each must show a focus ring, have a
// name, and scroll with the arrow keys; axe (4.10.2, WCAG 2.0/2.1 A and AA) must find no scrollable-region-focusable.
// Synthetic account T (b2-s8), English. Saves nothing: the dialog is cancelled. Screenshots outside git, in SHOTS.
//   AXE_DIR=… node docs/test/evidence/b2/a-a11y-296-27803eb.mjs
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { EMAIL, BASE, launch, newPage, signIn, settle, mark, sent, fmt, check, failureCount, log, sleep } from './b-lib.mjs';

const AXE_DIR = process.env.AXE_DIR ?? path.join(import.meta.dirname, 'axe');
const AXE_SOURCE = readFileSync(path.join(AXE_DIR, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');
const AXE_VERSION = JSON.parse(readFileSync(path.join(AXE_DIR, 'node_modules', 'axe-core', 'package.json'), 'utf8')).version;
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const SHOTS = process.env.SHOTS ?? 'E:/Project/omnicourses-b2-evidence/a11y-296-27803eb-shots';
mkdirSync(SHOTS, { recursive: true });
const ARROW_PRESSES = 5;

const TSV = 'Học kỳ\tMã MH\tTên học phần\tTín chỉ\tĐiểm\n2024-1\tcs160\tNhập môn Tin học\t4\t8,5\nHK2 2024-2025\tCS163\tCấu trúc dữ liệu\t4\t8.0\n2024-2\tBAA00030\tGDQP-AN\t4\tĐ';
const valid = Array.from({ length: 20 }, (_, i) => `2024-2\tZZ${300 + i}\tMôn thử ${i + 1}\t3\t7.0`);
const bad = Array.from({ length: 15 }, (_, i) => `2024-2\tbad_${i + 1}!\tBroken\t4\t8.0`);
const TEXT = [TSV, ...valid, ...bad].join('\n');

log(`a-a11y-296-27803eb; axe-core ${AXE_VERSION}`);
const browser = await launch();
const page = await newPage(browser, { width: 360, height: 800, lang: 'en' });
await signIn(page, EMAIL.T);

const describe = () => page.evaluate(() => {
  const e = document.activeElement;
  const cs = getComputedStyle(e);
  const named = (e.getAttribute('aria-labelledby') ?? '').split(' ').map((id) => document.getElementById(id)?.innerText.trim()).filter(Boolean).join(' ') || e.getAttribute('aria-label') || '';
  return { test: e.dataset.test ?? e.tagName.toLowerCase(), role: e.getAttribute('role'), name: named, focusVisible: e.matches(':focus-visible'), outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`, boxShadow: cs.boxShadow, scrollTop: Math.round(e.scrollTop), scrollable: e.scrollHeight > e.clientHeight, scrollHeight: e.scrollHeight, clientHeight: e.clientHeight };
});

for (const theme of ['light', 'dark']) {
  console.log(`--- ${theme}, 360 px`);
  await page.evaluate((t) => localStorage.setItem('omnicourse.theme', t), theme);
  await page.goto(`${BASE}/transcript`, { waitUntil: 'networkidle' });
  await settle(page, 800);
  const m = mark(page);
  await page.click('[data-test="open-paste"]');
  await sleep(300);
  await page.locator('[data-test="paste-input"]').fill(TEXT);
  await sleep(400);
  const counts = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, rows: document.querySelectorAll('[data-test="paste-preview-row"]').length, errors: document.querySelectorAll('[data-test="paste-error"]').length }));
  console.log(`  ${JSON.stringify(counts)}`);

  await page.locator('[data-test="paste-input"]').focus();
  const stops = [];
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press('Tab');
    await sleep(150);
    const s = await describe();
    await page.screenshot({ path: path.join(SHOTS, `paste-${theme}-360-${s.test}-focused.png`) });
    for (let k = 0; k < ARROW_PRESSES; k++) await page.keyboard.press('ArrowDown');
    await sleep(300);
    const after = await describe();
    stops.push({ ...s, scrollTopAfterArrows: after.scrollTop, stillFocused: after.test === s.test });
  }
  for (const s of stops) console.log(`  Tab → ${JSON.stringify(s)}`);
  const [errors, preview] = stops;
  const ring = (s) => s.focusVisible && (!s.outline.startsWith('none') || s.boxShadow !== 'none');
  check('#296', `${theme}: from the paste box, Tab goes to the error list, then to the preview; both scroll`,
    counts.theme === theme && errors?.test === 'paste-errors' && preview?.test === 'paste-preview' && errors.scrollable && preview.scrollable, stops.map((s) => s.test));
  check('#296', `${theme}: each shows a focus ring and has a name`, ring(errors) && ring(preview) && !!errors.name && !!preview.name,
    stops.map(({ test, role, name, outline, boxShadow }) => ({ test, role, name, outline, boxShadow })));
  check('#296', `${theme}: ${ARROW_PRESSES} × ArrowDown scrolls each, focus staying on it`,
    stops.every((s) => s.scrollTopAfterArrows > s.scrollTop && s.stillFocused), stops.map(({ test, scrollTop, scrollTopAfterArrows }) => ({ test, scrollTop, scrollTopAfterArrows })));

  if (!(await page.evaluate(() => typeof window.axe === 'object'))) await page.evaluate(AXE_SOURCE);
  const violations = await page.evaluate(async (tags) => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, targets: v.nodes.slice(0, 4).map((n) => n.target.join(' ')) }));
  }, AXE_TAGS);
  console.log(`  axe violations: ${JSON.stringify(violations)}`);
  check('#296', `${theme}: axe finds no scrollable-region-focusable`, !violations.some((v) => v.id === 'scrollable-region-focusable'), violations.map((v) => v.id));

  await page.click('[data-test="paste-cancel"]');
  await sleep(300);
  const writes = sent(page, m, { writes: true });
  check('#296', `${theme}: the dialog is cancelled and nothing is saved`, writes.length === 0, fmt(writes));
}
await browser.close();
log(failureCount() ? `${failureCount()} FAIL(S)` : 'All checks ok');
process.exit(failureCount() ? 1 : 0);
