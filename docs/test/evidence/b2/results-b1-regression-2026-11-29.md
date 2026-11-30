# B1 regression on B2, leftovers: DEP-01f (and DEP-01e, GUIDE-01o's second reader), 29 November 2026

Tester: Dũng, with Claude Code. These are working notes and raw results, not the B2 report. Times are UTC; Vietnam time is UTC+7. They finish row B1REG-§8 of [B2 cases §12](../../test-cases-b2.md#12-b1-regression-on-b2), which [results-b1-regression-2026-11-28.md](results-b1-regression-2026-11-28.md#8-b0-cases-run-on-b1) left open: DEP-01f waited for the B2 tag, and DEP-01e and GUIDE-01o's second reader need a second tester on another network.

## DEP-01f: the tag, its deploy run and the tested commit, 03:12Z

B0 cases' DEP-01f, with `B2` in place of `B0` (B1 cases §8).

| Source | Command | Commit |
| --- | --- | --- |
| The `B2` tag | `git rev-parse 'B2^{commit}'` (a lightweight tag) | `f3479ac394635889847321156719397b204439a6`, "refactor(curriculum-admin): put each admin DTO file beside its service (#263)" |
| The deploy run that created it | `gh run view 46151940618 --json headSha` ("Deploy", `workflow_dispatch` on `main`, 28 November 13:54:33Z, **success**). Its `tag` job's log: `git tag "$TAG" "$SHA"`, then `* [new tag] B2 -> B2` at 13:55:06Z | `f3479ac394635889847321156719397b204439a6` |
| The tested commit | `git ls-remote origin refs/heads/staging` at 03:12Z: staging serves `f3479ac` since deploy run 46151940203 (28 November, 13:54Z). The last runs of the B2 report (ADM-07a–j, 29 November, [`results-2026-11-29-f3479ac.md`](results-2026-11-29-f3479ac.md); the administration screens and OPS-01 on 28 November) ran on it; the earlier ones were carried over (B2 report §6 item 1). `/api/health` answers `{"status":"ok","database":"up"}`, without a commit, and the footer has no build field (`shell/PublicFooter.vue`), so the branch is what names the commit. | `f3479ac394635889847321156719397b204439a6` |

`git diff --stat f3479ac f3479ac` lists nothing. **Passed**: the tag, its deploy run and the tested commit are the same commit.

## DEP-01e and GUIDE-01o's second reader

Not run yet. Both need a second tester on another network at the same time as Dũng's burst (DEP-01e: Y signs in while X's AUTH-01o burst is refused; GUIDE-01o: Y opens **Guides** while X's 121 requests are refused). Asked of Thắng or Hoà on 29 November. Run on 30 November with Thắng, both passed: [results-b1-regression-2026-11-30.md](results-b1-regression-2026-11-30.md).
