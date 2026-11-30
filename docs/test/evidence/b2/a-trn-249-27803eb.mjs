// Retest of #249 (fixed by #302) on staging 27803eb: on Transcript, with rows and Add row pressed so that Cancel changes
// shows too, no action button overlaps the result counts and the page does not scroll sideways, at 1280, 1440 and
// 360 px. Synthetic account T (b2-s8), English, light theme. Saves nothing: Cancel changes is pressed at the end.
//   node docs/test/evidence/b2/a-trn-249-27803eb.mjs
// Screenshots a-trn-249-<width>-27803eb.png beside this script, to set beside a-trn-01f-review.png (778d120).
import { EMAIL, api, launch, newPage, signIn, settle, mark, sent, fmt, pageToken, shot, check, failureCount, log, sleep } from './b-lib.mjs';

log('a-trn-249-27803eb');
const browser = await launch();
const page = await newPage(browser, { lang: 'en' });
await signIn(page, EMAIL.T);
await page.click('[data-test="nav-transcript"]');
await settle(page, 800);
const rows = (await api('GET', '/users/me/transcript', await pageToken(page))).json.rows;
console.log(`  T's saved transcript: ${rows.length} rows, results ${JSON.stringify(rows.map((r) => r.result))}`);
check('#249 start', 'T has saved rows', rows.length > 0, rows.length);

const m = mark(page);
await page.click('#add-row');
await sleep(400);
check('#249 start', 'Add row shows Cancel changes', await page.locator('[data-test="cancel-edits"]').isVisible(), null);

const layout = () => page.evaluate(() => {
  const box = (e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; };
  const hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  const strip = box(document.querySelector('.status-strip'));
  const counts = [...document.querySelectorAll('.counts li')].map((li) => ({ text: li.innerText.replace(/\s+/g, ' ').trim(), ...box(li) }));
  const buttons = [...document.querySelectorAll('.head-actions button')].map((b) => ({ text: b.innerText.trim(), ...box(b) }));
  const covered = counts.filter((c) => buttons.some((b) => hit(c, b))).map((c) => c.text);
  const outside = [...counts, ...buttons].filter((x) => x.l < strip.l || x.r > strip.r).map((x) => x.text);
  const hidden = counts.filter((c) => { const el = document.elementFromPoint((c.l + c.r) / 2, (c.t + c.b) / 2); return !el || !el.closest('.counts'); }).map((c) => c.text);
  return { innerWidth, scrollWidth: document.documentElement.scrollWidth, counts: counts.map((c) => c.text), buttons: buttons.map((b) => b.text), covered, outside, hidden };
});

for (const width of [1280, 1440, 360]) {
  await page.setViewportSize({ width, height: 800 });
  await sleep(400);
  await page.locator('.status-strip').scrollIntoViewIfNeeded();
  await sleep(200);
  const l = await layout();
  console.log(`  ${width} px: counts ${JSON.stringify(l.counts)}; buttons ${JSON.stringify(l.buttons)}; scrollWidth ${l.scrollWidth}`);
  check('#249', `${width} px: no count under a button, every count visible at its centre, counts and buttons inside the card, no sideways scroll`,
    l.covered.length === 0 && l.hidden.length === 0 && l.outside.length === 0 && l.scrollWidth <= l.innerWidth && l.counts.some((c) => c.includes('In progress')) && l.counts.some((c) => c.includes('Exempt')),
    { covered: l.covered, hidden: l.hidden, outside: l.outside, scrollWidth: l.scrollWidth, innerWidth: l.innerWidth });
  await shot(page, `a-trn-249-${width}-27803eb.png`);
}

await page.setViewportSize({ width: 1280, height: 800 });
await page.click('[data-test="cancel-edits"]');
await sleep(400);
const writes = sent(page, m, { writes: true });
check('#249 end', 'Cancel changes; nothing was saved', writes.length === 0 && !(await page.locator('[data-test="cancel-edits"]').isVisible()), fmt(writes));
await browser.close();
log(failureCount() ? `${failureCount()} FAIL(S)` : 'All checks ok');
process.exit(failureCount() ? 1 : 0);
