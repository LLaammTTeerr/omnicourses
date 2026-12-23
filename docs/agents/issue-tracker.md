# GitHub calls that work on this repo

An issue's body holds the spec, and the team's Discord Sprint message links to it. Issues are public (AGENTS.md hard rule 3). Close an issue from its PR with `Closes #<n>`.

`gh issue edit` and `gh pr edit` always fail here (Projects classic). On an older `gh`, so does `view` without `--json`. Use the REST API:

```bash
R=repos/LLaammTTeerr/omnicourses
gh api -X PATCH $R/issues/<n> -f title="…" -F body=@file    # $R/pulls/<n> for a PR
gh api -X POST $R/issues/<n>/labels -f 'labels[]=<label>'   # to remove: -X DELETE $R/issues/<n>/labels/<label>
gh api -X POST $R/issues/<n>/dependencies/blocked_by -F issue_id=$(gh api $R/issues/<blocker> --jq .id)
gh api -X POST $R/issues/<parent>/sub_issues -F sub_issue_id=$(gh api $R/issues/<child> --jq .id)
gh issue list --state open --limit 1000                     # the default stops at 30
```

- An issue about an academic rule gets `ready-for-agent` only when its body cites the regulation clause (hard rule 1).
- Merging anything into `main` updates the Version Packages PR and dismisses its approvals. CI does not run on that PR until you close and reopen it.
