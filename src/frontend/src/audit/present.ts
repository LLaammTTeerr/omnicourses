import { computed } from 'vue';
import { useAsyncLoad } from '../async-load.js';
import { groupColour, localGroupName, orderGroups } from '../curriculum/present.js';
import { groupGlyph, type GroupId } from '../groups.js';
import { LANGUAGES, type Lang } from '../locale.js';
import { fetchAudit, type AuditOutcome, type CombinedMinimumCoverage, type CourseCoverage, type CourseStatus, type DegreeAudit, type GraduationCondition, type GraduationConditionKind, type GroupCoverage, type TermSummary } from './api.js';
import type { Term } from '../terms.js';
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

export interface GroupBlock {
  key: string;
  groups: ShownGroup[];
  combined: CombinedMinimumCoverage[];
}

export function groupBlocks(audit: DegreeAudit): GroupBlock[] {
  const shown = shownGroups(audit);
  const blocks: GroupBlock[] = [];
  const placed = new Set<string>();
  for (const { group } of shown) {
    if (placed.has(group.id)) continue;
    const combined = audit.combinedMinimums.filter((c) => !placed.has(c.id) && c.groupIds.includes(group.id));
    const spanned = new Set([group.id, ...combined.flatMap((c) => c.groupIds)]);
    const groups = shown.filter((other) => spanned.has(other.group.id) && !placed.has(other.group.id));
    for (const id of [...groups.map((other) => other.group.id), ...combined.map((c) => c.id)]) placed.add(id);
    blocks.push({ key: group.id, groups, combined });
  }
  for (const c of audit.combinedMinimums) if (!placed.has(c.id)) blocks.push({ key: c.id, groups: [], combined: [c] });
  return blocks;
}

export function conditionFor(audit: DegreeAudit, kind: GraduationConditionKind, subjectId: string | null): GraduationCondition | null {
  const { met, unmet, notChecked } = audit.graduation;
  return [...unmet, ...met, ...notChecked].find((condition) => condition.kind === kind && condition.subjectId === subjectId) ?? null;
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
    if (!combined) return condition.description;
    const groups = combined.groupIds.map((id) => groupName(audit, id, lang)).filter((name) => name !== null);
    return m.combinedCondition(groups.length ? groups.join(' + ') : combined.name, combined.creditsMin);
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

const COURSE_ORDER: readonly CourseStatus[] = ['failed', 'in_progress', 'not_taken', 'passed', 'counted_in_other_group'];

export function coursesOf(group: GroupCoverage): { open: CourseCoverage[]; rest: CourseCoverage[] } {
  const sorted = [...group.courses].sort((a, b) => COURSE_ORDER.indexOf(a.status) - COURSE_ORDER.indexOf(b.status));
  const needsWork = ({ status }: CourseCoverage) => status === 'failed' || status === 'in_progress' || (status === 'not_taken' && group.kind === 'compulsory');
  return { open: sorted.filter(needsWork), rest: sorted.filter((course) => !needsWork(course)) };
}

const OWN_ROW: Partial<Record<GraduationConditionKind, (audit: DegreeAudit, id: string) => boolean>> = {
  requirement_group: (audit, id) => audit.groups.some((group) => group.id === id),
  combined_minimum: (audit, id) => audit.combinedMinimums.some((combined) => combined.id === id),
};

export const withoutOwnRow = (audit: DegreeAudit, conditions: readonly GraduationCondition[]): GraduationCondition[] =>
  conditions.filter((condition) => !(condition.subjectId && OWN_ROW[condition.kind]?.(audit, condition.subjectId)));

const SHORT_YEAR_FROM = 2;
export const termTick = ({ year, number }: Term, lang: Lang): string => `${lang === 'vi' ? 'HK' : 'T'}${number} ${String(year).slice(SHORT_YEAR_FROM)}–${String(year + 1).slice(SHORT_YEAR_FROM)}`;

const formats = new Map<string, Intl.NumberFormat>();

function format(value: number, lang: Lang, digits: Pick<Intl.NumberFormatOptions, 'minimumFractionDigits' | 'maximumFractionDigits'>): string {
  const key = `${lang}-${digits.minimumFractionDigits}`;
  let found = formats.get(key);
  if (!found) formats.set(key, (found = new Intl.NumberFormat(LANGUAGES[lang].tag, digits)));
  return found.format(value);
}

export const formatAverage = (value: number | null, lang: Lang): string => (value === null ? '–' : format(value, lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

export const formatGrade = (value: number | null, lang: Lang): string => (value === null ? '–' : format(value, lang, { minimumFractionDigits: 1, maximumFractionDigits: 2 }));
