
## Review round
- Blocking (withCode): kept on purpose. Dropping it edits forms.spec.ts:155 (forbidden), and AccessAdmin's rows hold only id, code and nameVi, so programMatches there would also compare nameEn and faculty (a behaviour change). Recorded in the commit body of 9ef3d8cd.
- Non-blocking taken: program-dialogs.ts load-details catch now calls reportFailure('Loading the details to edit', e); same logged string.
- Not taken: helper for the forms.spec table test (optional).
- Verify: RESULT: ALL PASS; COUNTS unit-be=1300 unit-fe=1450 e2e=380 browser=68.
