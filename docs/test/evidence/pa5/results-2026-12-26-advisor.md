# PA5 advisor cases, rerun of 26 December 2026

- Why: the run of [4 December](results-2026-12-04.md) left TC-PA5-UC08-5 to 8 blocked, because staging had no AI key. It has one now.
- Build: staging on `c36f82db`, the same commit as production. Model: `claude-sonnet-5-5`.
- Run: 26 December 2026, 21:49 Vietnam time, by the SWE Bot (Claude Code) with [`a-pa5-advisor.mjs`](a-pa5-advisor.mjs), `RUN=r4`. Output: [`a-pa5-advisor-output-r4.txt`](a-pa5-advisor-output-r4.txt). Results: [`a-pa5-advisor-results-r4.json`](a-pa5-advisor-results-r4.json).
- Account: synthetic `pa5-r4-adv1@example.com`. It stays on staging, like the accounts of the first run.

| Case | Script | Note |
| --- | --- | --- |
| TC-PA5-UC08-1 to 4 | Passed | The same results as on 4 December |
| TC-PA5-UC08-5 | Passed | Shows the catalogue facts of CS469 and CS470, the clause that defines a prerequisite, and the badge, as the case asks. It does not say that CS470 needs CS469: [#845](https://github.com/LLaammTTeerr/omnicourses/issues/845) |
| TC-PA5-UC08-6 | Passed | Cites Điều 7, khoản 2 and shows no fact from the record. The AI's own explanation was withheld (`number`) |
| TC-PA5-UC08-7 | Passed | The plan is unchanged, and the reply says that the student registers on the school portal |
| TC-PA5-UC08-8 | Passed | Shows CS160 with its grade and 4 of 163 credits |
| TC-PA5-UC08-9 | Not run | It checks the answer while no provider responds. Its result of 4 December stands |

**The script changed in two places.** It now waits 4 seconds before each question, because the API allows 5 questions in 15 seconds since the first run; a run without the wait (`r3`) got 429 answers, reached no model, and is not committed. TC-PA5-UC08-9 is recorded only when the provider is unavailable. No expected result changed.

A person still has to confirm these verdicts.
