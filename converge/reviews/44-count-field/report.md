# 44-count-field
One commit: refactor(backend): one decorator for a whole number from 0 or null.
- Added WholeNumberFieldFromZero(api) to common/field-validators.ts; used for the 8 period fields (same decorator order, same ApiProperty).
- Moved CreditTotalField to common/field-validators.ts; program-admin.dto.ts and curriculum-admin.dto.ts import it from there.
- onboarding.dto.ts: MAX_STORED_CREDITS removed, imports MAX_INTEGER.
- Left out: merging CreditTotalField into WholeNumberFieldFromZero. Their registration order differs today (totals: isInt then min; periods: min then isInt, observable in message and fieldErrors for non-numbers). One shared body would change one of them.
- Look twice: that order difference; empty changeset added.
- openapi.json unchanged. Verify: RESULT: ALL PASS (both runs); counts unit-be=1300 unit-fe=1447 e2e=380 browser=68.
