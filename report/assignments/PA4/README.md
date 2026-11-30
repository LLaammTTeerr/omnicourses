# Project Assignment 4 (PA4) -- Construction Phase (Sprint 4)

- **Course:** Elements of Software Engineering (HCMUS)
- **Phase:** Construction (Sprint 4: Weeks 7 -- 8)
- **Period:** 16 November 2026 -- 29 November 2026
- **Due Date:** 29/11/2026
- **Total Points:** 65 points
- **Work counted:** everything on `main` up to 29/11/2026 16:30 (commit `e3cefd3`). Later work counts for next week.

---

## 1. Deliverables Checklist & Grading Rubric

| Item | Component | Pts | Source File | Deliverable PDF |
| :---: | :--- | :---: | :--- | :--- |
| **a** | **Revised SAD (v2.0)**<br>§1–4 updated from PA3 (changes in blue); §5 UML deployment diagram with each node described; §6 folder structure of the code. | 5 | `SoftwareArchitecture.tex` | `SoftwareArchitecture.pdf` |
| **b** | **Revised UI prototype**<br>The final UI design chosen: screenshots of the built app, each mapped to its use case. | 5 | `UI-Prototypes.tex`, `shots/` | `UI-Prototypes.pdf` |
| **c** | **Working software**<br>Repo, live app and GitHub Releases ([v0.8.1](https://github.com/LLaammTTeerr/omnicourses/releases/tag/v0.8.1), [Build B2](https://github.com/LLaammTTeerr/omnicourses/releases/tag/B2)); the use cases whose main flow works. | 10 | `TestReport.tex` §1 | `TestReport.pdf` |
| **d** | **Test plan and test cases**<br>All template sections; at least 5 functional test cases per use case. | 10 | `TestPlan.tex`, `TestCases.tex` | `TestPlan.pdf`, `TestCases.pdf` |
| **e** | **System test execution and report**<br>Use cases tested, environments, defects, 2–3 screenshots. | 10 | `TestReport.tex` | `TestReport.pdf` |
| **f** | **Project execution and tracking**<br>Teamwork, task board, CI, releases. The B2 construction and verification summary supports it. | 20 | Git repo, Discord board, CI; `ConstructionAndVerificationB2.tex` | `ConstructionAndVerificationB2.pdf` |
| **g** | **Weekly reports (Sprint 4)**<br>Week 7 (16/11–22/11) & Week 8 (23/11–29/11). | 5 | `../../weekly/WeeklyReport-Week07.tex`<br>`../../weekly/WeeklyReport-Week08.tex` | `WeeklyReport-Week07.pdf`<br>`WeeklyReport-Week08.pdf` |

Sources the documents draw on: `docs/analysis-and-design/` (architecture, class model, ADRs), `deploy/`, `docs/test/` (test plan, B0–B2 cases and reports, evidence).

---

## 2. Submission Package Structure

According to `PA4.pdf`:
> *"You must copy all documents to the directory named `PA4-Group[GroupId]` and compress the whole directory to the zip/rar file named `PA4-Group[GroupId].zip/.rar`."*

Build with `./build.sh pa4-package` (or `.\build.ps1 -Package pa4`). It needs the real `report/shared/meta.tex` (git-ignored) for the names and the group ID.

```text
PA4-GroupXX/
├── SoftwareArchitecture.pdf           # a: SAD v2.0
├── UI-Prototypes.pdf                  # b: final UI
├── TestPlan.pdf                       # d
├── TestCases.pdf                      # d
├── TestReport.pdf                     # c (§1) and e
├── ConstructionAndVerificationB2.pdf  # f: B2 summary
├── WeeklyReport-Week07.pdf            # g
└── WeeklyReport-Week08.pdf            # g
```
