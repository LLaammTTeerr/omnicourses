// Retest of #297 (fixed by #300) on staging 27803eb: a plan with "taken before" courses (CS160 and MTH251 of T_A, both
// graded) and other tiles in the same row. In each theme and at 1280 and 360 px: lift CS163 with Space, wait until its
// home row has faded (opacity 0.85), check the tile is still lifted, then run axe-core 4.10.2 (WCAG 2.0/2.1 A and AA)
// and compute each visible note's contrast with every opacity applied. No color-contrast may name [data-test=tile-taken].
// a-a11y-01-b2-screens.mjs's plan-board-lifted state switches theme with the tile lifted and does not check the lift
// before axe; this probe does. A synthetic student made for this run (b2-a11y6@example.com), deleted at the end.
// Prints statuses, never a token.   AXE_DIR=… node docs/test/evidence/b2/a-a11y-297-27803eb.mjs
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { BASE, API, PASSWORD, launch, newPage, signIn, settle, check, failureCount, log, sleep } from './b-lib.mjs';

const AXE_DIR = process.env.AXE_DIR ?? path.join(import.meta.dirname, 'axe');
const AXE_SOURCE = readFileSync(path.join(AXE_DIR, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');
const AXE_VERSION = JSON.parse(readFileSync(path.join(AXE_DIR, 'node_modules', 'axe-core', 'package.json'), 'utf8')).version;
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const STUDENT = process.env.A11Y_STUDENT ?? 'b2-a11y6@example.com';
const FADED = '0.85';
const NEEDED = 4.5;
const FADE_WAIT_MS = 3000;

async function quiet(method, route, token, body) {
  const res = await fetch(`${API}${route}`, {
    method,
    headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch {}
  console.log(`  API ${method} ${route} → ${res.status}`);
  return { status: res.status, json };
}

const course = (c) => ({ kind: 'course', courseCode: c });
const PLAN = { name: 'A11Y-01 plan', programCode: 'APCS', cohortYear: 2024, terms: [{ term: { year: 2026, number: 1 }, placements: ['CS160', 'CS163', 'CS201', 'CS202', 'MTH251', 'PH211'].map(course) }] };
const T_A = { rows: [
  { courseCode: 'CS160', courseName: 'Nhập môn Tin học', credits: 4, result: 'graded', grade: 8.5, term: { year: 2024, number: 1 } },
  { courseCode: 'CM102', courseName: 'Tư duy độc lập', credits: 4, result: 'graded', grade: 7.5, term: { year: 2024, number: 1 } },
  { courseCode: 'MTH251', courseName: 'Vi tích phân I', credits: 4, result: 'graded', grade: 7.0, term: { year: 2024, number: 1 } },
] };

const notes = (page) => page.evaluate(() => {
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (css) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = css; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const opacity = (el) => { let p = 1; for (let e = el; e; e = e.parentElement) p *= Number(getComputedStyle(e).opacity); return p; };
  const faded = ([r, g, b, a], o) => [r, g, b, a * o];
  const over = (t, u) => [0, 1, 2].map((i) => t[i] * t[3] + u[i] * (1 - t[3])).concat(1);
  const bg = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) { const l = faded(rgba(getComputedStyle(e).backgroundColor), opacity(e)); if (l[3] > 0) layers.push(l); if (l[3] >= 1) break; }
    return layers.reverse().reduce((u, l) => over(l, u), rgba(getComputedStyle(document.body).backgroundColor));
  };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  return [...document.querySelectorAll('[data-test="tile-taken"]')].filter((e) => e.getClientRects().length).map((e) => {
    const under = bg(e);
    const text = over(faded(rgba(getComputedStyle(e).color), opacity(e)), under);
    const [x, y] = [lum(text), lum(under)].sort((p, q) => q - p);
    return { tile: e.closest('li[data-test^="tile-"]')?.dataset.test, opacity: Math.round(opacity(e) * 100) / 100, ratio: Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100 };
  });
});

async function liftAndWaitForFade(page) {
  await page.focus('[data-test="tile-CS163"]');
  await page.keyboard.press('Space');
  const end = Date.now() + FADE_WAIT_MS;
  let rowOpacity = null;
  while (Date.now() < end) {
    rowOpacity = await page.evaluate(() => getComputedStyle(document.querySelector('.trow.home')).opacity).catch(() => null);
    if (rowOpacity === FADED) break;
    await sleep(50);
  }
  return rowOpacity;
}

async function axe(page) {
  if (!(await page.evaluate(() => typeof window.axe === 'object'))) await page.evaluate(AXE_SOURCE);
  return page.evaluate(async (tags) => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] });
    return r.violations.map((v) => ({ id: v.id, nodes: v.nodes.length, targets: v.nodes.slice(0, 4).map((n) => n.target.join(' ')) }));
  }, AXE_TAGS);
}

log(`a-a11y-297-27803eb; axe-core ${AXE_VERSION}`);
let token = null;
let planId = null;
const browser = await launch();
try {
  await sleep(7000);
  const up = await quiet('POST', '/auth/sign-up', null, { email: STUDENT, password: PASSWORD, displayName: 'Test Student', acceptedTerms: true });
  token = up.json?.token ?? null;
  check('setup', `${STUDENT} signed up (201)`, up.status === 201 && !!token, up.status);
  const onboarded = await quiet('PUT', '/users/me/onboarding', token, { program: 'APCS', cohort: 2024, targetGraduationTerm: null, creditsPerTerm: null, internshipTerm: null, finished: true });
  check('setup', 'onboarded to APCS 2024 (200)', onboarded.status === 200, onboarded.status);
  const saved = await quiet('PUT', '/users/me/transcript', token, T_A);
  check('setup', 'transcript T_A saved (200): CS160 8.5, CM102 7.5, MTH251 7.0', saved.status === 200, saved.status);
  const p = await quiet('POST', '/plans', token, PLAN);
  planId = p.json?.id ?? null;
  check('setup', 'plan with CS160, CS163, CS201, CS202, MTH251, PH211 in 2026 term 1 (201)', p.status === 201, p.status);

  const page = await newPage(browser);
  await signIn(page, STUDENT);
  for (const theme of ['light', 'dark']) {
    for (const width of [1280, 360]) {
      await page.evaluate((t) => localStorage.setItem('omnicourse.theme', t), theme);
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`${BASE}/plans/${planId}`, { waitUntil: 'networkidle' });
      await settle(page, 1000);
      const atRest = await notes(page);
      const rowOpacity = await liftAndWaitForFade(page);
      await sleep(100);
      const lifted = await page.evaluate(() => document.querySelector('[data-test="tile-CS163"]').classList.contains('lifted') && document.activeElement?.dataset.test === 'tile-CS163');
      const dataTheme = await page.evaluate(() => document.documentElement.dataset.theme);
      const violations = await axe(page);
      const during = await notes(page);
      const stillLifted = await page.evaluate(() => document.querySelector('[data-test="tile-CS163"]').classList.contains('lifted'));
      console.log(`  ${theme} ${width} px: theme ${dataTheme}; CS163 lifted and focused ${lifted}, still lifted after axe ${stillLifted}; home row opacity ${rowOpacity}`);
      console.log(`    notes at rest ${JSON.stringify(atRest)}; lifted ${JSON.stringify(during)}`);
      console.log(`    axe violations ${JSON.stringify(violations)}`);
      const onNote = violations.filter((v) => v.id === 'color-contrast' && v.targets.some((t) => t.includes('tile-taken') || t.includes('.rt')));
      check('#297', `${theme} ${width} px: CS163 lifted, row faded to ${FADED}; no color-contrast on [data-test=tile-taken]; every note ≥ ${NEEDED}:1`,
        dataTheme === theme && lifted && stillLifted && rowOpacity === FADED && during.length >= 2 && during.some((n) => n.opacity < 1) && onNote.length === 0 && during.every((n) => n.ratio >= NEEDED),
        { notes: during.map((n) => `${n.tile} ${n.ratio}:1 at opacity ${n.opacity}`), violations: violations.map((v) => v.id) });
      await page.keyboard.press('Escape');
      await sleep(300);
    }
  }
} finally {
  if (token) {
    if (planId) await quiet('DELETE', `/plans/${planId}`, token);
    const del = await quiet('DELETE', '/users/me', token, { password: PASSWORD });
    check('clean-up', `${STUDENT} deletion requested (202)`, del.status === 202, del.status);
  }
  await browser.close();
}
log(failureCount() ? `${failureCount()} FAIL(S)` : 'All checks ok');
process.exit(failureCount() ? 1 : 0);
