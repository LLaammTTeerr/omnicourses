// TC-B2-A11Y-01b–h on the B2 screens that A11Y-01a added to §10's table on 29 November 2026 (docs/test/test-cases-b2.md
// §10, cases 0.17): the planner (/plans/all, /plans/:id, the share dialog), the transcript (/transcript, the paste dialog),
// the public shared plan (/shared/:token), the notifications (/notifications), and /admin/calendar and /admin/import.
//   node docs/test/evidence/b2/a-a11y-01-b2-screens-27803eb.mjs
// Copy of a-a11y-01-b2-screens.mjs for the retest of #296 and #297 on staging 27803eb; only the build label differs.
// Headless Chrome through playwright-core. axe-core 4.10.2 (B1's version), from AXE_DIR. The checks on each state are
// those of a-a11y-01.mjs (widths, language, axe, names and roles, contrast pairs, the focus ring), plus a Tab walk for b.
// Writes a11y-01-b2-screens-<stamp>-results.json beside this script and screenshots to SHOTS (outside git).
// Test data: a synthetic student made for this run (b2-a11y2@example.com) with T-A, T-B and a plan; deleted at the end.
// Prints statuses, never a token or a share link.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  EMAIL, BASE, API, PASSWORD, api, apiSignIn, launch, newPage, signIn, settle, where, check, failureCount, log, sleep, EVIDENCE,
} from './b-lib.mjs';

const AXE_DIR = process.env.AXE_DIR ?? path.join(EVIDENCE, 'axe');
const AXE_PATH = path.join(AXE_DIR, 'node_modules', 'axe-core', 'axe.min.js');
// The site's Content-Security-Policy (since #207) refuses an injected <script>, so axe's source is evaluated through
// DevTools instead, which the policy does not cover.
const AXE_SOURCE = readFileSync(AXE_PATH, 'utf8');
const AXE_VERSION = JSON.parse(readFileSync(path.join(AXE_DIR, 'node_modules', 'axe-core', 'package.json'), 'utf8')).version;
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const SHOTS = process.env.SHOTS ?? 'E:/Project/omnicourses-b2-evidence/a11y-01-b2-screens-shots';
mkdirSync(SHOTS, { recursive: true });
// B1's widths, and the breakpoints of the shell and these screens' CSS at their value and 1 px on the other side.
const WIDTHS = [360, 768, 1280, 1920, 960, 961, 760, 761, 620, 621];
const AXE_WIDTHS = [360, 1280];
const TAB_LIMIT = 120;
const STAMP = new Date().toISOString().replace(/[:.]/g, '-');
const results = { startedAt: new Date().toISOString(), base: BASE, build: '27803eb', axeVersion: AXE_VERSION, axeTags: AXE_TAGS, widths: WIDTHS, states: {}, contrast: [] };
const save = () => writeFileSync(path.join(EVIDENCE, `a11y-01-b2-screens-${STAMP}-results.json`), JSON.stringify(results, null, 2));
const STUDENT = process.env.A11Y_STUDENT ?? 'b2-a11y2@example.com';

/** An API call that prints only its status: sign-up and share answers carry a token. */
async function quiet(method, route, token, body) {
  const res = await fetch(`${API}${route}`, {
    method,
    headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  console.log(`  API ${method} ${route.replace(/[A-Za-z0-9_-]{43}/, '{token}')} → ${res.status}`);
  return { status: res.status, json };
}

// ---- Theme and language (as a-a11y-01.mjs) -------------------------------------------------------------------
async function setTheme(page, theme) {
  if ((await page.evaluate(() => document.documentElement.dataset.theme)) === theme) return;
  await page.evaluate(() => document.querySelector('.theme-btn')?.click());
  await sleep(150);
  if ((await page.evaluate(() => document.documentElement.dataset.theme)) !== theme) {
    await page.evaluate((t) => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('theme').set(t), theme).catch(() => {});
  }
  await sleep(250);
}
async function setLang(page, lang) {
  if ((await page.evaluate(() => document.documentElement.lang)) === lang) return;
  await page.evaluate(() => document.querySelector('.lang-btn')?.click());
  await sleep(150);
  if ((await page.evaluate(() => document.documentElement.lang)) !== lang) {
    await page.evaluate((l) => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('locale').set(l), lang).catch(() => {});
  }
  await sleep(300);
}

// ---- The checks run on each state ---------------------------------------------------------------------------
async function widths(page) {
  const out = [];
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: 800 });
    await sleep(250);
    out.push(await page.evaluate((width) => {
      const off = [...document.querySelectorAll('main button, main a.btn, dialog[open] button')]
        .filter((b) => b.offsetParent !== null && b.getClientRects().length)
        .map((b) => ({ b, r: b.getBoundingClientRect() }))
        .filter(({ r }) => r.right > innerWidth + 1 || r.left < -1)
        .map(({ b }) => (b.getAttribute('aria-label') || b.innerText).trim().slice(0, 40));
      return { width, scrollWidth: document.documentElement.scrollWidth, innerWidth, ok: document.documentElement.scrollWidth <= innerWidth, offscreenButtons: off };
    }, w));
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await sleep(200);
  return out;
}

async function axe(page) {
  const out = {};
  for (const theme of ['light', 'dark']) {
    await setTheme(page, theme);
    for (const w of AXE_WIDTHS) {
      await page.setViewportSize({ width: w, height: 800 });
      await sleep(300);
      if (!(await page.evaluate(() => typeof window.axe === 'object'))) await page.evaluate(AXE_SOURCE);
      out[`${theme}-${w}`] = await page.evaluate(async (tags) => {
        const r = await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] });
        return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, targets: v.nodes.slice(0, 6).map((n) => n.target.join(' ')), summary: v.nodes[0]?.failureSummary?.split('\n').slice(0, 3).join(' ') }));
      }, AXE_TAGS);
    }
  }
  await setTheme(page, 'light');
  await page.setViewportSize({ width: 1280, height: 800 });
  await sleep(200);
  return out;
}

const textNodes = (page) => page.evaluate(() => {
  const VI = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
  const root = document.querySelector('dialog[open]') ?? document.body;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const out = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const s = n.textContent.trim();
    const el = n.parentElement;
    if (!s || !el || el.closest('script,style,[hidden]') || !el.getClientRects().length) continue;
    out.push({ s: s.slice(0, 120), vi: VI.test(s), en: !!el.closest('[lang="en"]'), tag: el.tagName.toLowerCase() });
  }
  const attrs = [...root.querySelectorAll('[aria-label],[placeholder],[title]')].flatMap((e) => ['aria-label', 'placeholder', 'title'].map((a) => e.getAttribute(a)).filter(Boolean)).map((s) => ({ s, vi: VI.test(s), attr: true }));
  return [...out, ...attrs];
});
async function language(page) {
  const vi = await textNodes(page);
  const enInVi = [...new Set(vi.filter((t) => t.en && !t.attr).map((t) => t.s))];
  const titleVi = await page.title();
  await setLang(page, 'en');
  const en = await textNodes(page);
  const htmlLang = await page.evaluate(() => document.documentElement.lang);
  const title = await page.title();
  const viInEn = [...new Set(en.filter((t) => t.vi).map((t) => t.s))];
  await setLang(page, 'vi');
  return { htmlLangAfterSwitch: htmlLang, htmlLangBack: await page.evaluate(() => document.documentElement.lang), titleInVietnamese: titleVi, titleInEnglish: title, vietnameseLeftInEnglish: viInEn, englishMarkedLangEnInVietnamese: enInVi };
}

const namesAndRoles = (page) => page.evaluate(() => {
  const name = (e) => (e.getAttribute('aria-label') || (e.getAttribute('aria-labelledby') ?? '').split(' ').map((id) => document.getElementById(id)?.innerText ?? '').join(' ') || e.innerText || e.getAttribute('title') || '').trim();
  const scope = document.querySelector('dialog[open]') ?? document;
  const iconOnly = [...scope.querySelectorAll('button, a')].filter((b) => b.getClientRects().length && !b.innerText.trim()).map((b) => ({ name: name(b), test: b.dataset.test ?? null }));
  const fields = [...scope.querySelectorAll('input:not([type=hidden]), textarea, select, [role=combobox]')].filter((f) => f.getClientRects().length || f.type === 'file').map((f) => {
    const label = f.labels?.[0]?.innerText ?? f.getAttribute('aria-label') ?? (f.closest('label')?.innerText ?? '');
    const described = (f.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.innerText?.trim()).filter(Boolean);
    return { id: f.id || f.dataset.test || null, type: f.type ?? f.tagName.toLowerCase(), label: label.trim().slice(0, 60), invalid: f.getAttribute('aria-invalid') === 'true', described };
  });
  const dialogs = [...document.querySelectorAll('dialog[open]')].map((d) => ({ role: d.getAttribute('role') ?? 'dialog', name: name(d), modal: d.matches(':modal') }));
  const alerts = [...document.querySelectorAll('[role=alert]')].filter((e) => e.getClientRects().length).map((e) => e.innerText.trim().slice(0, 100));
  const live = [...document.querySelectorAll('[aria-live],[role=status]')].map((e) => ({ test: e.dataset.test ?? null, live: e.getAttribute('aria-live') ?? 'status', text: e.innerText.trim().slice(0, 80) }));
  const chips = [...scope.querySelectorAll('.chip')].filter((c) => c.getClientRects().length).map((c) => c.innerText.trim());
  const headings = [...document.querySelectorAll('main h1, main h2')].filter((h) => h.getClientRects().length).map((h) => `${h.tagName}:${h.innerText.trim().slice(0, 50)}`);
  return { iconOnly, unnamedIconOnly: iconOnly.filter((b) => !b.name), fields, unlabeledFields: fields.filter((f) => !f.label), dialogs, alerts, live, chipsWithoutWords: chips.filter((c) => !c), headings };
});

/** A11Y-01b's keyboard walk: Tab from the top, and record each stop, whether its focus shows, and where it lands. */
const tabWalk = async (page) => {
  // Start at the top of the page (or of the open dialog): a blur keeps the browser's starting point where the focus
  // was, so a temporary element that takes focus but no Tab stop is put first and focused.
  await page.evaluate(() => {
    const host = document.querySelector('dialog[open]') ?? document.body;
    const start = document.createElement('span');
    start.id = '__tab_start'; start.tabIndex = -1;
    host.prepend(start); start.focus(); window.scrollTo(0, 0);
  });
  await page.mouse.move(1, 1);
  const stops = [];
  let outside = 0;
  for (let i = 0; i < TAB_LIMIT; i++) {
    await page.keyboard.press('Tab');
    const s = await page.evaluate(() => {
      document.getElementById('__tab_start')?.remove();
      const e = document.activeElement;
      if (!e || e === document.body) return null;
      const cs = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      const label = (e.getAttribute('aria-label') || e.innerText || e.value || e.getAttribute('title') || e.dataset.test || e.id || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
      const shows = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none' || e.matches(':focus-visible') && cs.borderColor !== getComputedStyle(e.parentElement ?? e).borderColor;
      const top = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));
      const covered = r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && top && top !== e && !e.contains(top) && !top.contains(e);
      const inDialog = !!e.closest('dialog[open]');
      return { label, tag: e.tagName.toLowerCase(), test: e.dataset.test ?? null, focusVisible: e.matches(':focus-visible'), indicator: shows, covered: !!covered, inDialog, ...(shows ? {} : { outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`, boxShadow: cs.boxShadow, border: `${cs.borderTopStyle} ${cs.borderTopWidth} ${cs.borderTopColor}`, background: cs.backgroundColor, textDecoration: cs.textDecorationLine }) };
    });
    if (!s) { if (++outside > 1) break; continue; }
    const key = `${s.tag}|${s.test}|${s.label}`;
    if (stops.length && stops[0].key === key) { stops.push({ ...s, key, loop: true }); break; }
    stops.push({ ...s, key });
  }
  const dialogOpen = await page.evaluate(() => !!document.querySelector('dialog[open]'));
  return {
    count: stops.filter((s) => !s.loop).length,
    looped: stops.some((s) => s.loop),
    noIndicator: [...new Set(stops.filter((s) => !s.indicator).map((s) => s.label))],
    noIndicatorStyles: stops.filter((s) => !s.indicator).map(({ label, tag, outline, boxShadow, border, background, textDecoration }) => ({ label, tag, outline, boxShadow, border, background, textDecoration })),
    covered: [...new Set(stops.filter((s) => s.covered).map((s) => s.label))],
    leftDialog: dialogOpen && stops.some((s) => !s.inDialog),
    order: stops.map((s) => s.label),
  };
};

async function capture(page, id, notes = {}) {
  log(`state ${id} at ${where(page).replace(/[A-Za-z0-9_-]{43}/, '{token}')}`);
  const entry = { url: where(page).replace(/[A-Za-z0-9_-]{43}/, '{token}'), notes };
  await page.screenshot({ path: path.join(SHOTS, `${id}-1280-light.png`), fullPage: true }).catch(() => {});
  entry.h = await namesAndRoles(page);
  entry.b = await tabWalk(page);
  entry.c = await widths(page);
  entry.e = await axe(page);
  await page.setViewportSize({ width: 360, height: 800 });
  await setTheme(page, 'dark');
  await page.screenshot({ path: path.join(SHOTS, `${id}-360-dark.png`), fullPage: true }).catch(() => {});
  await setTheme(page, 'light');
  await page.setViewportSize({ width: 1280, height: 800 });
  entry.d = await language(page);
  results.states[id] = entry;
  const badWidths = entry.c.filter((x) => !x.ok || x.offscreenButtons.length);
  const contrastHits = Object.entries(entry.e).flatMap(([k, v]) => v.filter((x) => x.id === 'color-contrast').map((x) => `${k}(${x.nodes})`));
  const other = Object.entries(entry.e).flatMap(([k, v]) => v.filter((x) => x.id !== 'color-contrast').map((x) => `${k}:${x.id}(${x.nodes})`));
  console.log(`  b ${entry.b.count} Tab stops${entry.b.looped ? ', loops' : ''}; no focus indicator: ${entry.b.noIndicator.join(' / ') || 'none'}; covered: ${entry.b.covered.join(' / ') || 'none'}${entry.b.leftDialog ? '; LEFT THE DIALOG' : ''}`);
  console.log(`  c ${badWidths.length ? `ISSUES ${JSON.stringify(badWidths.map((x) => ({ w: x.width, sw: x.scrollWidth, off: x.offscreenButtons })))}` : 'ok'} | e color-contrast ${contrastHits.join(',') || 'none'} | e other ${other.join(',') || 'none'}`);
  console.log(`  d html lang ${entry.d.htmlLangAfterSwitch} then ${entry.d.htmlLangBack}, title "${entry.d.titleInEnglish}", vi left in en ${entry.d.vietnameseLeftInEnglish.length}: ${JSON.stringify(entry.d.vietnameseLeftInEnglish.slice(0, 8))}`);
  console.log(`  h unnamed icon-only ${entry.h.unnamedIconOnly.length}, unlabeled fields ${JSON.stringify(entry.h.unlabeledFields)}, dialogs ${JSON.stringify(entry.h.dialogs)}, chips without words ${entry.h.chipsWithoutWords.length}`);
  save();
}

// ---- Contrast pairs (A11Y-01f), as a-a11y-01.mjs ---------------------------------------------------------------
const measure = (page, items) => page.evaluate((items) => {
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (css) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = css; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (top, under) => { const a = top[3]; return [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)).concat(1); };
  const bgOf = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3] > 0) layers.push(c); if (c[3] >= 1) break; }
    let base = rgba(getComputedStyle(document.body).backgroundColor);
    for (const l of layers.reverse()) base = over(l, base);
    return base;
  };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100; };
  const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  return items.map(({ label, selector, kind, prop }) => {
    const el = [...document.querySelectorAll(selector)].find((e) => e.getClientRects().length);
    if (!el) return { label, selector, found: false };
    const cs = getComputedStyle(el);
    const bg = bgOf(kind === 'text' ? el : el.parentElement ?? el);
    const fg = over(rgba(kind === 'text' ? cs.color : cs[prop]), bgOf(el));
    const size = parseFloat(cs.fontSize);
    const large = size >= 24 || (Number(cs.fontWeight) >= 700 && size >= 18.66);
    const required = kind === 'text' ? (large ? 3 : 4.5) : 3;
    const r = ratio(fg, bg);
    return { label, selector, found: true, kind, prop: kind === 'text' ? 'color' : prop, fg: hex(fg), bg: hex(bg), ratio: r, required, pass: r >= required, text: (el.innerText ?? '').trim().slice(0, 40) };
  });
}, items);
async function contrast(page, where_, items) {
  for (const theme of ['light', 'dark']) {
    await setTheme(page, theme);
    const rows = await measure(page, items);
    for (const r of rows) results.contrast.push({ where: where_, theme, ...r });
    console.log(`  f ${where_} ${theme}: ${rows.map((r) => (r.found ? `${r.label} ${r.ratio}${r.pass ? '' : ` < ${r.required} FAIL`}` : `${r.label} not found`)).join(' | ')}`);
  }
  await setTheme(page, 'light');
  save();
}
async function focusRing(page, where_, selector) {
  for (const theme of ['light', 'dark']) {
    await setTheme(page, theme);
    await page.focus(selector).catch(() => {});
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    const ring = await page.evaluate(() => {
      const e = document.activeElement; const cs = getComputedStyle(e);
      return { focus: e.dataset.test || e.id || e.tagName, outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`, boxShadow: cs.boxShadow, focusVisible: e.matches(':focus-visible') };
    });
    const [m] = await measure(page, [{ label: 'focus ring', selector: ':focus-visible', kind: 'border', prop: ring.outline.startsWith('none') ? 'borderColor' : 'outlineColor' }]);
    results.contrast.push({ where: where_, theme, ...m, ring });
    console.log(`  f ${where_} ${theme}: focus ring on ${ring.focus} ${ring.outline} | ${ring.boxShadow} → ${m.ratio} (needs 3)`);
  }
  await setTheme(page, 'light');
}

async function step(label, fn) {
  try { await fn(); } catch (e) { check('A11Y-01 states', `${label} reached`, false, String(e.message ?? e).split('\n')[0]); }
}
async function pick(page, test, label) {
  const trigger = page.locator(`[data-test="${test}"]`);
  await trigger.click();
  const controls = await trigger.getAttribute('aria-controls');
  if (controls) await page.locator(`#${controls} [role="option"]`, { hasText: label }).first().click();
  else await trigger.selectOption({ label }).catch(async () => trigger.selectOption({ index: 1 }));
  await settle(page, 300);
}

// ---- Test data -------------------------------------------------------------------------------------------------
const course = (c) => ({ kind: 'course', courseCode: c });
const PLAN = { name: 'A11Y-01 plan', programCode: 'APCS', cohortYear: 2024, terms: [{ term: { year: 2026, number: 1 }, placements: ['CS160', 'CS163', 'CS201', 'CS202', 'MTH251', 'PH211'].map(course) }] };
const T_A = { rows: [
  { courseCode: 'CS160', courseName: 'Nhập môn Tin học', credits: 4, result: 'graded', grade: 8.5, term: { year: 2024, number: 1 } },
  { courseCode: 'CM102', courseName: 'Tư duy độc lập', credits: 4, result: 'graded', grade: 7.5, term: { year: 2024, number: 1 } },
  { courseCode: 'MTH251', courseName: 'Vi tích phân I', credits: 4, result: 'graded', grade: 7.0, term: { year: 2024, number: 1 } },
] };
const T_B = { rows: [
  { courseCode: 'PH211', courseName: 'Vật lý đại cương I', credits: 4, result: 'graded', grade: 6.5, term: { year: 2024, number: 1 } },
  { courseCode: 'CS163', courseName: 'Cấu trúc dữ liệu', credits: 4, result: 'graded', grade: 8.0, term: { year: 2024, number: 2 } },
] };
const PASTE_BAD = 'Học kỳ\tMã MH\tTên học phần\tTín chỉ\tĐiểm\n2024-1\tcs160\tNhập môn Tin học\t4\t8,5\nHK2 2024-2025\tCS163\tCấu trúc dữ liệu\t4\t8.0\n2024-2\tBAA00030\tGDQP-AN\t4\tĐ\n2024-2\tbad_code!\tBroken\t4\t8.0\n2024-2\tCS201\tLập trình hệ thống\t4\t11.5';
const PASTE_OK = PASTE_BAD.split('\n').slice(0, 4).join('\n');
const HEADER = 'code,name_vi,name_en,credits,theory_periods,lab_periods,exercise_periods,project_periods';
const CSV_BAD = `${HEADER}\nZZA11Y01,Học phần thử A11Y,,3,,,,\nzz.bad,Học phần sai mã,,3,,,,\nZZA11Y02,,,0,,,,\n`;
const CSV_OK = `${HEADER}\nZZA11Y01,Học phần thử A11Y,,3,45,,,\n`;
const csvFile = (name, text) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(text, 'utf8') });

// =================================================================================================================
const browser = await launch();
log(`axe-core ${AXE_VERSION}; screenshots in ${SHOTS}`);
let token = null;
let planId = null;
try {
  {
    await sleep(7000);
    const up = await quiet('POST', '/auth/sign-up', null, { email: STUDENT, password: PASSWORD, displayName: 'Test Student', acceptedTerms: true });
    token = up.status === 201 ? up.json.token : await apiSignIn(STUDENT);
    check('setup', `${STUDENT} signed up (201) or exists`, up.status === 201 || !!token, up.status);
    const ob = await quiet('PUT', '/users/me/onboarding', token, { program: 'APCS', cohort: 2024, targetGraduationTerm: null, creditsPerTerm: null, internshipTerm: null, finished: true });
    check('setup', 'onboarded to APCS 2024 (200)', ob.status === 200, ob.status);
  }

  // ---- The student: transcript, notifications, planner, share dialog ------------------------------------------
  const page = await newPage(browser);
  await signIn(page, STUDENT);

  await step('transcript, empty', async () => {
    await page.goto(`${BASE}/transcript`, { waitUntil: 'networkidle' }); await settle(page);
    await capture(page, 'transcript-empty');
  });
  await step('transcript, a row to fix', async () => {
    await page.click('#add-row'); await settle(page, 300);
    await capture(page, 'transcript-row-to-fix');
    await contrast(page, 'transcript row', [
      { label: 'field border (row input)', selector: 'main table input', kind: 'border', prop: 'borderTopColor' },
    ]);
    await focusRing(page, 'transcript', '#add-row');
  });
  await step('transcript, the paste dialog with line errors', async () => {
    await page.reload({ waitUntil: 'networkidle' }); await settle(page);
    await page.click('[data-test="open-paste"]'); await settle(page, 300);
    await page.fill('[data-test="paste-input"]', PASTE_BAD); await settle(page, 400);
    await capture(page, 'transcript-paste-errors', { errors: await page.locator('[data-test="paste-error"]').count() });
    await contrast(page, 'paste dialog', [
      { label: 'paste box border', selector: '[data-test="paste-input"]', kind: 'border', prop: 'borderTopColor' },
      { label: 'line error text', selector: '[data-test="paste-error"]', kind: 'text' },
    ]);
    await page.click('[data-test="paste-cancel"]'); await settle(page, 300);
  });
  await step('transcript, the review after a paste (change summary)', async () => {
    await quiet('PUT', '/users/me/transcript', token, T_A);
    await page.reload({ waitUntil: 'networkidle' }); await settle(page);
    await capture(page, 'transcript-saved');
    await page.click('[data-test="open-paste"]'); await settle(page, 300);
    await page.fill('[data-test="paste-input"]', PASTE_OK); await settle(page, 400);
    await page.click('[data-test="paste-replace"]'); await settle(page, 400);
    await capture(page, 'transcript-review-diff', { diff: (await page.locator('[data-test="diff-summary"]').innerText().catch(() => '')).trim().slice(0, 120) });
    await page.click('[data-test="cancel-edits"]').catch(() => {}); await settle(page, 300);
  });

  await step('notifications, unread', async () => {
    await quiet('PUT', '/users/me/transcript', token, T_B);
    await quiet('PUT', '/users/me/transcript', token, T_A);
    await page.goto(`${BASE}/notifications`, { waitUntil: 'networkidle' }); await settle(page);
    await capture(page, 'notifications-unread', { items: await page.locator('[data-test="notification"]').count() });
    await contrast(page, 'notifications', [
      { label: 'unread badge', selector: '[data-test="unread-badge"]', kind: 'text' },
      { label: 'mark-read button', selector: '[data-test="mark-read"]', kind: 'text' },
    ]);
  });
  await step('notifications, all read', async () => {
    await page.click('[data-test="read-all"]'); await settle(page);
    await capture(page, 'notifications-all-read');
  });

  await step('planner, the plan list', async () => {
    const p = await quiet('POST', '/plans', token, PLAN);
    planId = p.json?.id;
    check('setup', 'plan "A11Y-01 plan" (201), 24 credits in 2026 term 1', p.status === 201, p.status);
    await page.goto(`${BASE}/plans/all`, { waitUntil: 'networkidle' }); await settle(page);
    await capture(page, 'plan-list');
  });
  await step('planner, the board with a load flag', async () => {
    await page.goto(`${BASE}/plans/${planId}`, { waitUntil: 'networkidle' }); await settle(page, 800);
    await capture(page, 'plan-board-issues');
    await contrast(page, 'planner board', [
      { label: 'save chip', selector: '[data-test="save-state"]', kind: 'text' },
      { label: 'load text', selector: '[data-test="load"]', kind: 'text' },
      { label: 'issue text', selector: '[data-test="issue-text"]', kind: 'text' },
      { label: 'search box border', selector: '#course-search', kind: 'border', prop: 'borderTopColor' },
    ]);
    await focusRing(page, 'planner board', '[data-test="tile-CS160"]');
  });
  await step('planner, a tile lifted from the keyboard', async () => {
    await page.focus('[data-test="tile-CS160"]');
    await page.keyboard.press('Space'); await settle(page, 600);
    const lifted = await page.evaluate(() => document.querySelector('[data-test="tile-CS160"]')?.className ?? '');
    const announcer = (await page.locator('[data-test="announcer"]').innerText().catch(() => '')).trim();
    check('A11Y-01 states', 'Space lifts CS160 (class lifted) and the announcer says so', lifted.includes('lifted') && announcer.length > 0, `${lifted} | ${announcer}`);
    const entry = { url: where(page), notes: { lifted, announcer } };
    entry.h = await namesAndRoles(page);
    entry.e = await axe(page);
    results.states['plan-board-lifted'] = entry;
    console.log(`  lifted: announcer "${announcer}"; e ${Object.entries(entry.e).flatMap(([k, v]) => v.map((x) => `${k}:${x.id}`)).join(',') || 'none'}`);
    await page.keyboard.press('Escape'); await settle(page, 400);
    save();
  });
  await step('planner, the delete-plan dialog', async () => {
    await page.goto(`${BASE}/plans/all`, { waitUntil: 'networkidle' }); await settle(page);
    await page.locator('[data-test="delete"]:visible').first().click(); await settle(page, 300);
    await capture(page, 'plan-delete-dialog');
    await page.keyboard.press('Escape'); await settle(page, 300);
    await page.goto(`${BASE}/plans/${planId}`, { waitUntil: 'networkidle' }); await settle(page, 800);
  });
  await step('sharing, the share dialog before a link', async () => {
    await page.click('[data-test="share-plan"]'); await settle(page, 500);
    await capture(page, 'share-dialog-new');
  });
  await step('sharing, the transcript-checks warning', async () => {
    await page.check('[data-test="share-show-transcript-checks"]'); await settle(page, 300);
    await capture(page, 'share-dialog-warning', { warning: (await page.locator('[data-test="transcript-checks-warning"]').innerText().catch(() => '')).trim().slice(0, 100) });
    await contrast(page, 'share dialog', [
      { label: 'warning text', selector: '[data-test="transcript-checks-warning"]', kind: 'text' },
      { label: 'checkbox border', selector: '[data-test="share-show-name"]', kind: 'border', prop: 'borderTopColor' },
    ]);
    await page.uncheck('[data-test="share-show-transcript-checks"]'); await settle(page, 300);
  });
  await step('sharing, the share dialog with a link', async () => {
    await page.click('[data-test="create-share-link"]'); await settle(page, 600);
    await capture(page, 'share-dialog-active');
    await page.click('[data-test="close-share-dialog"]').catch(() => page.keyboard.press('Escape')); await settle(page, 300);
  });
  await page.context().close();

  // ---- The public shared plan, signed out ------------------------------------------------------------------------
  await step('sharing, the public page signed out, then not shared', async () => {
    const share = await quiet('GET', `/plans/${planId}/share`, token);
    const t = share.json?.share?.token;
    check('setup', 'the plan has a share link', !!t);
    const pub = await newPage(browser);
    await pub.goto(`${BASE}/shared/${t}`, { waitUntil: 'networkidle' }); await settle(pub, 600);
    await capture(pub, 'shared-plan-public', { robots: await pub.locator('meta[name="robots"]').getAttribute('content').catch(() => null) });
    await contrast(pub, 'shared plan', [
      { label: 'read-only banner', selector: '[data-test="readonly-banner"]', kind: 'text' },
      { label: 'term load', selector: '[data-test="term-load"]', kind: 'text' },
      { label: 'privacy footer', selector: '[data-test="privacy-footer"]', kind: 'text' },
    ]);
    await focusRing(pub, 'shared plan', '[data-test="print-pdf"]');
    await pub.emulateMedia({ media: 'print' });
    const printAxe = {};
    if (!(await pub.evaluate(() => typeof window.axe === 'object'))) await pub.evaluate(AXE_SOURCE);
    printAxe.violations = await pub.evaluate(async (tags) => (await window.axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })).violations.map((v) => ({ id: v.id, nodes: v.nodes.length })), AXE_TAGS);
    printAxe.buttonsShown = await pub.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.getClientRects().length).map((b) => b.innerText.trim()));
    results.states['shared-plan-print'] = { notes: printAxe };
    console.log(`  print: axe ${JSON.stringify(printAxe.violations)}; buttons shown ${JSON.stringify(printAxe.buttonsShown)}`);
    await pub.emulateMedia({ media: 'screen' });
    const stop = await quiet('DELETE', `/plans/${planId}/share`, token);
    check('setup', 'sharing stopped (204)', stop.status === 204, stop.status);
    await pub.reload({ waitUntil: 'networkidle' }); await settle(pub, 600);
    await capture(pub, 'shared-not-shared');
    await pub.context().close();
  });

  // ---- /admin/calendar as A1 ----------------------------------------------------------------------------------
  await step('admin calendar', async () => {
    const a = await newPage(browser);
    await signIn(a, EMAIL.A1);
    await a.goto(`${BASE}/admin/calendar`, { waitUntil: 'networkidle' }); await settle(a, 600);
    if (await a.locator('[data-test="admin-program"]').count()) await pick(a, 'admin-program', 'APCS');
    await capture(a, 'admin-calendar-list', { events: await a.locator('[data-test="event-row"]').count() });
    await contrast(a, 'admin calendar', [
      { label: 'event kind chip', selector: '[data-test="event-kind"]', kind: 'text' },
      { label: 'event dates', selector: '[data-test="event-dates"]', kind: 'text' },
    ]);
    await focusRing(a, 'admin calendar', '[data-test="add-event"]');
    await a.click('[data-test="add-event"]'); await settle(a, 400);
    await capture(a, 'admin-calendar-event-dialog');
    await a.keyboard.press('Escape'); await settle(a, 300);
    await a.context().close();
  });

  // ---- /admin/import as A3 (catalog) and A1 (group links) --------------------------------------------------------
  await step('admin import, catalog', async () => {
    const a = await newPage(browser);
    await signIn(a, EMAIL.A3);
    await a.goto(`${BASE}/admin/import`, { waitUntil: 'networkidle' }); await settle(a, 600);
    await capture(a, 'admin-import-empty');
    await a.setInputFiles('[data-test="import-file"]', csvFile('a11y-bad.csv', CSV_BAD)); await settle(a, 400);
    if (await a.locator('[data-test="import-preview"]').isEnabled().catch(() => false)) { await a.click('[data-test="import-preview"]'); await settle(a, 800); }
    await capture(a, 'admin-import-errors', { errors: await a.locator('[data-test="import-error"]').count() });
    await contrast(a, 'admin import', [
      { label: 'error text', selector: '[data-test="import-error"]', kind: 'text' },
      { label: 'template header', selector: '[data-test="import-header"]', kind: 'text' },
    ]);
    await a.setInputFiles('[data-test="import-file"]', csvFile('a11y-ok.csv', CSV_OK)); await settle(a, 400);
    if (await a.locator('[data-test="import-preview"]').isEnabled().catch(() => false)) { await a.click('[data-test="import-preview"]'); await settle(a, 800); }
    await capture(a, 'admin-import-preview', { rows: await a.locator('[data-test="import-row"]').count() });
    await a.click('[data-test="import-cancel"]').catch(() => {}); await settle(a, 300);
    await focusRing(a, 'admin import', '[data-test="import-file"]');
    await a.context().close();
  });
  await step('admin import, group links', async () => {
    const a = await newPage(browser);
    await signIn(a, EMAIL.A1);
    await a.goto(`${BASE}/admin/import`, { waitUntil: 'networkidle' }); await settle(a, 600);
    await capture(a, 'admin-import-links');
    await a.context().close();
  });
} finally {
  const a3t = await apiSignIn(EMAIL.A3);
  const zz = await quiet('GET', '/courses/ZZA11Y01', a3t);
  check('clean-up', 'ZZA11Y01 was never saved (404): only previews ran', zz.status === 404, zz.status);
  if (token) {
    if (planId) await quiet('DELETE', `/plans/${planId}`, token);
    const del = await quiet('DELETE', '/users/me', token, { password: PASSWORD });
    check('clean-up', `${STUDENT} deletion requested (202)`, del.status === 202, del.status);
  }
  results.finishedAt = new Date().toISOString();
  save();
  log(failureCount() ? `${failureCount()} FAIL(S)` : 'All checks ok');
  await browser.close();
}
