# Review round 1: 45-admin-parts-nits (cvb/45-admin-parts-nits, a815b90a..4af81829)

Verdict: changes requested (1 blocking).

## Blocking

### 1. RequirementGroups.vue:118: the noted-row rule lost a type selector, and the row header cell now renders differently on desktop
Base: `.admin-section .admin-groups tr.noted > *`. Vue compiles it to `.admin-section .admin-groups tr.noted[data-v-x] > *`, specificity (0,4,1).
HEAD: `.card .admin-groups .noted > *`, compiled `.card .admin-groups .noted[data-v-x] > *`, specificity (0,4,0). The `tr` was dropped.
A competing rule in AdminView.vue:122 is `:deep(.admin-section .table th[scope='row'])`, compiled `[data-v-av] .admin-section .table th[scope='row']`, also (0,4,1). It sets padding 12px 14px and border-bottom 1px solid var(--line). At base the two rules tie. The RequirementGroups sheet loads later (CurriculumAdmin is a lazy route chunk loaded after AdminView), so it won. At HEAD it loses on specificity.

I measured it in the repo's Vitest browser setup (Chromium). I used temporary specs that mount /admin/curriculum through createAppRouter/createOmniCourseApp. One ran with HEAD's RequirementGroups.vue. The other used vi.mock to swap in the base file taken with `git show`. Both are deleted, and nothing in the worktree changed. Results for the `<th scope="row">` cell of the `tr.noted` row:

| width / theme | base | HEAD |
|---|---|---|
| 1280 light | padding-bottom 6px; border-bottom 0px none; row height 50.5px | padding-bottom 12px; border-bottom 1px solid rgb(234, 236, 240); row height 51px |
| 1280 dark  | padding-bottom 6px; border-bottom 0px none; row height 50.5px | padding-bottom 12px; border-bottom 1px solid rgb(34, 39, 52); row height 51px |
| 400 light/dark | padding 0; border 0 (identical) | identical |

All four `td` cells of the row are identical at both widths and in both themes: padding-bottom 6px and border-bottom 0 on desktop, padding 0 0 6px 0 at 400px. At 400px the AdminView rule at line 140 (`[data-v-av] .admin-section .admin-cards tr > th[scope='row']`, specificity (0,4,2)) beats both versions for the th, so nothing changes there.
The user-visible effect: in a group row that has official notes, a line under the group-name cell now separates it from its note row, and that cell has extra bottom padding. The brief says nothing a user sees may change, so this is a regression.

Fix: keep the type selector: `.card .admin-groups tr.noted > * { border-bottom: 0; padding-bottom: 6px; }`. That is (0,4,1), the same as base, with the same source position, so it again wins the tie by order. Do not use `.card.flush ...` or anything stronger. At (0,5,1) it would beat AdminView's narrow-width (0,4,2) th rule and add 6px bottom padding to the th at 400px. Then measure the th and the td cells again, at base and after the fix.

## Checked and fine
- Remark 1 (CurriculumAdmin.vue:88): `close` and `cancel` now come from the existing destructuring of `asking`. useAdminDialog (write.ts) returns them as plain closures that do not use `this`, so destructuring gives the same functions as `asking.close` / `asking.cancel`. They are used at lines 106 and 119 and in template @close handlers, all unchanged. The template is untouched.
- Remark 2, head-acts: `.card-head .head-acts[data-v]` is (0,3,0), down from (0,4,0). The only competitor is styles.css `.card-head`, which targets a different element. CalendarAdmin's own copy is scoped to another component. Measured identical, base vs HEAD: display flex, wrap, gap 6px, justify-content flex-end, 393.25x32 at 1280 and 334x70 at 400, both themes.
- `.card` and `.card-head` are classes in the part's own template, so the part is self-contained, as the remark asked.
- Contract: no change to openapi.json, migrations, package-lock or any spec. The diff stat shows only the two .vue files and one empty changeset (`---\n---`).
- Commits: 2, both signed (G), Conventional subjects, one per remark.
- vue-tsc typecheck passes, `vitest run src/admin` passes (414 tests), and scripts/lint.mjs passes. No comments, no new dependency, nothing off limits touched.
- Completeness: no retired names. The `.admin-section` class stays in use by the parent and by AdminView.

## Non-blocking
- None beyond the fix above. The implementer's report.md did not exist at review time, so I could not check its stated omissions or its numbers.
