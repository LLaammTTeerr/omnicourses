import { courseName, groupColour, localGroupName, orderGroups } from '../curriculum/present.js';
import { groupShort } from '../groups.js';
import type { Lang } from '../locale.js';
import type { PlanIssueKind } from '../plans/api.js';
import { capOf, ISSUE_KINDS_SHOWN, meter } from '../plans/issue-view.js';
import type { BoardTerm, BoardTile } from '../plans/PlanBoard.vue';
import type { PLANNER_MESSAGES } from '../plans/messages.js';
import { termKey, termName, weekOneOf } from '../terms.js';
import type { SharedCurriculum, SharedGroupCoverage, SharedPlacement, SharedPlan, SharedPlanCoverage, SharedPlanIssue, SharedPlanTerm } from './api.js';
import type { SHARING_MESSAGES } from './messages.js';

export type PlannerText = (typeof PLANNER_MESSAGES)[Lang];
export type SharingText = (typeof SHARING_MESSAGES)[Lang];

export interface IssueLists {
  byKind: Record<PlanIssueKind, SharedPlanIssue[]>;
  listed: SharedPlanIssue[];
  violationCount: number;
}

export function wordIssue(planner: PlannerText, issue: SharedPlanIssue, lang: Lang): string {
  const groupName = issue.requirementGroupName ? localGroupName({ name: issue.requirementGroupName, nameEn: issue.requirementGroupNameEn ?? null }, lang) : null;
  const requirementName = () => groupName ?? issue.combinedMinimumName ?? null;
  return planner.issue[issue.code](issue, { requirementName });
}

function buildTile(placement: SharedPlacement, issues: SharedPlanIssue[], lang: Lang, planner: PlannerText): BoardTile {
  const slot = placement.kind === 'slot';
  const requirement = placement.requirementGroupName;
  const group = requirement ? groupColour({ name: requirement, kind: slot ? 'elective' : 'compulsory' }) : null;
  const groupName = requirement ? localGroupName({ name: requirement, nameEn: placement.requirementGroupNameEn }, lang) : planner.slotGroupUnknown;
  const name = placement.nameVi === null ? null : courseName({ nameVi: placement.nameVi, nameEn: placement.nameEn }, lang);
  return {
    hook: `placement-${placement.courseCode ?? 'slot'}`,
    code: slot ? (group ? groupShort(group, lang) : planner.electives) : (placement.courseCode ?? '?'),
    name: slot ? groupName : name,
    credits: placement.credits,
    group,
    vacant: slot,
    issues: [...issues.filter((i) => i.kind === 'violation'), ...issues.filter((i) => i.kind === 'flag')],
  };
}

function buildTerm(entry: SharedPlanTerm, allIssues: readonly SharedPlanIssue[], lang: Lang, planner: PlannerText): BoardTerm {
  const key = termKey(entry.term);
  const inTerm = allIssues.filter((i) => i.term !== null && termKey(i.term) === key);
  const wholeTerm = inTerm.filter((i) => i.position === null);
  return {
    key,
    hook: `term-${key}`,
    name: termName(entry.term, lang),
    when: planner.termWeekOne(weekOneOf(entry.term)),
    summer: entry.kind === 'summer',
    load: {
      atLeast: wholeTerm.some((i) => i.code === 'load_not_checked'),
      caps: entry.caps ? planner.caps(entry.caps.min, entry.caps.max) : planner.capsUnknown,
      credits: entry.credits,
      max: entry.caps?.max ?? null,
    },
    meter: meter(entry, entry.credits),
    cap: capOf(inTerm, entry.credits),
    issues: wholeTerm,
    tiles: entry.placements.map((placement, index) => buildTile(placement, inTerm.filter((i) => i.position === index), lang, planner)),
  };
}

export const buildBoard = (plan: SharedPlan, lang: Lang, planner: PlannerText): BoardTerm[] => plan.terms.map((term) => buildTerm(term, plan.issues, lang, planner));

export const curriculumMeta = ({ program, cohortYear, code }: SharedCurriculum, lang: Lang, sharing: SharingText): string =>
  [`${courseName(program, lang)} (${program.code})`, sharing.cohort(cohortYear), sharing.curriculumCode(code)].join(' · ');

export const withheldTitles = (plan: SharedPlan, planner: PlannerText): string[] => plan.issueCodesNotShown.map((code) => planner.issueTitle[code]);

export function issueLists(issues: readonly SharedPlanIssue[]): IssueLists {
  const placed = issues.filter((i) => i.term !== null);
  const byKind = Object.fromEntries(ISSUE_KINDS_SHOWN.map((kind) => [kind, placed.filter((i) => i.kind === kind)])) as IssueLists['byKind'];
  return { byKind, listed: [...byKind.violation, ...byKind.flag], violationCount: byKind.violation.length };
}

export const orderedGroups = (coverage: SharedPlanCoverage): SharedGroupCoverage[] => orderGroups(coverage.groups);

export const shortCount = (coverage: SharedPlanCoverage): number =>
  [...coverage.groups, ...coverage.combinedMinimums].filter((g) => !g.met).length;
