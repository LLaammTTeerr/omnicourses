// Retest of PLAN-01b on staging 27803eb: puts L back to PLAN-01b's starting state on 4b038fe ("Default plan" with
// 2026-1 CS160, CS163, CS201, CS202, MTH251 and no other term; no What-if copy).
import { call, signInApi } from './c-lib.mjs';
const t = (await signInApi('b2-s15@example.com')).token;
const show = (j) => JSON.stringify(j.terms.map((x) => [`${x.term.year}-${x.term.number}`, x.placements.map((p) => p.courseCode ?? `slot(${p.credits})`)]));
const list = (await call('GET', '/plans', { token: t, show: (j) => JSON.stringify(j.plans.map((p) => [p.name, p.id])) })).json.plans;
for (const p of list) await call('GET', `/plans/${p.id}`, { token: t, show });
for (const p of list.filter((x) => x.name !== 'Default plan')) await call('DELETE', `/plans/${p.id}`, { token: t });
const id = list.find((x) => x.name === 'Default plan').id;
const START = ['CS160', 'CS163', 'CS201', 'CS202', 'MTH251'].map((c) => ({ kind: 'course', courseCode: c }));
await call('PUT', `/plans/${id}/placements`, { token: t, body: { terms: [{ term: { year: 2026, number: 1 }, placements: START }] }, show });
await call('GET', '/plans', { token: t, show: (j) => JSON.stringify(j.plans.map((p) => [p.name, p.id])) });
