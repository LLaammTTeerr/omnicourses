// TC-B3-SEC-01a, the consent routes in both directions, on staging (docs/test/test-cases-b3.md §10). Node 22, no dependencies.
// V2 is consented and V1 withdraws: V2 must stay consented; then the reverse. Prints statuses and bodies, never a token.
const API = 'https://stag-omnicourses.lamter.cc/api';
const PW = 'correct horse battery';
const call = async (method, path, token, body) => {
  const res = await fetch(API + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, json: JSON.parse(text || 'null') };
};
const signIn = async (email) => { const r = await call('POST', '/auth/sign-in', undefined, { email, password: PW }); return r.json.token; };
console.log(`SEC-01a consent run at ${new Date().toISOString()}`);
const t1 = await signIn('b3-s1@example.com');
await new Promise((r) => setTimeout(r, 21_000));
const t2 = await signIn('b3-s2@example.com');
const state = async (label, t) => { const r = await call('GET', '/advisor/consent', t); console.log(`${label} → ${r.status} ${JSON.stringify(r.json)}`); return r.json; };
const act = async (label, method, t) => { const r = await call(method, '/advisor/consent', t); console.log(`${label} → ${r.status} ${JSON.stringify(r.json)}`); };
await act('V2 PUT', 'PUT', t2);
await act('V1 DELETE', 'DELETE', t1);
const a = await state('V2 GET after V1 DELETE', t2);
await act('V1 PUT', 'PUT', t1);
await act('V2 DELETE', 'DELETE', t2);
const b = await state('V1 GET after V2 DELETE', t1);
await act('V1 DELETE (clean-up)', 'DELETE', t1);
console.log(`V2 stayed consented after V1's DELETE: ${a.consented === true}; V1 stayed consented after V2's DELETE: ${b.consented === true}`);
