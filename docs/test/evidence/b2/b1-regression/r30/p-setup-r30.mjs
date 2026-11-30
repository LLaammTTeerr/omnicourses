// PLAN-01m retest of #117 on 30 Nov: onboard the planner account b1-run-<RUN>-p01 to APCS 2024, as the case's S1.
// p-plan-01m.mjs signs it up but does not onboard it. Prints statuses only.
import { call, email, tokenFor } from '../p-lib.mjs';

const token = await tokenFor(email('01'));
const r = await call(token, 'PUT', '/users/me/onboarding', { program: 'APCS', cohort: 2024, targetGraduationTerm: null, creditsPerTerm: null, internshipTerm: null, finished: true });
console.log(email('01'), 'onboarding', r.status);
