// PA5 manual test run, API part (#359). Runs every API case of report/assignments/PA5/TestCases.tex on staging and
// writes one line per case to a-pa5-api-results.json (id, status, actual). Synthetic @example.com accounts only;
// tokens, share tokens and the password never reach the output (c-lib.mjs redacts them).
// Usage: RUN=r1 node docs/test/evidence/pa5/a-pa5-api.mjs > docs/test/evidence/pa5/a-pa5-api-output.txt
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { call, account, signInApi, deleteAccount, authSlot, vnDate, secret, ID, PROGRAM } from '../b2/c-lib.mjs';
import { PASSWORD } from '../b2/b-lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const RUN = process.env.RUN || 'r1';
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const mail = (who) => `pa5-${RUN}-${who}@example.com`;
const APCS2099 = 'c11cd85d-6ab8-4902-8146-eba313b46b05';
const KHMT2025 = 'f7622c13-3e5b-4d6c-95b0-17308c767846';
const APCS2024 = '4a941965-834b-4d5a-a9c3-91a0607c3cbc';
const ADMIN = { A1: 'b2-a1@example.com', A2: 'b2-a2@example.com', A3: 'b2-a3@example.com', A4: 'b2-a4@example.com' };

const results = [];
function record(id, ok, actual) {
  results.push({ id, status: ok ? 'Passed' : 'Failed', actual, at: new Date().toISOString() });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${id}: ${actual}`);
}
function save() {
  writeFileSync(path.join(here, `a-pa5-api-results-${RUN}.json`), JSON.stringify(results, null, 2));
}
const course = (code) => ({ kind: 'course', courseCode: code });
const term = (year, number, ...codes) => ({ term: { year, number }, placements: codes.map(course) });
const row = (courseCode, credits, result, grade, year, number) => ({ courseCode, courseName: `Học phần ${courseCode}`, credits, result, grade, term: { year, number } });
const hasKey = (obj, re) => JSON.stringify(obj ?? {}).match(re) !== null;
const tok = async (email) => (await signInApi(email)).token;
const groups2099 = async (t) => (await call('GET', '/programs/APCS/curricula/2099', { token: t, quiet: true })).json?.requirementGroups ?? [];

const sections = {
  async uc01() {
    let r = await (async () => { await authSlot(); return call('POST', '/auth/sign-up', { body: { email: mail('u01'), password: PASSWORD, displayName: 'PA5 Student U01', acceptedTerms: true } }); })();
    const days = r.json?.expiresAt ? Math.round((Date.parse(r.json.expiresAt) - Date.now()) / 86400_000) : null;
    record('TC-B0-AUTH-01a', r.status === 201 && !!r.json?.token && !/hash/i.test(r.text) && days === 7,
      `${r.status}; token returned; session ends in ${days} days; ${/hash/i.test(r.text) ? 'a hash key in the body' : 'no hash key in the body'}`);

    await authSlot();
    r = await call('POST', '/auth/sign-up', { body: { email: mail('u01c'), password: PASSWORD, displayName: 'PA5 Student', acceptedTerms: false } });
    await authSlot();
    const after = await call('POST', '/auth/sign-in', { body: { email: mail('u01c'), password: PASSWORD } });
    record('TC-B0-AUTH-01c', r.status === 400 && after.status === 401, `sign-up ${r.status} (${r.json?.message ?? ''}); sign-in afterwards ${after.status}: no account`);

    await authSlot();
    r = await call('POST', '/auth/sign-up', { body: { email: mail('u01').toUpperCase(), password: PASSWORD, displayName: 'PA5 Again', acceptedTerms: true } });
    record('TC-B0-AUTH-01j', r.status === 409, `${r.status} ${r.json?.code ?? ''} for the same email in capitals`);

    const t = await tok(mail('u01'));
    const zero = await call('PUT', '/users/me/onboarding', { token: t, body: { program: 'APCS', cohort: 2024, targetGraduationTerm: null, creditsPerTerm: 0, internshipTerm: null, finished: true } });
    const forty = await call('PUT', '/users/me/onboarding', { token: t, body: { program: 'APCS', cohort: 2024, targetGraduationTerm: null, creditsPerTerm: 40, internshipTerm: null, finished: true } });
    const back = await call('GET', '/users/me/onboarding', { token: t });
    record('TC-B1-USER-01g', zero.status === 400 && forty.status === 200 && back.json?.creditsPerTerm === 40,
      `0 → ${zero.status}; 40 → ${forty.status}; read back ${back.json?.creditsPerTerm}`);
  },

  async uc13() {
    const t0 = await tok(mail('u01'));
    await authSlot();
    let r = await call('POST', '/auth/sign-in', { body: { email: mail('u01'), password: PASSWORD } });
    record('TC-B0-AUTH-01k', r.status === 200 && !!r.json?.token && r.json.token !== t0, `${r.status}; a new token, different from the previous session's`);
    await authSlot();
    const wrong = await call('POST', '/auth/sign-in', { body: { email: mail('u01'), password: 'wrong password 123' } });
    record('TC-B0-AUTH-01m', wrong.status === 401 && /Invalid email or password/.test(wrong.text), `${wrong.status} "${wrong.json?.message}"`);
    await authSlot();
    const unknown = await call('POST', '/auth/sign-in', { body: { email: mail('never-registered'), password: PASSWORD } });
    record('TC-B0-AUTH-01n', unknown.status === 401 && unknown.text === wrong.text, `${unknown.status}; body ${unknown.text === wrong.text ? 'identical to' : 'differs from'} the wrong-password body`);
    const none = await call('GET', '/users/me');
    const fake = await call('GET', '/users/me', { token: 'made-up-token-pa5' });
    const ok = await call('GET', '/users/me', { token: r.json.token });
    record('TC-B0-SESS-01a', none.status === 401 && fake.status === 401 && ok.status === 200 && !/hash/i.test(ok.text),
      `no token ${none.status}; made-up token ${fake.status}; valid token ${ok.status} with the own profile, no hash key`);
  },

  async uc14() {
    await account(mail('u14'));
    const a = await tok(mail('u14'));
    const b = await tok(mail('u14'));
    let list = await call('GET', '/auth/sessions', { token: a });
    const sessions = list.json?.sessions ?? list.json ?? [];
    const current = sessions.filter((s) => s.current);
    record('TC-B0-SESS-01d', list.status === 200 && sessions.length >= 2 && current.length === 1,
      `${list.status}; ${sessions.length} sessions listed; ${current.length} marked current`);

    const bSessions = (await call('GET', '/auth/sessions', { token: b, quiet: true })).json;
    const bId = (bSessions?.sessions ?? bSessions).find((s) => s.current)?.id;
    const del = await call('DELETE', `/auth/sessions/${bId}`, { token: a });
    const bNow = await call('GET', '/users/me', { token: b });
    record('TC-B0-SESS-01f', del.status === 204 && bNow.status === 401, `revoke ${del.status}; the revoked token then gets ${bNow.status}`);

    const c = await tok(mail('u14'));
    const out = await call('POST', '/auth/sign-out', { token: c });
    const cNow = await call('GET', '/users/me', { token: c });
    const aNow = await call('GET', '/users/me', { token: a });
    record('TC-B0-SESS-01j', out.status === 204 && cNow.status === 401 && aNow.status === 200, `sign-out ${out.status}; that token ${cNow.status}; the other session still ${aNow.status}`);

    const before = await call('GET', '/users/me/audit', { token: a, quiet: true });
    const ch = await call('PUT', '/users/me/onboarding', { token: a, body: { program: 'APCS', cohort: 2025, targetGraduationTerm: null, creditsPerTerm: null, internshipTerm: null, finished: true } });
    const afterAudit = await call('GET', '/users/me/audit', { token: a, quiet: true });
    record('TC-B1-USER-01i', ch.status === 200 && before.json?.curriculumCode === 'APCS2024' && afterAudit.json?.curriculumCode === 'APCS2025',
      `onboarding ${ch.status}; audit curriculum ${before.json?.curriculumCode} → ${afterAudit.json?.curriculumCode}`);

    await call('PUT', '/users/me/transcript', { token: a, body: { rows: [row('CS160', 4, 'graded', 8.0, 2025, 1)] } });
    const exp = await call('GET', '/users/me/export', { token: a, quiet: true });
    const tables = Object.keys(exp.json?.tables ?? {});
    record('TC-B1-USER-01r', exp.status === 200 && tables.includes('transcript_rows') && !hasKey(exp.json, /password_hash/),
      `${exp.status}; ${tables.length} tables (${tables.join(', ')}); no password_hash`);

    const wrongDel = await call('DELETE', '/users/me', { token: a, body: { password: 'not the password 1' } });
    const still = await call('GET', '/users/me', { token: a });
    record('TC-B1-USER-01v', wrongDel.status === 403 && still.status === 200, `delete with a wrong password ${wrongDel.status}; account still answers ${still.status}`);

    const rowsBefore = (await call('GET', '/users/me/transcript', { token: a, quiet: true })).json?.rows?.length;
    const delOk = await deleteAccount(a);
    const purgeDays = delOk.json?.purgeAfter ? Math.round((Date.parse(delOk.json.purgeAfter) - Date.now()) / 86400_000) : null;
    const oldTok = await call('GET', '/users/me', { token: a });
    await authSlot();
    const back = await call('POST', '/auth/sign-in', { body: { email: mail('u14'), password: PASSWORD } });
    const rowsAfter = (await call('GET', '/users/me/transcript', { token: back.json?.token, quiet: true })).json?.rows?.length;
    record('TC-B1-USER-01w', delOk.status === 202 && oldTok.status === 401, `delete ${delOk.status}, purge in ${purgeDays ?? '?'} days (${JSON.stringify(delOk.json)}); the session gets ${oldTok.status}`);
    record('TC-B1-USER-01x', back.status === 200 && back.json?.accountRestored === true && rowsAfter === rowsBefore,
      `sign-in ${back.status}, accountRestored ${back.json?.accountRestored}; transcript rows ${rowsBefore} before, ${rowsAfter} after`);
  },

  async uc02() {
    const { token: t } = await account(mail('s02'));
    const A = { rows: [row('CS160', 4, 'graded', 8.5, 2024, 1), row('CM102', 4, 'graded', 7.5, 2024, 1), row('MTH251', 4, 'graded', 7.0, 2024, 1)] };
    const B = { rows: [row('PH211', 4, 'graded', 6.5, 2024, 1), row('CS163', 4, 'graded', 8.0, 2024, 2)] };
    const s1 = await call('PUT', '/users/me/transcript', { token: t, body: A, quiet: true });
    const s2 = await call('PUT', '/users/me/transcript', { token: t, body: B, quiet: true });
    let got = await call('GET', '/users/me/transcript', { token: t, quiet: true });
    const codes = (got.json?.rows ?? []).map((x) => x.courseCode).sort().join(',');
    record('TC-B2-TRN-02a', s1.status === 200 && s2.status === 200 && codes === 'CS163,PH211', `saves ${s1.status}, ${s2.status}; stored rows ${codes}`);

    const withUnknown = { rows: [...B.rows, row('ZZ999', 3, 'graded', 7.0, 2024, 2)] };
    const s3 = await call('PUT', '/users/me/transcript', { token: t, body: withUnknown, quiet: true });
    got = await call('GET', '/users/me/transcript', { token: t, quiet: true });
    record('TC-B2-TRN-02d', s3.status === 200 && (got.json?.rows ?? []).some((x) => x.courseCode === 'ZZ999'), `save ${s3.status}; ZZ999 ${(got.json?.rows ?? []).some((x) => x.courseCode === 'ZZ999') ? 'kept' : 'missing'} in the transcript`);

    const big = await call('PUT', '/users/me/transcript', { token: t, body: { rows: [...withUnknown.rows, row('CS201', 31, 'graded', 7.0, 2024, 2)] } });
    const again = await call('GET', '/users/me/transcript', { token: t, quiet: true });
    record('TC-B2-TRN-02g', big.status === 400 && again.json?.rows?.length === 3, `${big.status} ${big.json?.code ?? ''}; still ${again.json?.rows?.length} rows stored`);
  },

  async uc03() {
    const { token: t } = await account(mail('s03'));
    let a = (await call('GET', '/users/me/audit', { token: t, quiet: true })).json;
    record('TC-B1-ACAD-01a', a?.credits?.accumulated === 0 && a?.credits?.totalRequired === 163 && a?.gpa?.average === null && a?.graduation?.status !== 'graduated',
      `${a?.credits?.accumulated} of ${a?.credits?.totalRequired} credits; average ${a?.gpa?.average}; graduation ${a?.graduation?.status}`);
    const elective = a?.groups?.find((g) => g.name === 'Kiến thức Computer Science (A): tự chọn');
    const unmet = (a?.graduation?.unmet ?? []).find((u) => u.subjectId === elective?.id);
    record('TC-B1-ACAD-01d', elective?.met === false && !!unmet && !!unmet.citation,
      `group "${elective?.name}" met=${elective?.met}; graduation lists it as unmet: ${unmet ? `"${unmet.description}" (${unmet.citation})` : 'no'}`);

    await call('PUT', '/users/me/transcript', { token: t, body: { rows: [row('CS160', 4, 'graded', 7.0, 2024, 1), row('CS163', 4, 'graded', 8.0, 2024, 2)] }, quiet: true });
    a = (await call('GET', '/users/me/audit', { token: t, quiet: true })).json;
    record('TC-B1-ACAD-01b', a?.credits?.accumulated === 8 && a?.gpa?.average === 7.5, `${a?.credits?.accumulated} credits; average ${a?.gpa?.average}`);

    const other = await tok(mail('s02'));
    const o = (await call('GET', '/users/me/audit', { token: other, quiet: true })).json;
    const passed = (x) => (x?.groups ?? []).flatMap((g) => g.courses).filter((c) => c.status === 'passed').map((c) => c.code).sort().join(',');
    record('TC-B1-ACAD-02e', passed(a) === 'CS160,CS163' && passed(o) === 'CS163,PH211' && !(o?.unmatchedCourses ?? []).some((c) => c.code === 'CS160'),
      `S03 passed: ${passed(a)}; S02 passed: ${passed(o)}; neither shows the other's rows`);
    const um = (o?.unmatchedCourses ?? []).map((c) => c.code ?? c.courseCode);
    const inGroup = (o?.groups ?? []).some((g) => g.courses.some((c) => c.code === 'ZZ999'));
    record('TC-B1-ACAD-02f', um.includes('ZZ999') && (o?.warnings ?? []).length > 0 && !inGroup,
      `unmatched: ${um.join(',')}; warnings: ${JSON.stringify(o?.warnings)}; counted in a group: ${inGroup}`);
  },

  async uc19() {
    const { token: t } = await account(mail('s19'));
    const plan = (await call('POST', '/plans', { token: t, body: { name: 'PA5 loads', programCode: 'APCS', cohortYear: 2024 }, quiet: true })).json;
    const board = { terms: [term(2027, 1, 'CS469', 'CS160'), term(2027, 2, 'CS468'), term(2028, 1, 'BAA00003', 'CS201', 'CS202', 'CS250', 'CS300', 'CS323'), term(2028, 2, 'BAA00004', 'CS163', 'CS333', 'CS486', 'ECE341', 'MTH251')] };
    const iss = (await call('POST', `/plans/${plan.id}/issues`, { token: t, body: board, quiet: true })).json;
    const loads = (iss?.terms ?? []).map((x) => `${x.term.year}/${x.term.number}: ${x.credits}`).join('; ');
    const flagged = (y, n) => (iss?.issues ?? []).filter((i) => i.term?.year === y && i.term?.number === n && /^load_/.test(i.code)).map((i) => `${i.code} (${i.citation})`);
    const f = [flagged(2027, 1), flagged(2027, 2), flagged(2028, 1), flagged(2028, 2)];
    record('TC-B1-ACAD-01e', f[0].length === 1 && /below/.test(f[0][0]) && f[1].length === 0 && f[2].length === 0 && f[3].length === 1 && /above/.test(f[3][0]),
      `loads ${loads}; 9 → ${f[0].join(',') || 'clean'}; 10 → ${f[1].join(',') || 'clean'}; 22 → ${f[2].join(',') || 'clean'}; 23 → ${f[3].join(',') || 'clean'}`);

    const before = await call('POST', `/plans/${plan.id}/issues`, { token: t, body: { terms: [term(2027, 1, 'CS470', 'CS160', 'CS163'), term(2027, 2, 'CS469', 'CS201', 'CS202')] }, quiet: true });
    const v = (before.json?.issues ?? []).filter((i) => i.code === 'prerequisite_not_met');
    const fixed = await call('POST', `/plans/${plan.id}/issues`, { token: t, body: { terms: [term(2027, 1, 'CS469', 'CS160', 'CS163'), term(2027, 2, 'CS470', 'CS201', 'CS202')] }, quiet: true });
    const v2 = (fixed.json?.issues ?? []).filter((i) => i.code === 'prerequisite_not_met');
    record('TC-B2-PLAN-01c', v.length === 1 && v[0].kind === 'violation' && v[0].courseCode === 'CS470' && v2.length === 0,
      `CS470 before CS469: ${v.map((i) => `${i.kind} "${i.message}" (${i.citation})`).join('; ')}; after moving back: ${v2.length} prerequisite issues`);

    await call('PUT', '/users/me/transcript', { token: t, body: { rows: [row('CS201', 4, 'graded', 5.0, 2024, 1), row('CS202', 4, 'graded', 4.9, 2024, 1), row('CS250', 4, 'pass', null, 2024, 1), row('CS300', 4, 'fail', null, 2024, 1), row('CS323', 4, 'exempt', null, 2024, 1), row('CS333', 4, 'in_progress', null, 2025, 1)] }, quiet: true });
    let a = (await call('GET', '/users/me/audit', { token: t, quiet: true })).json;
    const st = (code) => (a?.groups ?? []).flatMap((g) => g.courses).find((c) => c.code === code)?.status;
    const want = { CS201: 'passed', CS202: 'failed', CS250: 'passed', CS300: 'failed', CS333: 'in_progress' };
    const got = Object.fromEntries(['CS201', 'CS202', 'CS250', 'CS300', 'CS323', 'CS333'].map((c) => [c, st(c)]));
    record('TC-B1-ACAD-02a', Object.entries(want).every(([k, w]) => got[k] === w), `statuses ${JSON.stringify(got)}; accumulated ${a?.credits?.accumulated}, in progress ${a?.credits?.inProgressTowardTotal}`);

    await call('PUT', '/users/me/transcript', { token: t, body: { rows: [row('CS201', 4, 'graded', 3.0, 2024, 1), row('CS201', 4, 'graded', 6.0, 2024, 2)] }, quiet: true });
    a = (await call('GET', '/users/me/audit', { token: t, quiet: true })).json;
    const one = { status: st('CS201'), grade: (a?.groups ?? []).flatMap((g) => g.courses).find((c) => c.code === 'CS201')?.grade, acc: a?.credits?.accumulated };
    await call('PUT', '/users/me/transcript', { token: t, body: { rows: [row('CS201', 4, 'graded', 3.0, 2024, 1), row('CS201', 4, 'graded', 6.0, 2024, 2), row('CS201', 4, 'graded', 4.0, 2025, 1)] }, quiet: true });
    a = (await call('GET', '/users/me/audit', { token: t, quiet: true })).json;
    const two = { status: st('CS201'), grade: (a?.groups ?? []).flatMap((g) => g.courses).find((c) => c.code === 'CS201')?.grade, acc: a?.credits?.accumulated };
    record('TC-B1-ACAD-02b', one.status === 'passed' && one.grade === 6 && one.acc === 4 && two.status === 'failed' && two.grade === 4 && two.acc === 0,
      `fail then retake: ${JSON.stringify(one)}; third attempt 4.0: ${JSON.stringify(two)}`);
    await call('DELETE', `/plans/${plan.id}`, { token: t });
  },

  async uc05() {
    const { token: t } = await account(mail('s05'));
    const { token: other } = await account(mail('s05b'));
    const p1 = await call('POST', '/plans', { token: t, body: { name: 'PA5 plan one', programCode: 'APCS', cohortYear: 2024 }, quiet: true });
    const p2 = await call('POST', '/plans', { token: t, body: { name: 'PA5 plan two', programCode: 'APCS', cohortYear: 2024 }, quiet: true });
    const list = (await call('GET', '/plans', { token: t, quiet: true })).json?.plans ?? [];
    record('TC-B1-PLAN-01a', p1.status === 201 && p2.status === 201 && list.length === 2 && list.every((p) => [p1.json.id, p2.json.id].includes(p.id)),
      `${p1.status}, ${p2.status}; the list holds ${list.length} plans: ${list.map((p) => p.name).join(', ')}`);

    const id = p1.json.id;
    await call('PUT', `/plans/${id}/placements`, { token: t, body: { terms: [term(2027, 1, 'CS160')] }, quiet: true });
    const routes = [['GET', `/plans/${id}`], ['PATCH', `/plans/${id}`, { name: 'stolen' }], ['DELETE', `/plans/${id}`], ['PUT', `/plans/${id}/placements`, { terms: [term(2027, 1, 'CS163')] }],
      ['GET', `/plans/${id}/issues`], ['POST', `/plans/${id}/issues`, { terms: [term(2027, 1, 'CS163')] }], ['POST', `/plans/${id}/duplicate`, {}], ['PUT', `/plans/${id}/share`, {}]];
    const codes = [];
    for (const [m, r, body] of routes) codes.push((await call(m, r, { token: other, body, quiet: true })).status);
    const after = (await call('GET', `/plans/${id}`, { token: t, quiet: true })).json;
    record('TC-B1-PLAN-01d', codes.every((c) => c === 404) && after?.name === 'PA5 plan one' && after?.terms?.[0]?.placements?.[0]?.courseCode === 'CS160',
      `another student's calls: ${codes.join(', ')}; plan unchanged (name "${after?.name}", ${after?.terms?.[0]?.placements?.[0]?.courseCode})`);

    const codes31 = ['CS160', 'CS163', 'CS201', 'CS202', 'CS250', 'CS300', 'CS323', 'CS333', 'CS486', 'ECE341', 'CS251', 'CS252', 'CS311', 'CS320', 'CS350', 'CS420', 'MTH251', 'MTH252', 'MTH261', 'STAT451', 'PH211', 'PH212', 'PH213', 'CM102', 'SC203', 'WR227', 'CS404', 'CS405', 'CS407', 'CS408', 'CS409'];
    const many = codes31.map((c, i) => ({ term: { year: 2026 + Math.floor(i / 3), number: (i % 3) + 1 }, placements: [course(c)] }));
    const thirty = await call('PUT', `/plans/${p2.json.id}/placements`, { token: t, body: { terms: many.slice(0, 30) }, quiet: true });
    const thirtyOne = await call('PUT', `/plans/${p2.json.id}/placements`, { token: t, body: { terms: many } });
    const kept = (await call('GET', `/plans/${p2.json.id}`, { token: t, quiet: true })).json?.terms?.length;
    record('TC-B2-PLAN-01e', thirty.status === 200 && thirtyOne.status === 400 && kept === 30, `30 terms → ${thirty.status}; 31 terms → ${thirtyOne.status}; the plan keeps ${kept} terms`);

    const bad = [
      ['empty term', { terms: [{ term: { year: 2027, number: 1 }, placements: [] }] }],
      ['term number 4', { terms: [{ term: { year: 2027, number: 4 }, placements: [course('CS160')] }] }],
      ['course without a code', { terms: [{ term: { year: 2027, number: 1 }, placements: [{ kind: 'course' }] }] }],
      ['same term twice', { terms: [term(2027, 1, 'CS160'), term(2027, 1, 'CS163')] }],
    ];
    const got = [];
    for (const [label, body] of bad) got.push(`${label} ${(await call('PUT', `/plans/${id}/placements`, { token: t, body, quiet: true })).status}`);
    const still = (await call('GET', `/plans/${id}`, { token: t, quiet: true })).json;
    record('TC-B2-PLAN-02e', got.every((g) => g.endsWith('400')) && still?.terms?.length === 1 && still.terms[0].placements[0].courseCode === 'CS160',
      `${got.join('; ')}; plan unchanged (${still?.terms?.length} term, ${still?.terms?.[0]?.placements?.[0]?.courseCode})`);
  },

  async share() {
    const { token: t } = await account(mail('s09'));
    const plan = (await call('POST', '/plans', { token: t, body: { name: 'PA5 shared plan', programCode: 'APCS', cohortYear: 2024 }, quiet: true })).json;
    await call('PUT', `/plans/${plan.id}/placements`, { token: t, body: { terms: [term(2027, 1, 'CS160', 'CS163')] }, quiet: true });
    await call('PUT', '/users/me/transcript', { token: t, body: { rows: [row('CS160', 4, 'graded', 9.0, 2024, 1)] }, quiet: true });
    const s1 = await call('PUT', `/plans/${plan.id}/share`, { token: t, body: {}, quiet: true });
    const token1 = s1.json?.token;
    secret(token1, '{share-1}');
    const read = await call('GET', `/plans/${plan.id}/share`, { token: t, quiet: true });
    const s1b = await call('PUT', `/plans/${plan.id}/share`, { token: t, body: {}, quiet: true });
    const pub = await call('GET', `/shared-plans/${token1}`, { quiet: true });
    record('TC-B2-SHARE-01a', s1.status === 200 && token1?.length >= 32 && (read.json?.share?.token ?? read.json?.token) === token1 && s1b.json?.token === token1 && pub.status === 200,
      `share ${s1.status}; token of ${token1?.length} characters; read back the same; a second share keeps the one link; the link answers ${pub.status}`);

    const body = JSON.stringify(pub.json ?? {});
    const leaks = ['"id"', '@example.com', '"grade"', 'userId', '9.0', '"email"'].filter((k) => body.includes(k));
    const robots = pub.headers.get('x-robots-tag');
    record('TC-B2-SHARE-01b', pub.status === 200 && leaks.length === 0 && /noindex/.test(robots ?? ''),
      `signed out ${pub.status}; keys ${Object.keys(pub.json ?? {}).join(', ')}; ${leaks.length ? `found ${leaks.join(', ')}` : 'no id, email, grade or user id'}; X-Robots-Tag "${robots}"`);

    const onName = await call('PUT', `/plans/${plan.id}/share`, { token: t, body: { showName: true, showTranscriptChecks: true }, quiet: true });
    const withName = (await call('GET', `/shared-plans/${token1}`, { quiet: true })).json;
    await call('PUT', `/plans/${plan.id}/share`, { token: t, body: { showName: false, showTranscriptChecks: false }, quiet: true });
    const without = (await call('GET', `/shared-plans/${token1}`, { quiet: true })).json;
    record('TC-B2-SHARE-01c', onName.status === 200 && withName?.ownerName === 'Test Student' && without?.ownerName === null && (without?.issueCodesNotShown ?? []).length > 0 && (withName?.issueCodesNotShown ?? []).length === 0,
      `on: ownerName "${withName?.ownerName}", codes not shown ${JSON.stringify(withName?.issueCodesNotShown)}; off: ownerName ${without?.ownerName}, codes not shown ${JSON.stringify(without?.issueCodesNotShown)}`);

    await call('PATCH', `/plans/${plan.id}`, { token: t, body: { name: 'PA5 shared plan, renamed' }, quiet: true });
    await call('PUT', `/plans/${plan.id}/placements`, { token: t, body: { terms: [term(2027, 1, 'CS160', 'CS163', 'CS201')] }, quiet: true });
    const cur = (await call('GET', `/shared-plans/${token1}`, { quiet: true })).json;
    const codes = (cur?.terms ?? []).flatMap((x) => x.placements ?? x.courses ?? []).map((p) => p.courseCode ?? p.code).join(',');
    record('TC-B2-SHARE-01d', cur?.name === 'PA5 shared plan, renamed' && codes === 'CS160,CS163,CS201', `reader sees "${cur?.name}" with ${codes}`);

    const writes = [];
    for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) writes.push((await call(m, `/shared-plans/${token1}`, { body: {}, quiet: true })).status);
    const same = (await call('GET', `/plans/${plan.id}`, { token: t, quiet: true })).json;
    record('TC-B2-SHARE-01f', writes.every((s) => s === 404) && same?.name === 'PA5 shared plan, renamed', `POST, PUT, PATCH, DELETE → ${writes.join(', ')}; plan unchanged`);

    const stop = await call('DELETE', `/plans/${plan.id}/share`, { token: t });
    const dead = await call('GET', `/shared-plans/${token1}`, { quiet: true });
    const s2 = await call('PUT', `/plans/${plan.id}/share`, { token: t, body: {}, quiet: true });
    secret(s2.json?.token, '{share-2}');
    const live = await call('GET', `/shared-plans/${s2.json?.token}`, { quiet: true });
    record('TC-B2-SHARE-01g', stop.status === 204 && dead.status === 404 && s2.json?.token !== token1 && live.status === 200,
      `stop ${stop.status}; old link ${dead.status}; shared again with a new token; new link ${live.status}`);

    const unknown = await call('GET', `/shared-plans/${'x'.repeat(43)}`, { quiet: true });
    await call('DELETE', `/plans/${plan.id}`, { token: t });
    const gone = await call('GET', `/shared-plans/${s2.json?.token}`, { quiet: true });
    record('TC-B2-SHARE-01h', gone.status === 404 && gone.text === unknown.text, `after the plan is deleted: ${gone.status}; body ${gone.text === unknown.text ? 'identical to' : 'differs from'} an unknown link's`);
  },

  async uc12() {
    const { token: n1 } = await account(mail('n1'));
    const { token: n2 } = await account(mail('n2'));
    const a1 = await tok(ADMIN.A1);
    const a2 = await tok(ADMIN.A2);
    const D = vnDate(0);

    const list = await call('GET', '/notifications', { token: n1, quiet: true });
    const cnt = await call('GET', '/notifications/unread-count', { token: n1 });
    const signedOut = [await call('GET', '/notifications'), await call('GET', '/notifications/unread-count'), await call('POST', '/notifications/read-all'), await call('POST', '/notifications/00000000-0000-4000-8000-000000000000/read')].map((r) => r.status);
    const unknownId = await call('POST', '/notifications/00000000-0000-4000-8000-000000000000/read', { token: n1 });
    const badId = await call('POST', '/notifications/not-an-id/read', { token: n1 });
    const badQuery = await call('GET', '/notifications?limit=101', { token: n1 });
    record('TC-B2-NOTIF-01a', list.status === 200 && cnt.status === 200 && signedOut.every((s) => s === 401) && unknownId.status === 404 && badId.status === 404 && badQuery.status === 400,
      `list ${list.status}, count ${cnt.status} (${JSON.stringify(cnt.json)}); signed out ${signedOut.join(', ')}; unknown id ${unknownId.status}; malformed id ${badId.status}; limit=101 ${badQuery.status}`);

    const ev = { academicYear: 2026, kind: 'registration', startsOn: vnDate(7), endsOn: vnDate(13), title: `Ngày thử PA5 ${RUN}`, titleEn: `PA5 test date ${RUN}` };
    const e = await call('POST', `/admin/programs/${PROGRAM.APCS}/calendar-events`, { token: a1, body: ev });
    const ofE = async (t) => ((await call('GET', '/notifications', { token: t, quiet: true })).json?.notifications ?? []).filter((n) => n.event?.id === e.json?.id);
    const mine = await ofE(n1);
    const again = await ofE(n1);
    record('TC-B2-NOTIF-01b', e.status === 201 && mine.length === 1 && mine[0].kind === 'registration_soon' && JSON.stringify(mine[0].links) === '["calendar","planner"]' && again.length === 1,
      `date ${e.status}; N1 has ${mine.length} notification of it: ${mine.map((n) => `${n.kind}, links ${JSON.stringify(n.links)}, readAt ${n.readAt}`).join('')}; read again: ${again.length}`);

    const cal = (await call('GET', '/academic-calendar', { token: n1, quiet: true })).json;
    const k = await call('POST', `/admin/programs/${PROGRAM.KHMT}/calendar-events`, { token: a2, body: { ...ev, title: `Ngày thử PA5 KHMT ${RUN}`, titleEn: `PA5 KHMT test date ${RUN}` } });
    const cal2 = (await call('GET', '/academic-calendar', { token: n1, quiet: true })).json;
    const n1k = ((await call('GET', '/notifications', { token: n1, quiet: true })).json?.notifications ?? []).filter((n) => n.event?.id === k.json?.id);
    record('TC-PA5-UC12-5', cal?.program?.code === 'APCS' && cal.events.some((x) => x.id === e.json?.id) && k.status === 201 && !cal2.events.some((x) => x.id === k.json?.id) && n1k.length === 0,
      `N1's calendar is ${cal?.program?.code}'s and lists the new date; KHMT date ${k.status}, not in N1's calendar, ${n1k.length} notifications of it`);

    const calBefore = (await call('GET', '/academic-calendar', { token: n1, quiet: true })).json.events.length;
    const backwards = await call('POST', `/admin/programs/${PROGRAM.APCS}/calendar-events`, { token: a1, body: { ...ev, startsOn: vnDate(20), endsOn: vnDate(10) } });
    const otherProgram = await call('POST', `/admin/programs/${PROGRAM.KHMT}/calendar-events`, { token: a1, body: ev });
    const student = await call('POST', `/admin/programs/${PROGRAM.APCS}/calendar-events`, { token: n1, body: ev });
    const noTitle = await call('POST', `/admin/programs/${PROGRAM.APCS}/calendar-events`, { token: a1, body: { ...ev, title: '' } });
    const calAfter = (await call('GET', '/academic-calendar', { token: n1, quiet: true })).json.events.length;
    record('TC-PA5-UC12-4', backwards.status === 400 && [403, 404].includes(otherProgram.status) && student.status === 403 && noTitle.status === 400 && calAfter === calBefore,
      `end before start ${backwards.status}; another program ${otherProgram.status}; a student ${student.status}; empty title ${noTitle.status}; calendar still ${calAfter} dates`);

    const T_A = { rows: [row('CS160', 4, 'graded', 8.5, 2024, 1), row('CM102', 4, 'graded', 7.5, 2024, 1)] };
    const T_B = { rows: [row('PH211', 4, 'graded', 6.5, 2024, 1), row('CS163', 4, 'graded', 8.0, 2024, 2)] };
    const tc = async (t) => ((await call('GET', '/notifications?kind=transcript_changed', { token: t, quiet: true })).json?.notifications ?? []);
    const s = [];
    s.push((await call('PUT', '/users/me/transcript', { token: n1, body: T_A, quiet: true })).status, (await tc(n1)).length);
    s.push((await call('PUT', '/users/me/transcript', { token: n1, body: T_A, quiet: true })).status, (await tc(n1)).length);
    s.push((await call('PUT', '/users/me/transcript', { token: n1, body: T_B, quiet: true })).status, (await tc(n1)).length);
    s.push((await call('PUT', '/users/me/transcript', { token: n1, body: { rows: [...T_B.rows, row('CS201', 31, 'graded', 7, 2024, 2)] }, quiet: true })).status, (await tc(n1)).length);
    const warn = (await tc(n1))[0];
    const n2tc = (await tc(n2)).length;
    record('TC-B2-NOTIF-01g', s.join(',') === '200,0,200,0,200,1,400,1' && JSON.stringify(warn?.links) === '["audit"]' && warn?.event === null && !/CS160|PH211|6\.5|8\.5/.test(JSON.stringify(warn)) && n2tc === 0,
      `first import ${s[0]} → ${s[1]}; same rows ${s[2]} → ${s[3]}; changed ${s[4]} → ${s[5]}; refused save ${s[6]} → ${s[7]}; links ${JSON.stringify(warn?.links)}, no course or grade in it; N2 has ${n2tc}`);

    const c0 = (await call('GET', '/notifications/unread-count', { token: n1, quiet: true })).json?.unread;
    const target = (await ofE(n1))[0];
    const m1 = await call('POST', `/notifications/${target?.id}/read`, { token: n1, quiet: true });
    const m2 = await call('POST', `/notifications/${target?.id}/read`, { token: n1, quiet: true });
    const c1 = (await call('GET', '/notifications/unread-count', { token: n1, quiet: true })).json?.unread;
    const steal = await call('POST', `/notifications/${warn?.id}/read`, { token: n2 });
    const warnAfter = (await tc(n1))[0];
    record('TC-B2-NOTIF-01h', m1.status === 200 && !!m1.json?.readAt && m2.json?.readAt === m1.json?.readAt && c1 === c0 - 1 && steal.status === 404 && warnAfter?.readAt === null,
      `mark read ${m1.status} (readAt set), again ${m2.status} with the same readAt; unread ${c0} → ${c1}; N2 on N1's notification ${steal.status}; N1's still unread`);

    const all = await call('POST', '/notifications/read-all', { token: n1, quiet: true });
    const c2 = (await call('GET', '/notifications/unread-count', { token: n1, quiet: true })).json?.unread;
    const unreadLeft = ((await call('GET', '/notifications?unread=true', { token: n1, quiet: true })).json?.notifications ?? []).length;
    record('TC-PA5-UC12-1', all.status === 200 && c2 === 0 && unreadLeft === 0, `read-all ${all.status}; unread count ${c2}; ${unreadLeft} unread in the list`);

    const d1 = await call('DELETE', `/admin/programs/${PROGRAM.APCS}/calendar-events/${e.json?.id}`, { token: a1 });
    const d2 = await call('DELETE', `/admin/programs/${PROGRAM.KHMT}/calendar-events/${k.json?.id}`, { token: a2 });
    console.log(`clean-up: test dates deleted ${d1.status}, ${d2.status}`);
    void D;
  },

  async uc11() {
    const a1 = await tok(ADMIN.A1);
    const base = `/admin/programs/${PROGRAM.APCS}/cohorts/${APCS2099}`;
    const g = await call('POST', `${base}/requirement-groups`, { token: a1, body: { name: `PA5 group ${RUN}`, kind: 'elective' } });
    const listed = JSON.stringify(await groups2099(a1)).includes(`PA5 group ${RUN}`);
    record('TC-B2-ADM-02c', g.status === 201 && listed, `create a group in APCS2099 ${g.status}; the cohort lists it: ${listed}`);

    const kh = `/admin/programs/${PROGRAM.KHMT}/cohorts/${KHMT2025}`;
    const before = JSON.stringify((await call('GET', `/programs/CNTT-TCTA-KHMT/curricula/2025`, { token: a1, quiet: true })).json ?? {});
    const x = await call('POST', `${kh}/requirement-groups`, { token: a1, body: { name: `PA5 intruder ${RUN}`, kind: 'elective' } });
    const after = JSON.stringify((await call('GET', `/programs/CNTT-TCTA-KHMT/curricula/2025`, { token: a1, quiet: true })).json ?? {});
    record('TC-B2-ADM-02d', [403, 404].includes(x.status) && before === after && !after.includes('PA5 intruder'), `write to KHMT ${x.status} ${x.json?.code ?? ''}; KHMT curriculum unchanged`);

    const gid = g.json?.id;
    const ren = await call('PATCH', `${base}/requirement-groups/${gid}`, { token: a1, body: { name: `PA5 group ${RUN} renamed` } });
    const link = await call('PUT', `${base}/requirement-groups/${gid}/courses/CS160`, { token: a1 });
    const unlink = await call('DELETE', `${base}/requirement-groups/${gid}/courses/CS160`, { token: a1 });
    const delG = await call('DELETE', `${base}/requirement-groups/${gid}`, { token: a1 });
    const stillCS160 = (await call('GET', '/courses/CS160', { token: a1, quiet: true })).status;
    record('TC-B2-ADM-02k', ren.status === 200 && link.status === 204 && unlink.status === 204 && delG.status === 204 && stillCS160 === 200,
      `rename ${ren.status}; link CS160 ${link.status}; unlink ${unlink.status}; delete group ${delG.status}; CS160 stays in the catalog (${stillCS160})`);

    const { token: s } = await account(mail('s11'));
    const base24 = `/admin/programs/${PROGRAM.APCS}/cohorts/${APCS2024}`;
    const g2 = (await call('POST', `${base24}/requirement-groups`, { token: a1, body: { name: `PA5 used group ${RUN}`, kind: 'elective' } })).json;
    const plan = await call('POST', '/plans', { token: s, body: { name: 'PA5 slot plan', programCode: 'APCS', cohortYear: 2024, terms: [{ term: { year: 2027, number: 1 }, placements: [{ kind: 'slot', requirementGroupId: g2?.id, credits: 4 }] }] } });
    const refused = await call('DELETE', `${base24}/requirement-groups/${g2?.id}`, { token: a1 });
    const stays = JSON.stringify((await call('GET', '/programs/APCS/curricula/2024', { token: s, quiet: true })).json).includes(`PA5 used group ${RUN}`);
    const planAfter = (await call('GET', `/plans/${plan.json?.id}`, { token: s, quiet: true })).json?.terms?.[0]?.placements?.[0]?.requirementGroupId;
    await call('DELETE', `/plans/${plan.json?.id}`, { token: s, quiet: true });
    const cleanup = await call('DELETE', `${base24}/requirement-groups/${g2?.id}`, { token: a1 });
    record('TC-B2-ADM-04d', plan.status === 201 && refused.status === 409 && stays && planAfter === g2?.id,
      `plan with a slot of the group ${plan.status}; delete the group ${refused.status} ${refused.json?.code ?? ''} "${refused.json?.message ?? ''}" ${JSON.stringify(refused.json?.references ?? '')}; group stays: ${stays}; plan keeps the slot: ${planAfter === g2?.id}; after the plan is deleted the group deletes ${cleanup.status}`);

    const g3 = (await call('POST', `${base}/requirement-groups`, { token: a1, body: { name: `PA5 import group ${RUN}`, kind: 'elective' }, quiet: true })).json;
    const bad = `requirement_group_name,course_code\nPA5 import group ${RUN},ZZNOPE99\nNo such group ${RUN},CS160\n,CS163\n`;
    const pb = await call('POST', `${base}/imports/preview`, { token: a1, body: { csv: bad } });
    const cb = await call('POST', `${base}/imports/confirm`, { token: a1, body: { csv: bad, reviewVersion: pb.json?.reviewVersion ?? 'none' } });
    const linkedAfterBad = JSON.stringify(await groups2099(a1)).match(/ZZNOPE99/) !== null;
    const errs = (pb.json?.errors ?? []).map((e) => `record ${e.record}: ${e.message}`);
    record('TC-B2-ADM-07f', (pb.status === 200 || pb.status === 400) && errs.length === 3 && !pb.json?.reviewVersion && [400, 409].includes(cb.status) && !linkedAfterBad,
      `preview ${pb.status} with ${errs.length} errors (${errs.join('; ')}); confirm ${cb.status}; nothing saved`);

    const good = `requirement_group_name,course_code\nPA5 import group ${RUN},CS160\nPA5 import group ${RUN},CS163\n`;
    const p1 = await call('POST', `${base}/imports/preview`, { token: a1, body: { csv: good } });
    const c1 = await call('POST', `${base}/imports/confirm`, { token: a1, body: { csv: good, reviewVersion: p1.json?.reviewVersion } });
    const p2 = await call('POST', `${base}/imports/preview`, { token: a1, body: { csv: good } });
    const c2 = await call('POST', `${base}/imports/confirm`, { token: a1, body: { csv: good, reviewVersion: p2.json?.reviewVersion } });
    const grp = (await groups2099(a1)).find((x) => x.id === g3?.id);
    const linked = (grp?.courses ?? []).map((c) => c.code ?? c.courseCode).sort().join(',');
    record('TC-B2-ADM-07g', p1.status === 200 && c1.status === 200 && JSON.stringify(c1.json?.summary) === '{"inserts":2,"updates":0,"noOps":0}' && c2.status === 200 && c2.json?.summary?.inserts === 0 && c2.json?.summary?.noOps === 2 && linked === 'CS160,CS163',
      `first: preview ${p1.status} ${JSON.stringify(p1.json?.summary)}, confirm ${c1.status} ${JSON.stringify(c1.json?.summary)}; same file again: confirm ${c2.status} ${JSON.stringify(c2.json?.summary)}; group holds ${linked || JSON.stringify(grp)}`);
    for (const c of ['CS160', 'CS163']) await call('DELETE', `${base}/requirement-groups/${g3?.id}/courses/${c}`, { token: a1, quiet: true });
    const d = await call('DELETE', `${base}/requirement-groups/${g3?.id}`, { token: a1 });
    console.log(`clean-up: import group deleted ${d.status}`);
  },

  async uc17() {
    const a1 = await tok(ADMIN.A1);
    const a3 = await tok(ADMIN.A3);
    const ed = await call('PATCH', '/admin/catalog/courses/CS160', { token: a1, body: { nameEn: 'Hacked' } });
    record('TC-B2-ADM-01b', ed.status === 403, `program administrator edits the catalog: ${ed.status} ${ed.json?.code ?? ''} "${ed.json?.message ?? ''}"`);

    const bads = [['code zz.bad', { code: 'zz.bad', nameVi: 'Sai mã', credits: 3 }], ['credits -1', { code: 'ZZPA5X1', nameVi: 'Sai tín chỉ', credits: -1 }], ['credits 2.5', { code: 'ZZPA5X2', nameVi: 'Sai tín chỉ', credits: 2.5 }], ['no name', { code: 'ZZPA5X3', nameVi: '', credits: 3 }]];
    const got = [];
    for (const [l, b] of bads) got.push(`${l} ${(await call('POST', '/admin/catalog/courses', { token: a3, body: b, quiet: true })).status}`);
    const none = await Promise.all(['ZZPA5X1', 'ZZPA5X2', 'ZZPA5X3'].map(async (c) => (await call('GET', `/courses/${c}`, { token: a3, quiet: true })).status));
    record('TC-B2-ADM-05a', got.every((x) => x.endsWith('400')) && none.every((s) => s === 404), `${got.join('; ')}; none created (${none.join(', ')})`);

    const code = `ZZPA5${RUN.toUpperCase().replace(/[^A-Z0-9]/g, '')}A`;
    const cr = await call('POST', '/admin/catalog/courses', { token: a3, body: { code, nameVi: 'Học phần thử PA5', credits: 3 } });
    const up = await call('PATCH', `/admin/catalog/courses/${code}`, { token: a3, body: { nameVi: 'Học phần thử PA5, đã sửa' } });
    const read = (await call('GET', `/courses/${code}`, { token: a3, quiet: true })).json;
    const delA1 = await call('DELETE', `/admin/catalog/courses/${code}`, { token: a1 });
    const del = await call('DELETE', `/admin/catalog/courses/${code}`, { token: a3 });
    const gone = await call('GET', `/courses/${code}`, { token: a3, quiet: true });
    record('TC-PA5-UC17-1', cr.status === 201 && up.status === 200 && read?.nameVi === 'Học phần thử PA5, đã sửa' && delA1.status === 403 && del.status === 204 && gone.status === 404,
      `create ${cr.status}; edit ${up.status}, reads "${read?.nameVi}"; delete by the program administrator ${delA1.status}; by the catalog maintainer ${del.status}; then ${gone.status}`);

    const orig = (await call('GET', '/courses/CS469', { token: a3, quiet: true })).json?.nameEn;
    const first = await call('PATCH', '/admin/catalog/courses/CS469', { token: a3, body: { nameEn: `${orig} (PA5)` } });
    const impact = JSON.stringify(first.json);
    const confirm = first.json?.reviewVersion;
    const second = await call('PATCH', '/admin/catalog/courses/CS469', { token: a3, body: { nameEn: `${orig} (PA5)`, confirmImpact: confirm } });
    const changed = (await call('GET', '/courses/CS469', { token: a3, quiet: true })).json?.nameEn;
    const rev1 = await call('PATCH', '/admin/catalog/courses/CS469', { token: a3, body: { nameEn: orig }, quiet: true });
    const rev2 = await call('PATCH', '/admin/catalog/courses/CS469', { token: a3, body: { nameEn: orig, confirmImpact: rev1.json?.reviewVersion } });
    const restored = (await call('GET', '/courses/CS469', { token: a3, quiet: true })).json?.nameEn;
    record('TC-B2-ADM-01a', first.status === 409 && /APCS2024/.test(impact) && /APCS2025/.test(impact) && second.status === 200 && changed === `${orig} (PA5)` && restored === orig,
      `edit CS469 → ${first.status}, impact lists ${(impact.match(/APCS20\d\d/g) ?? []).filter((v, i, a) => a.indexOf(v) === i).join(', ')}; confirmed → ${second.status}, saved "${changed}"; restored → ${rev2.status} "${restored}"`);

    const H = 'code,name_vi,name_en,credits,theory_periods,lab_periods,exercise_periods,project_periods';
    const c1 = `ZZPA5${RUN.toUpperCase().replace(/[^A-Z0-9]/g, '')}B`;
    const c2 = `ZZPA5${RUN.toUpperCase().replace(/[^A-Z0-9]/g, '')}C`;
    const badCsv = `${H}\n${c1},Học phần thử PA5 B,,3,,,,\nzz.bad,Sai mã,,3,,,,\n${c2},,,3,,,,\n`;
    const pb = await call('POST', '/admin/catalog/imports/preview', { token: a3, body: { csv: badCsv } });
    const after = (await call('GET', `/courses/${c1}`, { token: a3, quiet: true })).status;
    record('TC-B2-ADM-07b', (pb.json?.errors ?? []).length === 2 && !pb.json?.reviewVersion && after === 404,
      `preview ${pb.status}; errors ${(pb.json?.errors ?? []).map((e) => `record ${e.record} ${e.field ?? ''}: ${e.message}`).join('; ')}; nothing saved (${c1} → ${after})`);

    const goodCsv = `${H}\n${c1},Học phần thử PA5 B,PA5 test course B,3,30,15,,\n${c2},Học phần thử PA5 C,,4,,,,\n`;
    const p1 = await call('POST', '/admin/catalog/imports/preview', { token: a3, body: { csv: goodCsv } });
    const mid = (await call('GET', `/courses/${c1}`, { token: a3, quiet: true })).status;
    const k1 = await call('POST', '/admin/catalog/imports/confirm', { token: a3, body: { csv: goodCsv, reviewVersion: p1.json?.reviewVersion } });
    const made = (await call('GET', `/courses/${c1}`, { token: a3, quiet: true })).json;
    record('TC-B2-ADM-07d', p1.status === 200 && !!p1.json?.reviewVersion && mid === 404 && k1.status === 200 && k1.json?.summary?.inserts === 2 && made?.credits === 3 && made?.theoryPeriods === 30 && made?.exercisePeriods === null,
      `preview ${p1.status} ${JSON.stringify(p1.json?.summary)}; not saved before confirming (${mid}); confirm ${k1.status} ${JSON.stringify(k1.json?.summary)}; ${c1} reads ${made?.credits} credits, theory ${made?.theoryPeriods}, exercise ${made?.exercisePeriods}`);

    const p2 = await call('POST', '/admin/catalog/imports/preview', { token: a3, body: { csv: goodCsv } });
    const k2 = await call('POST', '/admin/catalog/imports/confirm', { token: a3, body: { csv: goodCsv, reviewVersion: p2.json?.reviewVersion } });
    record('TC-B2-ADM-07e', p2.json?.summary?.noOps === 2 && p2.json?.summary?.inserts === 0 && k2.status === 200 && k2.json?.summary?.inserts === 0,
      `same file again: preview ${JSON.stringify(p2.json?.summary)}; confirm ${k2.status} ${JSON.stringify(k2.json?.summary)}`);
    for (const c of [c1, c2]) console.log(`clean-up: delete ${c} ${(await call('DELETE', `/admin/catalog/courses/${c}`, { token: a3, quiet: true })).status}`);
  },

  async uc18() {
    const base = `/admin/programs/${PROGRAM.APCS}/cohorts/${APCS2099}/requirement-groups`;
    const out = await call('POST', base, { body: { name: 'PA5 signed out', kind: 'elective' } });
    record('TC-B2-ADM-02a', out.status === 401, `signed out ${out.status}`);

    const { token: s } = await account(mail('s18'));
    const me = (await call('GET', '/users/me', { token: s, quiet: true })).json;
    const st = await call('POST', base, { token: s, body: { name: 'PA5 no grant', kind: 'elective' } });
    const progs = await call('GET', '/admin/programs', { token: s });
    record('TC-B2-ADM-02b', st.status === 403 && JSON.stringify(progs.json) === '{"programs":[]}', `write ${st.status}; program list ${JSON.stringify(progs.json)}`);

    const a4 = await tok(ADMIN.A4);
    const grant = await call('PUT', `/admin/access/users/${me.id}/programs/${PROGRAM.APCS}`, { token: a4 });
    const w = await call('POST', base, { token: s, body: { name: `PA5 granted ${RUN}`, kind: 'elective' } });
    const a4w = await call('POST', base, { token: a4, body: { name: 'PA5 access manager', kind: 'elective' } });
    const revoke = await call('DELETE', `/admin/access/users/${me.id}/programs/${PROGRAM.APCS}`, { token: a4 });
    record('TC-B2-ADM-02f', grant.status === 200 && w.status === 201 && a4w.status === 403 && revoke.status === 200,
      `grant ${grant.status}; the student then writes ${w.status}; the access manager itself writes ${a4w.status}; revoke ${revoke.status}`);
    const after = await call('POST', base, { token: s, body: { name: 'PA5 after revoke', kind: 'elective' } });
    const del = await call('DELETE', `${base}/${w.json?.id}`, { token: s });
    record('TC-B2-ADM-02g', after.status === 403 && del.status === 403, `same token after the revoke: create ${after.status}, delete ${del.status}`);
    const a1 = await tok(ADMIN.A1);
    console.log(`clean-up: delete the granted group ${(await call('DELETE', `${base}/${w.json?.id}`, { token: a1 })).status}`);

    const last = await call('DELETE', `/admin/access/users/${ID.A4}/global/access_manager`, { token: a4 });
    const stillAm = await call('GET', `/admin/access/users/${ID.A4}/grants`, { token: a4, quiet: true });
    record('TC-B2-ADM-02h', last.status === 409 && stillAm.status === 200, `revoke the last access manager ${last.status} ${last.json?.code ?? ''}; A4 still reads grants (${stillAm.status})`);
  },
};

for (const [name, run] of Object.entries(sections)) {
  if (ONLY && !ONLY.includes(name)) continue;
  console.log(`\n=== ${name} (${new Date().toISOString()})`);
  try { await run(); } catch (e) { console.log(`ERROR in ${name}: ${e.stack}`); record(`SECTION-${name}`, false, `script error: ${e.message}`); }
  save();
}
console.log(`\n${results.filter((r) => r.status === 'Passed').length} passed, ${results.filter((r) => r.status === 'Failed').length} failed of ${results.length}`);
