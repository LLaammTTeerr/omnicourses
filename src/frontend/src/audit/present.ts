import { computed } from 'vue';
import { useAsyncLoad } from '../async-load.js';
import { finishOption, groupColour, localGroupName, orderGroups } from '../curriculum/present.js';
import { groupGlyph, type GroupId } from '../groups.js';
import { LANGUAGES, type Lang } from '../locale.js';
import { fetchAudit, type AuditOutcome, type CourseStatus, type DegreeAudit, type GraduationCondition, type GraduationConditionKind, type GroupCoverage, type TermSummary } from './api.js';
import type { AUDIT_MESSAGES } from './messages.js';

type Messages = (typeof AUDIT_MESSAGES)[Lang];

export const readyAudit = (outcome: AuditOutcome | null): DegreeAudit | null => (outcome?.status === 'ready' ? outcome.audit : null);

export function useAudit() {
  const load = useAsyncLoad('the degree audit', () => fetchAudit());
  return { ...load, audit: computed(() => readyAudit(load.data.value)) };
}

export interface ShownGroup {
  group: GroupCoverage;
  colour: GroupId;
  glyph: string;
}

export function shownGroups(audit: DegreeAudit): ShownGroup[] {
  return orderGroups(audit.groups).map((group) => {
    const colour = groupColour(group);
    return { group, colour, glyph: groupGlyph(colour) };
  });
}

export function conditionFor(audit: DegreeAudit, kind: GraduationConditionKind, subjectId: string | null): GraduationCondition | null {
  const { met, unmet, notChecked } = audit.graduation;
  return [...unmet, ...met, ...notChecked].find((condition) => condition.kind === kind && condition.subjectId === subjectId) ?? null;
}

export function combinedNamesOf(audit: DegreeAudit, groupId: string): string[] {
  return audit.combinedMinimums.filter((combined) => combined.groupIds.includes(groupId)).map((combined) => combined.name);
}

export const hasCreditsLeftOutOfLoad = (term: TermSummary): boolean => term.loadCredits < term.credits;

export function hasPassedCreditsLeftOut(term: TermSummary): boolean {
  const passingAttemptCredits = term.attempts.reduce((credits, attempt) => (attempt.passed ? credits + attempt.credits : credits), 0);
  return passingAttemptCredits > term.passedCredits;
}

export function groupName(audit: DegreeAudit, id: string | null, lang: Lang): string | null {
  const group = audit.groups.find((g) => g.id === id);
  return group ? localGroupName(group, lang) : null;
}

export function conditionLabel(audit: DegreeAudit, condition: GraduationCondition, m: Messages, lang: Lang): string {
  if (condition.kind === 'requirement_group') return groupName(audit, condition.subjectId, lang) ?? condition.description;
  if (condition.kind === 'combined_minimum') {
    const combined = audit.combinedMinimums.find((c) => c.id === condition.subjectId);
    return combined ? m.combinedCondition(combined.name, combined.creditsMin) : condition.description;
  }
  if (condition.kind === 'total_credits') return m.totalCondition(audit.credits.totalRequired);
  return m.conditions[condition.kind] ?? condition.description;
}

const ANCHOR_PREFIXES: Partial<Record<GraduationConditionKind, string>> = { requirement_group: 'group', combined_minimum: 'combined' };
const GRADUATION_ANCHOR = '#graduation';

export function conditionAnchor(condition: GraduationCondition): string {
  const prefix = ANCHOR_PREFIXES[condition.kind];
  return prefix && condition.subjectId ? `#${prefix}-${condition.subjectId}` : GRADUATION_ANCHOR;
}

export const withoutOwnCondition = (audit: DegreeAudit, group: GroupCoverage): boolean => conditionFor(audit, 'requirement_group', group.id) === null;

const NOT_PASSED: readonly CourseStatus[] = ['not_taken', 'failed', 'in_progress'];

export function notPassedByStatus(group: GroupCoverage): { status: CourseStatus; codes: string[] }[] {
  if (group.kind !== 'compulsory') return [];
  return NOT_PASSED.map((status) => ({ status, codes: group.courses.filter((course) => course.status === status).map((course) => course.code) })).filter(
    (bucket) => bucket.codes.length > 0,
  );
}

const PASSED: readonly CourseStatus[] = ['passed', 'counted_in_other_group'];

export function unfinishedOptions(group: GroupCoverage, lang: Lang): string | null {
  if (group.met || !group.options.length || group.options.some((option) => option.passed)) return null;
  const passed = new Set(group.courses.filter((course) => PASSED.includes(course.status)).map((course) => course.code));
  const options = group.options.map(({ courseCodes, started }) => ({ courseCodes, started, left: courseCodes.filter((code) => !passed.has(code)) }));
  return finishOption(options, lang);
}

export function share(part: number, whole: number | null): number {
  if (!whole || whole <= 0) return 0;
  return Math.max(0, Math.min(100, (part / whole) * 100));
}

const scoreFormats = new Map<Lang, Intl.NumberFormat>();

export function formatScore(value: number | null, lang: Lang): string | null {
  if (value === null) return null;
  let format = scoreFormats.get(lang);
  if (!format) scoreFormats.set(lang, (format = new Intl.NumberFormat(LANGUAGES[lang].tag, { maximumFractionDigits: 2 })));
  return format.format(value);
}

