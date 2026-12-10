// B3 run of 10 Dec 2026 on staging: the plan-check rules that changed in v0.12.0, through the API. Node 22:
//   node docs/test/evidence/b3/a-plan-check.mjs
// term minimum 9 / 8 (#474, #477), CS468/CS469/CS404 earliest terms and CS470 right after CS469 (#449, #454),
// 140 credits at graduation-project registration (#471), current term (#484). Synthetic accounts b3-s10 and b3-s11 only.
// Each probe is its own plan named "B3 …", deleted at the end. Prints statuses and issues, never a token or a password.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { EVIDENCE } from '../b2/b-lib.mjs';
import { account, call, check, failureCount, log } from '../b2/c-lib.mjs';

const FIXTURE = JSON.parse(readFileSync(path.join(EVIDENCE, 'perf-01-plan.json'), 'utf8'));
const NOT_TOWARD_TOTAL = ['BAA00021', 'BAA00022', 'BAA00030'];
const NO_CREDIT_UNTIL_CS470 = 'CS469';

const t = (key) => { const [year, number] = key.split('-').map(Number); return { year, number }; };
const board = (terms) => Object.entries(terms).map(([key, codes]) => ({ term: t(key), placements: codes.map((courseCode) => ({ kind: 'course', courseCode })) }));
const termOf = (i) => (i.term ? `${i.term.year}-${i.term.number}` : 'plan');

function coursesOf(node, out = new Map()) {
  if (Array.isArray(node)) node.forEach((x) => coursesOf(x, out));
  else if (node && typeof node === 'object') {
    if (typeof node.code === 'string' && typeof node.credits === 'number') out.set(node.code, node.credits);
    Object.values(node).forEach((v) => coursesOf(v, out));
  }
  return out;
}

async function probe(token, name, terms, program = { programCode: 'APCS', cohortYear: 2024 }) {
  const made = await call('POST', '/plans', { token, quiet: true, body: { name, ...program, terms } });
  if (made.status !== 201) { log(`${name}: POST /plans → ${made.status} ${made.text}`); return { id: null, issues: [] }; }
  const r = await call('GET', `/plans/${made.json.id}/issues`, { token, quiet: true });
  const issues = r.json.issues.filter((i) => i.code !== 'offering_terms_not_recorded');
  log(`${name}: ${issues.length} issues besides offering_terms_not_recorded`);
  for (const i of issues) log(`  ${termOf(i)} ${i.courseCode ?? '-'} ${i.code} credits=${i.credits} limit=${i.limit} required=${i.requiredTerm ? termOf({ term: i.requiredTerm }) : '-'} | ${i.citation} | ${i.message}`);
  return { id: made.json.id, issues };
}

const has = (issues, code, where = {}) => issues.filter((i) => i.code === code && Object.entries(where).every(([k, v]) => (k === 'term' ? termOf(i) === v : i[k] === v)));

const s10 = await account('b3-s10@example.com');
const token = s10.token;
log(`b3-s10 ${s10.created ? 'signed up' : 'existed'}; onboarded to APCS 2024`);
const transcript = await call('GET', '/users/me/transcript', { token, quiet: true });
check('setup', 'b3-s10 has no transcript row', (transcript.json.rows ?? transcript.json.entries ?? []).length === 0, (transcript.json.rows ?? transcript.json.entries ?? []).length);
const credits = coursesOf((await call('GET', '/programs/APCS/curricula/2024', { token, quiet: true })).json);
const used = new Set();
const pick = (total) => {
  const pool = [...credits].filter(([code]) => !['CS468', 'CS469', 'CS470', 'CS404', ...NOT_TOWARD_TOTAL].includes(code) && !used.has(code));
  for (const [a, ca] of pool) {
    if (ca === total) return [a];
    for (const [b, cb] of pool) {
      if (b <= a) continue;
      if (ca + cb === total) return [a, b];
      for (const [c, cc] of pool) if (c > b && ca + cb + cc === total) return [a, b, c];
    }
  }
  throw new Error(`no courses add up to ${total}`);
};
const pickFresh = (total) => { const c = pick(total); c.forEach((x) => used.add(x)); return c; };

for (const p of (await call('GET', '/plans', { token, quiet: true })).json.plans.filter((p) => p.name.startsWith('B3 '))) await call('DELETE', `/plans/${p.id}`, { token, quiet: true });

const nine = pickFresh(9);
const pastNine = pickFresh(9);
const eight = pickFresh(8);
log(`courses: 9 credits = ${nine} and ${pastNine}, 8 credits = ${eight}`);
const min = await probe(token, 'B3 term minimum', board({ '2025-3': pastNine, '2026-2': nine, '2027-1': eight, '2027-2': pickFresh(8).concat(pickFresh(8)) }));
check('#474 term minimum', 'APCS 2024, 2026–2027 term 2 with 9 credits: no load_below_minimum', has(min.issues, 'load_below_minimum', { term: '2026-2' }).length === 0);
const below8 = has(min.issues, 'load_below_minimum', { term: '2027-1' });
check('#474 term minimum', 'APCS 2024, 2027–2028 term 1 with 8 credits: load_below_minimum, limit 9, letter 1856 cited', below8.length === 1 && below8[0].limit === 9 && below8[0].credits === 8 && /1856/.test(below8[0].citation), below8.map((i) => ({ limit: i.limit, credits: i.credits, citation: i.citation })));
const before = has(min.issues, 'load_below_minimum', { term: '2025-3' });
check('#474 term minimum', 'a 2025–2026 term with 9 credits keeps the minimum of 10', before.length === 1 && before[0].limit === 10, before.map((i) => ({ limit: i.limit, citation: i.citation })));
check('#484 current term', '2025–2026 term 3 (before the current 2026–2027 term 1), no transcript: past_term_no_attempt', has(min.issues, 'past_term_no_attempt', { term: '2025-3' }).length === pastNine.length);
check('#484 current term', '2026–2027 term 2 is not past: no past_term_no_attempt', has(min.issues, 'past_term_no_attempt', { term: '2026-2' }).length === 0);

const order = await probe(token, 'B3 capstone order', board({ '2027-2': ['CS469'], '2028-1': ['CS470'] }));
const gap = has(order.issues, 'not_directly_after', { courseCode: 'CS470' });
check('#454 CS470 after CS469', 'CS469 2027–2028 term 2, CS470 2028–2029 term 1: CS470 not_directly_after, required 2027–2028 term 3', gap.length === 1 && gap[0].afterCourseCode === 'CS469' && termOf({ term: gap[0].requiredTerm }) === '2027-3', gap);
check('#454 earliest term', 'CS469 in year 4 term 2 (2027–2028 term 2): no before_earliest_term', has(order.issues, 'before_earliest_term').length === 0);
const next = await probe(token, 'B3 capstone order ok', board({ '2027-2': ['CS469'], '2027-3': ['CS470'] }));
check('#454 CS470 after CS469', 'CS470 in the term right after CS469: no not_directly_after', has(next.issues, 'not_directly_after').length === 0);
const swapped = await probe(token, 'B3 capstone before', board({ '2027-3': ['CS470'], '2028-1': ['CS469'] }));
check('#454 CS470 after CS469', 'CS470 the term before CS469: CS470 is flagged', swapped.issues.some((i) => i.courseCode === 'CS470' && i.kind === 'violation'), swapped.issues.filter((i) => i.courseCode === 'CS470').map((i) => i.code));

const early = await probe(token, 'B3 earliest', board({ '2026-2': ['CS404'], '2027-1': ['CS468', 'CS469'] }));
for (const [code, required] of [['CS404', '2026-3'], ['CS468', '2027-2'], ['CS469', '2027-2']]) {
  const e = has(early.issues, 'before_earliest_term', { courseCode: code });
  check('#454 earliest term', `${code} before ${required}: before_earliest_term, required ${required}`, e.length === 1 && termOf({ term: e[0].requiredTerm }) === required, e.map((i) => termOf({ term: i.requiredTerm })));
}

const towardTotalBy = (terms, lastKey) => terms
  .filter((bt) => `${bt.term.year}-${bt.term.number}` <= lastKey)
  .flatMap((bt) => bt.placements.map((p) => p.courseCode))
  .filter((code) => code && !NOT_TOWARD_TOTAL.includes(code) && code !== NO_CREDIT_UNTIL_CS470)
  .reduce((sum, code) => sum + (credits.get(code) ?? 0), 0);
const fixtureTerms = FIXTURE.terms.map((bt) => ({ term: bt.term, placements: bt.placements.filter((p) => p.kind === 'course') }));
const own469 = towardTotalBy(fixtureTerms, '2028-2');
const own470 = towardTotalBy(fixtureTerms, '2028-3');
const reg = await probe(token, 'B3 140 credits', fixtureTerms);
const r469 = has(reg.issues, 'registration_credits_below_minimum', { courseCode: 'CS469' });
const r470 = has(reg.issues, 'registration_credits_below_minimum', { courseCode: 'CS470' });
check('#471 140 credits', `PERF-01 board, CS469 in 2029–2030 term 1: below 140 with my own count of ${own469} (finished by 2028–2029 term 2, without BAA00021/22/30)`, r469.length === 1 && r469[0].limit === 140 && r469[0].credits === own469, r469.map((i) => i.credits));
check('#471 140 credits', `same board, CS470 in 2029–2030 term 2: below 140 with my own count of ${own470} (finished by 2028–2029 term 3; CS469 earns none)`, r470.length === 1 && r470[0].limit === 140 && r470[0].credits === own470, r470.map((i) => i.credits));
const later = fixtureTerms.map((bt) => ({ term: bt.term, placements: bt.placements.filter((p) => !['CS469', 'CS470'].includes(p.courseCode)) }));
later.push({ term: t('2030-2'), placements: [{ kind: 'course', courseCode: 'CS469' }] }, { term: t('2030-3'), placements: [{ kind: 'course', courseCode: 'CS470' }] });
const own469late = towardTotalBy(later, '2030-0');
const regOk = await probe(token, 'B3 140 credits met', later);
check('#471 140 credits', `CS469 moved to 2030–2031 term 2 (my count ${own469late} ≥ 140): no registration_credits_below_minimum`, own469late >= 140 && has(regOk.issues, 'registration_credits_below_minimum').length === 0, { own469late, issues: has(regOk.issues, 'registration_credits_below_minimum').map((i) => `${i.courseCode} ${i.credits}`) });

const programs = (await call('GET', '/programs', { token, quiet: true })).json;
const clc = (programs.programs ?? programs).filter((p) => p.trainingType === 'high_quality');
log(`CLC programs on staging: ${JSON.stringify(clc.map((p) => ({ code: p.code, cohorts: p.cohorts ?? p.cohortYears })))}`);

for (const p of (await call('GET', '/plans', { token, quiet: true })).json.plans.filter((p) => p.name.startsWith('B3 '))) await call('DELETE', `/plans/${p.id}`, { token, quiet: true });
log(failureCount() ? `${failureCount()} FAIL(S)` : 'All checks ok');
