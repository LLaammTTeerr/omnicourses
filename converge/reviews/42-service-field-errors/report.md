
## Review round

- b4391300: real changeset (backend minor, frontend patch); new readFailure case in errors.spec.ts for value, against, codes, academicYear and filtered bad entries.
- Left of #154: reading is "Part of #154". Still English on a Vietnamese admin page: CSV import row errors (left out on purpose) and global-pipe query errors of GET /academic-calendar. Only plans/ and sharing/ validationFailed calls remain (student routes).
- Non-blocking findings not taken: course-links labels, extra fallback cases, wording nits, component specs.
- Verify: RESULT: ALL PASS (unit-be=1303 unit-fe=1458 e2e=382 browser=68); openapi step RESULT: ALL PASS.
