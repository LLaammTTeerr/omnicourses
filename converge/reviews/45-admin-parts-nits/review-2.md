# Review round 2: 45-admin-parts-nits (cvb/45-admin-parts-nits, a815b90a..5b6f3b5d)

Verdict: approve. Nothing blocking.

## Round-1 fix: checked
RequirementGroups.vue:118 is now `.card .admin-groups tr.noted > * { border-bottom: 0; padding-bottom: 6px; }`. Vue compiles it to `.card .admin-groups tr.noted[data-v] > *`, which is (0,4,1), the same specificity as base. It sits in the same place in the sheet, so it wins the tie with AdminView.vue:122 (`[data-v-av] .admin-section .table th[scope='row']`, also (0,4,1)) by source order, as it did at base. At 400px it still loses to AdminView.vue:140 (0,4,2), as it did at base. This is the fix round 1 asked for. Commit 5b6f3b5d is signed (G).

## Measurements (my own temporary browser specs, now deleted; worktree clean)
I wrote two temporary specs in the Vitest browser setup (Chromium). Both mount /admin/curriculum through createAppRouter and createOmniCourseApp with the WIDE fixture from Admin.browser.spec.ts. One used HEAD's RequirementGroups.vue. The other used vi.mock to load base's file (taken with `git show a815b90a:...`). For each of 1280 and 400 px, and for the light and the dark theme, they recorded the computed styles of three things: `.card-head .head-acts`, every cell of every `tr.noted` row, and every cell of every `tr.group-note` row. The styles were display, flex-wrap, gap, justify-content, the four paddings, the border-bottom width, style and colour, border-top-width, background, color, text-align, font-size, font-weight, white-space, and the box width and height.
- Base vs HEAD: **0 differences**.
- Sample values, same at base and HEAD:
  - 1280 px row-header th: padding 12/14/6/14, border-bottom 0 none, row height 61.875.
  - 1280 px td: padding-bottom 6px, border 0.
  - head-acts: flex, wrap, gap 6px, flex-end, 393.25x32.
  - 400 px th: block, padding 0, border 0.
  - 400 px td: padding-bottom 6px.
  - 400 px head-acts: 334x70.
- Does the test catch a real change? I loaded commit 4af81829 (round 1's HEAD) the same way. It reproduced round 1's regression: on the 1280 px th, padding-bottom went from 6px to 12px and border-bottom from 0 none to 1px solid. The colour was rgb(234,236,240) in light and rgb(34,39,52) in dark. The note row grew from 52.28 to 52.78. So the harness finds this kind of change, and HEAD has none.

## Other rules that select the same elements
- head-acts: `.card-head .head-acts[data-v]` is (0,3,0), down from (0,4,0). No other rule sets these properties on this element. styles.css `.card-head` targets the parent. CalendarAdmin.vue:280 is scoped to another component. The values measured the same.
- noted cells: AdminView.vue:122, 123 and 140 are the only competitors. The specificity and the order are unchanged, as shown above.

## Other checks
- Remark 1 (CurriculumAdmin.vue:88): `close` and `cancel` now come from the existing destructuring of `asking`. They are the same closures, and the template is unchanged.
- Diff stat: only RequirementGroups.vue, CurriculumAdmin.vue and an empty changeset (`---\n---`), which is exactly one new file under .changeset/.
- openapi.json, migrations, package-lock and the spec files have no diff.
- Checks pass: vue-tsc typecheck, `vitest run src/admin` (414 tests) and scripts/lint.mjs. There are no comments and no new dependency.
- `.card` and `.card-head` are classes in the part's own template, so the part is now self-contained.

## Non-blocking
- The branch now has three commits. The third, `fix(admin): keep the specificity of the noted-row rule`, corrects an earlier commit in the same batch. Its `fix` type suggests a user-visible fix, but compared with main nothing changes for a user. Squash it into 4af81829 so there is one commit per remark, as the brief asked, or rely on the squash merge.
- report.md did not exist at review time, so I could not check the implementer's stated omissions.
