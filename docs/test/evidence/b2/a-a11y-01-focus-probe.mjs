// A11Y-01b probe (29 November 2026, staging f3479ac): a-a11y-01-b2-screens.mjs found no focus indicator on the plan
// name link of /plans/all and on the date fields of /admin/calendar's new-event dialog. This probe focuses each one
// from the keyboard and compares its styles and those of its parents with and without focus, and takes a picture of
// each, so a ring drawn by a parent (:focus-within) is not missed. Synthetic accounts only; nothing is left behind.
//   node docs/test/evidence/b2/a-a11y-01-focus-probe.mjs
import path from 'node:path';
import { EMAIL, BASE, API, PASSWORD, apiSignIn, launch, newPage, signIn, settle, check, failureCount, log, sleep, EVIDENCE } from './b-lib.mjs';

const STUDENT = 'b2-a11y4@example.com';
const SHOTS = process.env.SHOTS ?? 'E:/Project/omnicourses-b2-evidence/a11y-01-b2-screens-shots';
async function quiet(method, route, token, body) {
  const res = await fetch(`${API}${route}`, { method, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch {}
  console.log(`  API ${method} ${route} → ${res.status}`);
  return { status: res.status, json };
}
// The styles of the element and of its four nearest parents, as a string per level.
const styles = (page, selector) => page.evaluate((sel) => {
  const out = [];
  for (let e = document.querySelector(sel), i = 0; e && i < 5; e = e.parentElement, i++) {
    const cs = getComputedStyle(e);
    out.push(`${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : ''}: outline ${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}; shadow ${cs.boxShadow}; border ${cs.borderTopWidth} ${cs.borderTopColor}; bg ${cs.backgroundColor}; underline ${cs.textDecorationLine}`);
  }
  return out;
}, selector);
async function probe(page, label, selector, shot) {
  await page.evaluate(() => document.activeElement?.blur());
  await sleep(150);
  const before = await styles(page, selector);
  await page.focus(selector);
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await sleep(200);
  const focusVisible = await page.evaluate((sel) => document.querySelector(sel) === document.activeElement && document.activeElement.matches(':focus-visible'), selector);
  const after = await styles(page, selector);
  const changed = after.map((a, i) => (a === before[i] ? null : { level: i, before: before[i], after: a })).filter(Boolean);
  const box = await page.locator(selector).boundingBox();
  if (box) await page.screenshot({ path: path.join(SHOTS, shot), clip: { x: Math.max(0, box.x - 40), y: Math.max(0, box.y - 30), width: box.width + 80, height: box.height + 60 } });
  console.log(`${label}: focused from the keyboard ${focusVisible}; levels whose style changed on focus: ${changed.length ? JSON.stringify(changed) : 'none'}`);
  return { focusVisible, changed };
}

const browser = await launch();
let token = null;
let planId = null;
try {
  await sleep(7000);
  const up = await quiet('POST', '/auth/sign-up', null, { email: STUDENT, password: PASSWORD, displayName: 'Test Student', acceptedTerms: true });
  token = up.status === 201 ? up.json.token : await apiSignIn(STUDENT);
  await quiet('PUT', '/users/me/onboarding', token, { program: 'APCS', cohort: 2024, targetGraduationTerm: null, creditsPerTerm: null, internshipTerm: null, finished: true });
  planId = (await quiet('POST', '/plans', token, { name: 'A11Y-01 probe plan', programCode: 'APCS', cohortYear: 2024, terms: [] })).json?.id;

  const page = await newPage(browser);
  await signIn(page, STUDENT);
  await page.goto(`${BASE}/plans/all`, { waitUntil: 'networkidle' }); await settle(page);
  const link = `a[href="/plans/${planId}"]`;
  const p1 = await probe(page, '/plans/all, the plan name link', link, 'probe-plan-link-focus.png');
  check('A11Y-01b probe', 'the plan name link shows its focus (some style changes on focus)', p1.changed.length > 0, JSON.stringify(p1.changed));
  for (const theme of ['dark']) {
    await page.evaluate(() => document.querySelector('.theme-btn')?.click()); await sleep(300);
    const p = await probe(page, `/plans/all, the plan name link, ${theme}`, link, `probe-plan-link-focus-${theme}.png`);
    check('A11Y-01b probe', `the plan name link shows its focus in the ${theme} theme`, p.changed.length > 0, JSON.stringify(p.changed));
  }
  await page.context().close();

  const a = await newPage(browser);
  await signIn(a, EMAIL.A1);
  await a.goto(`${BASE}/admin/calendar`, { waitUntil: 'networkidle' }); await settle(a, 600);
  await a.click('[data-test="add-event"]'); await settle(a, 400);
  for (const id of ['calendar-startsOn', 'calendar-endsOn']) {
    const p = await probe(a, `/admin/calendar new-event dialog, #${id}`, `#${id}`, `probe-${id}-focus.png`);
    check('A11Y-01b probe', `#${id} shows its focus`, p.changed.length > 0, JSON.stringify(p.changed));
  }
  const other = await probe(a, '/admin/calendar new-event dialog, the first text field (for comparison)', '#calendar-sourceUrl', 'probe-event-text-focus.png').catch((e) => ({ error: String(e.message).split('\n')[0] }));
  console.log(`  comparison: ${JSON.stringify(other)}`);
  await a.context().close();
} finally {
  if (token) {
    if (planId) await quiet('DELETE', `/plans/${planId}`, token);
    const del = await quiet('DELETE', '/users/me', token, { password: PASSWORD });
    check('clean-up', `${STUDENT} deletion requested (202)`, del.status === 202, del.status);
  }
  log(failureCount() ? `${failureCount()} FAIL(S)` : 'All checks ok');
  await browser.close();
}
