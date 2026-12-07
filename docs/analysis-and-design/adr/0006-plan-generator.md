# ADR 0006: How the plan generator builds a plan

- Status: accepted; the planner is built for APCS only (7 December 2026, note below). Accepted on 9 November 2026; F6 is formally rescoped beyond B3 ([design differences](../design-differences.md)).
- Amended by: [ADR 0012](0012-credit-caps-by-training-type.md) (credit caps and terms by training type)
- Date: 2026-10-28
- Deciders: Lâm (owner of `plan-generator`)
- Reviewer: Triết (rule engine interface), Hoà (plans API, how reasons are shown)

## Context

F6 (Vision §5) builds a plan for the student. [ADR 0003](0003-language-model-scope.md) makes it a deterministic planner over Triết's rule engine, with a model only filling the planning-goal form. The Performance NFR (Vision §6) asks for a plan "in under 30 seconds with visible progress". UC-07 §8 leaves three questions to this ADR: the search method, what happens at the 30-second limit (A8), and whether a model summarises the result.

The planner takes the student's transcript, their curriculum and a planning goal. It returns a plan from the next term to graduation with a reason for every placement (UC-07 step 8). AGENTS.md hard rule 1 splits the work: the planner chooses *where* each course goes, and the rule engine answers *whether* it may go there. The planner holds no academic rule of its own: no prerequisite, offering term, credit cap or requirement coverage.

The rule engine isn't built yet (callable functions due 29 Nov), and the curriculum schema (#23) is still changing. So this ADR states what the planner needs from the engine in glossary terms, not table names.

## Decisions

| Decision | Alternatives rejected | Evidence |
| --- | --- | --- |
| **Fill terms one at a time, most urgent course first.** For each term, the planner asks the engine which remaining courses may be placed there and adds them in priority order until the term reaches the student's credits per term. Priority is the **length of the longest prerequisite chain that starts at the course** (for an OR prerequisite, the shorter branch), so long chains start early. Ties go to the student's courses to take, then to the lower course code. | Integer programming or CP-SAT solver; backtracking search; the model places courses (forbidden by ADR 0003) | This is the critical-path heuristic from list scheduling (Hu 1961; Graham 1969). Those papers prove bounds only for simpler settings (equal-length jobs, identical machines), so here it is a heuristic with no optimality guarantee. In exchange, each placement has a one-line reason, and the work is about terms × courses engine calls (≈ 16 × 150 for APCS), each one deterministic. A solver could find shorter plans, but it needs a native dependency (OR-Tools has no official Node binding), its running time is hard to bound, and it can't say why a course sits where it does. |
| **Electives are picked from the engine's list.** For each requirement group the engine reports as short, the planner picks among the courses the engine says count for it. Order: courses to take first, then courses that need nothing more before them, then the shortest prerequisite chain, then the lower course code. Courses to avoid are skipped unless the group can't be filled without them. After each pick the planner asks the engine again, until the engine reports the group as covered. | The planner counts credits against the group itself | Coverage is a rule (hard rule 1). The order of picks is a preference, not a rule, so the planner owns it. |
| **A compulsory course the student wants to avoid is placed anyway** (UC-07 A6), with the reason "compulsory: every student of the cohort must pass it". | Drop it and report the plan as incomplete | UC-07 A6. The engine's coverage report is what marks the course compulsory. |
| **Credits per term come from the goal, capped by the engine.** The planner never places more than the engine's credit cap for the term. When the goal asks for more than the cap allows, the plan says which part of the goal it could not meet and cites the cap the engine returned (UC-07 A4). | The planner clamps to the published 14–25 / 12 itself | The credit cap is published per program (GLOSSARY: Credit cap) and is a rule. *Amended 9 November 2026 ([ADR 0012](0012-credit-caps-by-training-type.md)):* the caps depend on the program's training type (10–22 in every term for APCS; 14–25 and at most 12 in summer for đại trà), which is one more reason the planner asks the engine. ADR 0012 only flags a load outside the caps, because a petition can allow it; keeping a generated plan inside them is the planner's choice, not a rule. |
| **Summer terms are used only when needed.** The planner first plans main terms only. If that misses the target graduation term, it plans again with summer terms allowed and keeps whichever plan graduates earlier. A what-if scenario that adds a summer term (UC-06) turns them on from the start. *Amended 9 November 2026 ([ADR 0012](0012-credit-caps-by-training-type.md)):* this applies to đại trà programs only. A Tiên tiến, Liên kết or Chất lượng cao program, APCS among them, has three main terms a year and no summer term, so the planner fills term 3 like terms 1 and 2. Which kind a term is comes from the engine. | Always use summer terms; never use them | The planning-goal form has no summer field. Students don't expect summer courses unless they need them. |
| **Courses in progress stay in their current term**, as part of the plan, so the engine judges later placements against them like any planned course. The plan lists them under "assumes these are passed". | Mark them passed in the transcript; leave them out | The planner never edits the transcript. Whether a course in progress meets a prerequisite (a minimum grade, say) stays the engine's answer. Failing one is a what-if scenario (UC-06). |
| **The internship term holds what the engine allows.** The goal sets the internship term. The engine says which course is the internship and what credit cap applies in that term. | The planner reserves the whole term for the internship | Which courses may share a term with the internship is a curriculum rule. Open until Thắng's seed data shows how APCS states it. |
| **An unreachable target still gives a plan** (UC-07 A5): the earliest estimated graduation term the planner found, plus the violations the engine returned for the courses that pushed it later. | Refuse and return nothing | The student sees why the target can't be met, in the engine's words, and can change the goal. |
| **The draft is validated as a whole, and every violation is shown.** The engine's `validate`, the same check F5 runs live, reviews the finished plan. A violation it finds is listed on the plan, never hidden. Tests on synthetic curricula assert that ordinary goals give no violations. | Hide plans that have violations | The student and the tests both see what the engine sees. |
| **Reasons are codes with parameters**, e.g. `{ code: 'prerequisite_passed', course: 'CSC10002', term }`. The UI renders them in Vietnamese and English. | Sentences built on the server | The UI is bilingual (#13), and Hoà owns the wording. Tests compare codes, not prose. |
| **No model summary, for now.** The reasons are the explanation. | A model summary of the reasons, which ADR 0003 allows ("explains the result") | A second model call per plan costs money and can misstate a rule in fluent prose. Revisit if students find the reasons too terse. |
| **At the 30-second limit, return the best plan found so far, never nothing.** The method above is expected to take well under a second, so v1 has no limit of its own. The client shows progress, mostly for the goal box's model call (up to 30 s, ADR 0003), and cancels by dropping the request. | Stop and ask the student to relax the goal | Performance NFR (Vision §6). The real cost depends on the engine; it is measured on the APCS seed (8 Nov) before Sprint 5. |
| **A pure function behind one endpoint.** `generatePlan(goal, rules)` has no database access. One endpoint returns the unsaved plan, and the student saves it through Hoà's plans API (UC-07 step 10). | The planner saves the plan itself | Ownership stays split as in ADR 0003. Unit tests run on synthetic curricula with a fake engine. |

### Review decisions (9 November 2026)

Decided under Lâm's standing delegation to the project's AI assistant:

1. **Greedy, not a solver.** Accepted. A plan may graduate one term later than the best possible; the ADR calls the method a heuristic, and every placement keeps its one-line reason.
2. **No model summary.** Accepted. The reasons are the explanation, so there is no extra model call per plan and no prose that could misstate a rule.
3. **Summer terms only when needed.** Accepted. The planning-goal form gets **no** summer field: the planner adds summer terms only when main terms miss the target, and after saving, the student can still move or remove them by editing the plan (F5). Under ADR 0012, decided the same day, this concerns đại trà programs only: APCS's term 3 is a main term.
4. **Courses in progress stay in their current term** and are listed under "assumes these are passed". Accepted.

## What the planner needs from the rule engine

This is a proposal for Triết, and the names are placeholders. The engine is bound to one student once, so no call has to repeat the transcript and the curriculum. Every function is deterministic and has no side effects.

```ts
interface StudentRules {                        // from RulesService.forStudent(transcript, curriculum)
  remainingRequirements(plan): RequirementGap[];  // per requirement group: compulsory courses left, credits short, eligible courses
  prerequisitesOf(course): PrerequisiteExpression; // AND/OR, for ranking chains
  canPlace(course, term, plan): Violation[];      // [] = allowed; prerequisites and offering terms
  creditCap(term, plan): { min: number; max: number };
  internshipCourse(): Course | null;
  validate(plan): Violation[];                    // the same check F5 uses live
  estimatedGraduationTerm(plan): Term | null;
}
```

## Consequences

- The planner holds no academic rule. When a rule changes, only the engine changes.
- The planner can be built and tested before the real engine exists, against a fake `StudentRules` over a synthetic curriculum.
- Plans may not be the shortest possible. Greedy packing, the order of elective picks and terms with limited offerings can each cost a term. If the APCS seed shows real losses, a search that swaps placements can be added later, under the same 30-second rule.
- Terms are written as in ADR 0009 (term encoding, #29).
- Open:
  - how the APCS curriculum states the internship term's rules (row above);
  - the engine's cost per call, to be measured on the APCS seed.

## Notes

- 2026-12-07 (SWE Bot review of #441; written up by an agent): **The endpoint's contract is published before the planner** as `POST /plans/generate` (`plans/plan-generator.dto.ts`), so the screen can start. Until the planner ships it answers 501 `plan_generator_not_built` to every goal that passes validation. Where the contract differs from this ADR or makes it more precise:
  - **APCS only.** The first planner covers APCS (ADR 0012's main-term-only case), so summer terms never come up. Another program answers 409 `program_not_supported`; no onboarding answers 409 `onboarding_required`; no curriculum answers 409 `curriculum_not_found`, as the degree audit does.
  - **Terms.** The plan starts with the current term, holding only its courses in progress ("courses in progress stay in their current term"), then plans from the next term, as UC-07 step 7 says.
  - **The goal's inputs.** The target graduation term takes onboarding's range (the current term up to 8 academic years ahead), so a term the form takes from the student is in the same range; unlike onboarding, the generator also refuses a target that has passed, which onboarding keeps once saved. A course both to take and to avoid is refused. Once the planner ships, a code the catalog does not have is refused with 400 `unknown_course`. A catalog course to take that the engine counts toward no requirement group of the student's curriculum is listed as left out (`not_in_curriculum`), not placed.
  - **Reasons are objects:** `{ code, courseCode, term, requirementGroupId }`, each parameter null when the code names none, on every placement and every left-out entry. Codes and parameters can be added later without breaking a screen.
  - **Open, for PR 2 (#441 review; done 7 December, below):** the goal has no internship term yet (it will arrive optional or nullable); the response does not yet report an unmet goal (UC-07 A4, A5) or the estimated graduation term (UC-07 step 8). Each is a new field, added before the planner ships.
- 2026-12-07 (SWE Bot's PR 2 brief and its review of #442; written up by an agent): **The planner is built for APCS** (`plans/plan-generator.ts`, a pure function the service calls after loading the student's curriculum and transcript). How it applies this ADR:
  - **The goal.** It now takes `internshipTerm` (optional or null, in onboarding's range). The response adds `estimatedGraduationTerm` and `goalNotMet`: `credits_per_term_above_cap` and `credits_per_term_below_minimum`, each with the engine's limit and citation (UC-07 A4); `target_not_reachable` with the load the plan keeps to (cited when it is the engine's cap) and the courses placed after the target (A5); and `graduation_not_reached` when, with the plan completed, the engine still reports a requirement not covered. A load below the minimum is honoured and reported, not raised; whether to raise it is a question for the Project Lead. The 501 is gone.
  - **Selection.** Every compulsory course not passed or in progress, in curriculum order (group name, then course code, as the engine reads them); then the courses to take; then, while the engine's projection of the plan (`projectedAudit`, the one the plan check uses) reports an elective group, a combined minimum or the cohort total short, the first course the engine reports the gap smaller with, tried in this order: not on the avoid list before on it; counted in the gap's groups before counted elsewhere (a group that overflows into the gap, as APCS (A) electives into (C)); needs nothing more before it; curriculum order. So an avoided course is picked only when no course off the avoid list closes the gap, and it carries its own reason, `avoided_but_needed`. An avoided compulsory course is placed anyway, as `compulsory`. A gap no course closes gets slots of the credits it lacks, at most 30 credits each.
  - **Prerequisites.** A prerequisite the engine lists is placed ahead of the course that needs it, even when avoided (`prerequisite`). This is "most urgent first" in its simplest form: with CS469 before CS470 the only APCS rule, no chain is longer than two.
  - **Terms.** From the term after the current one (or after the last term with a course in progress), each term takes the next courses in order that the engine allows there (prerequisites met by earlier terms, offering terms) and that fit the load: the goal's credits per term, never more than the engine's cap. A course larger than the goal gets a term of its own, within the cap. A term the engine calls a summer term is not planned. At most 30 terms; a course no term takes is left out (`no_term_found`). An elective that no term of the plan offers is left out the same way, and selection runs again without it, so another course the engine counts takes its place. Courses in progress in the current term stay there, ordered by code; one in progress in an earlier term is assumed passed and reported (`in_progress_in_earlier_term`), since the board holds no past term.
  - **Internship.** No rule says which course is the internship or what its term may hold, so the planner reserves nothing and reports a chosen internship term as `internship_rule_not_decided`. CS404 (*Thực tập thực tế*) is an ordinary elective of group (C) for the planner until a person decides otherwise.
  - **Known limits.** The graduation project or thesis can land before the last term, because groups are filled in curriculum order; greedy filling can leave the last term light (a `load_below_minimum` flag). Neither is a rule, and both can be moved by editing the saved plan (F5). The engine does not model the APCS graduation options (CS468, or CS469 with CS470): a student who passed CS469 gets CS468, and the engine counts CS469's 5 credits that the printed note (ii) does not recognise without CS470. Whether the engine should model the options is a question for the Project Lead.
