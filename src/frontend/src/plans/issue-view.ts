import type { IconName } from '../shell/icons.js';
import { sameTerm, type Term } from '../terms.js';
import type { PlanIssue, PlanIssueCode, PlanIssueKind, PlanTermLoad } from './api.js';
import { placedViolations, type AttachedIssues } from './board.js';

export const ISSUE_KINDS_SHOWN = ['violation', 'flag', 'unknown'] as const satisfies readonly PlanIssueKind[];

export const KIND_STYLE: Record<PlanIssueKind, { icon: IconName; tone: 'bad' | 'warn' | 'line' }> = {
  violation: { icon: 'alert', tone: 'bad' },
  flag: { icon: 'info', tone: 'warn' },
  unknown: { icon: 'info', tone: 'line' },
};

export function strongest(issues: readonly Pick<PlanIssue, 'kind'>[] | undefined): PlanIssueKind | null {
  for (const kind of ISSUE_KINDS_SHOWN) if (issues?.some((issue) => issue.kind === kind)) return kind;
  return null;
}

export const BAR_CODES: ReadonlySet<PlanIssueCode> = new Set(['load_above_maximum', 'load_below_minimum']);

export type CapState = 'under' | 'over' | 'ok' | '';

export interface Meter {
  kept: number;
  added: number;
  credits: number;
  min: number | null;
  max: number;
}

export const clause = (citation: string) => /Điều\s+[\w.]+/.exec(citation)?.[0] ?? null;

export function capOf(issues: readonly Pick<PlanIssue, 'code'>[], credits: number): CapState {
  if (issues.some((i) => i.code === 'load_above_maximum')) return 'over';
  if (issues.some((i) => i.code === 'load_below_minimum')) return 'under';
  return credits > 0 ? 'ok' : '';
}

export function toneOf(issues: readonly Pick<PlanIssue, 'kind'>[]): string {
  const kind = strongest(issues.filter((i) => i.kind !== 'unknown'));
  return kind ? `has-${kind}` : '';
}

export function meter(load: PlanTermLoad | null, base: number): Meter | null {
  if (!load?.caps) return null;
  return {
    kept: Math.min(base, load.credits),
    added: Math.max(0, load.credits - base),
    credits: load.credits,
    min: load.caps.min,
    max: load.caps.max,
  };
}

export interface UnknownGroup {
  code: PlanIssueCode;
  places: { term: Term | null; courses: string[] }[];
}

export function groupUnknowns(issues: readonly Pick<PlanIssue, 'code' | 'term' | 'courseCode'>[]): UnknownGroup[] {
  const groups = new Map<PlanIssueCode, UnknownGroup>();
  for (const { code, term, courseCode } of issues) {
    const group = groups.get(code) ?? { code, places: [] };
    groups.set(code, group);
    let place = group.places.find((known) => known.term === term || sameTerm(known.term, term));
    if (!place) group.places.push((place = { term, courses: [] }));
    if (courseCode) place.courses.push(courseCode);
  }
  return [...groups.values()];
}

export interface IssueBlock<T> {
  id: string;
  code: PlanIssueCode;
  kind: PlanIssueKind;
  citations: string[];
  rows: T[];
}

export function groupByCode<T extends { issue: Pick<PlanIssue, 'code' | 'kind' | 'citation'> }>(entries: readonly T[]): IssueBlock<T>[] {
  const blocks = new Map<string, IssueBlock<T>>();
  for (const entry of entries) {
    const { code, kind, citation } = entry.issue;
    const id = `${kind}|${code}`;
    const block = blocks.get(id) ?? { id, code, kind, citations: [], rows: [] };
    blocks.set(id, block);
    block.rows.push(entry);
    if (!block.citations.includes(citation)) block.citations.push(citation);
  }
  return [...blocks.values()].sort((a, b) => ISSUE_KINDS_SHOWN.indexOf(a.kind) - ISSUE_KINDS_SHOWN.indexOf(b.kind));
}

export const placedIssues = (attached: AttachedIssues | null | undefined): PlanIssue[] => attached?.report.issues.filter((issue) => issue.term !== null) ?? [];

export const violationsIn = (attached: AttachedIssues | null | undefined): PlanIssue[] => (attached ? placedViolations(attached.report) : []);
