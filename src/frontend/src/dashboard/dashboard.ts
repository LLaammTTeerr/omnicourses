import type { CalendarEvent } from '../calendar/api.js';
import type { BarTone } from '../components/ProgressBar.vue';
import type { GroupId } from '../groups.js';
import type { Lang } from '../locale.js';
import type { Plan, PlanTerm } from '../plans/api.js';
import { sameTerm, termKey, type Term } from '../terms.js';
import type { Course } from '../curriculum/api.js';
import type { CombinedMinimumCoverage, DegreeAudit, TermAttempt, TermCombinedMinimumCoverage, TermCourseCoverage, TermGroupCoverage, TermKind, TermSummary } from '../audit/api.js';
import { groupBlocks, unfinishedOptions, type ShownGroup } from '../audit/present.js';
import { completeOption, courseName } from '../curriculum/present.js';

export type Colour = GroupId | 'none';

export const colourClass = (colour: Colour): string => `g-${colour}`;
export const barTone = (colour: Colour): BarTone => (colour === 'none' ? 'neutral' : colour);

interface RowFields {
  key: string;
  hash: string;
  name: string;
  nameEn: string | null;
  required: number | null;
  compulsory: boolean;
  block: string;
  groupIds: string[];
  codes: string[];
}
export interface GroupRow extends RowFields {
  kind: 'group';
  colour: GroupId;
}
export interface TogetherRow extends RowFields {
  kind: 'together';
  colour: 'none';
}
export type Row = GroupRow | TogetherRow;

export interface CourseLine {
  code: string;
  name: string;
  credits: number;
  grade: number | null;
  retaken: boolean;
}

export interface TodoTerm {
  term: Term;
  credits: number;
  lines: (CourseLine | { slot: true; credits: number })[];
}

export interface RowState {
  row: Row;
  d: number;
  c: number;
  left: number | null;
  cur: CourseLine[];
  fail: CourseLine[];
  todo: TodoTerm[];
  unplaced: number | null;
  missing: CourseLine[];
  options: string | null;
  done: CourseLine[];
}

export interface TermCourse {
  code: string;
  name: string;
  credits: number;
  colour: Colour;
  rowHash: string | null;
  result: TermAttempt['result'];
  grade: number | null;
  failed: boolean;
  inProgress: boolean;
}

export interface Snapshot {
  index: number;
  live: boolean;
  term: Term;
  summary: TermSummary | null;
  rows: RowState[];
  passed: number;
  courses: TermCourse[];
}

export type CellState = 'done' | 'fail' | 'cur' | 'todo';

export interface StripCell {
  code: string;
  name: string;
  credits: number;
  colour: Colour;
  state: CellState;
}

export interface StripTerm {
  term: Term;
  index: number | null;
  now: boolean;
  cells: StripCell[];
  credits: number;
  average: number | null;
}

export interface Standing {
  towardTotal: number;
  remaining: number | null;
  groups: readonly TermGroupCoverage[];
  combinedMinimums: readonly TermCombinedMinimumCoverage[];
}

export interface DashboardInput {
  audit: DegreeAudit;
  plan: Plan | null;
  today: Term;
  catalog?: ReadonlyMap<string, Course>;
}

const compare = (a: Term, b: Term) => a.year - b.year || a.number - b.number;

const STANDARD_SUMMER_TERM_NUMBER = 3;

export function termKindOf(trainingType: DegreeAudit['trainingType'], number: Term['number']): TermKind | null {
  if (trainingType === null) return null;
  return trainingType === 'standard' && number === STANDARD_SUMMER_TERM_NUMBER ? 'summer' : 'main';
}
const sum = (list: readonly { credits: number }[]) => list.reduce((total, x) => total + x.credits, 0);

export class Dashboard {
  readonly rows: Row[];
  readonly history: TermSummary[];
  readonly liveTerm: Term;
  private readonly live: TermSummary | null;
  private readonly placed = new Map<string, Term>();

  constructor(private readonly input: DashboardInput) {
    this.rows = rowsOf(input.audit);
    for (const t of input.plan?.terms ?? []) for (const p of t.placements) if (p.kind === 'course' && p.courseCode) this.placed.set(p.courseCode, t.term);
    this.liveTerm = liveTermOf(input.audit.terms, input.today);
    this.history = input.audit.terms.filter((t) => compare(t.term, this.liveTerm) < 0).sort((a, b) => compare(a.term, b.term));
    this.live = input.audit.terms.find((t) => sameTerm(t.term, this.liveTerm)) ?? null;
  }

  get nowIndex(): number {
    return this.history.length;
  }

  kindOf(term: Term): TermKind | null {
    return termKindOf(this.input.audit.trainingType, term.number);
  }

  termAt(index: number): Term {
    return index === this.nowIndex ? this.liveTerm : this.history[index]!.term;
  }

  standingAt(index: number): Standing {
    if (index === this.nowIndex) {
      const { credits, groups, combinedMinimums } = this.input.audit;
      return { towardTotal: credits.towardTotal, remaining: credits.remaining, groups, combinedMinimums };
    }
    const t = this.history[index]!;
    return { towardTotal: t.cumulativeTowardTotal, remaining: t.cumulativeRemaining, groups: t.cumulativeGroups, combinedMinimums: t.cumulativeCombinedMinimums };
  }

  name(code: string, lang: Lang): string {
    const c = coverageOf(this.input.audit, code);
    if (c) return courseName(c, lang);
    const catalogued = this.input.catalog?.get(code);
    if (catalogued) return courseName(catalogued, lang);
    return this.input.audit.terms.flatMap((t) => t.attempts).find((a) => a.code === code)?.name ?? code;
  }

  private rowOf(groupId: string | null): Row | null {
    return groupId === null ? null : (this.rows.find((r) => r.groupIds.includes(groupId)) ?? null);
  }

  private retaken(code: string): boolean {
    return this.input.audit.terms.some((t) => t.attempts.some((a) => a.code === code && !a.passed && !a.inProgress));
  }

  private line(standing: Standing, code: string, lang: Lang, grade: number | null): CourseLine {
    return { code, name: this.name(code, lang), credits: coverageOf(standing, code)?.credits ?? 0, grade, retaken: this.retaken(code) };
  }

  snapshot(index: number, lang: Lang): Snapshot {
    const standing = this.standingAt(index);
    const live = index === this.nowIndex;
    const summary = live ? this.live : this.history[index]!;
    return {
      index,
      live,
      term: this.termAt(index),
      summary: live ? null : summary,
      rows: this.rows.map((row) => this.rowState(standing, row, live, lang)),
      passed: standing.towardTotal,
      courses: (summary?.attempts ?? []).map((a) => this.termCourse(a, lang)),
    };
  }

  private rowState(standing: Standing, row: Row, live: boolean, lang: Lang): RowState {
    const groups = standing.groups.filter((g) => row.groupIds.includes(g.id));
    const combined = standing.combinedMinimums.find((c) => c.id === row.key);
    const d = combined ? combined.credits : groups.reduce((t, g) => t + g.passedCredits + g.overflowInCredits, 0);
    const c = combined ? combined.inProgressCredits : groups.reduce((t, g) => t + g.inProgressCredits, 0);
    const left = combined ? combined.remainingCredits : (groups[0]?.remainingCredits ?? null);
    const of = (status: string) => row.codes.filter((code) => coverageOf(standing, code)?.status === status);
    const retry = (code: string) => live && this.placed.has(code);
    const graded = (code: string) => this.line(standing, code, lang, coverageOf(standing, code)?.grade ?? null);
    return this.withTodo(row, {
      options: this.optionsLine(row, live, lang),
      d,
      c,
      left,
      cur: of('in_progress').map((code) => this.line(standing, code, lang, null)),
      fail: of('failed').filter((code) => !retry(code)).map(graded),
      done: of('passed').map(graded),
      pending: [...of('not_taken'), ...of('failed').filter(retry)].map((code) => this.line(standing, code, lang, null)),
    });
  }

  private optionsLine(row: Row, live: boolean, lang: Lang): string | null {
    const group = this.input.audit.groups.find((g) => g.id === row.key);
    if (!group?.options.length) return null;
    return live ? unfinishedOptions(group, lang) : completeOption(group.options.map((option) => option.courseCodes), lang);
  }

  private withTodo(row: Row, s: Omit<RowState, 'row' | 'todo' | 'unplaced' | 'missing'> & { pending: CourseLine[] }): RowState {
    const byTerm = new Map<string, TodoTerm>();
    const add = (term: Term, item: CourseLine | { slot: true; credits: number }) => {
      const k = termKey(term);
      const entry = byTerm.get(k) ?? { term, credits: 0, lines: [] };
      entry.lines.push(item);
      entry.credits += item.credits;
      byTerm.set(k, entry);
    };
    for (const line of s.pending) {
      const term = this.placed.get(line.code);
      if (term) add(term, line);
    }
    for (const t of this.input.plan?.terms ?? []) {
      for (const p of t.placements) {
        if (p.kind === 'slot' && p.requirementGroupId && row.groupIds.includes(p.requirementGroupId)) add(t.term, { slot: true, credits: p.credits ?? 0 });
      }
    }
    const todo = [...byTerm.values()].sort((a, b) => compare(a.term, b.term));
    const { pending, ...rest } = s;
    const missing = row.compulsory ? pending.filter((line) => !this.placed.has(line.code)) : [];
    return { row, ...rest, todo, missing, unplaced: s.left === null ? null : Math.max(0, s.left - sum(todo)) };
  }

  private termCourse(a: TermAttempt, lang: Lang): TermCourse {
    const row = this.rowOf(a.requirementGroupId);
    return { code: a.code, name: this.name(a.code, lang), credits: a.credits, colour: row?.colour ?? 'none', rowHash: row?.hash ?? null, result: a.result, grade: a.grade, failed: !a.passed && !a.inProgress, inProgress: a.inProgress };
  }

  private termsAhead(): PlanTerm[] {
    return (this.input.plan?.terms ?? []).filter((t) => compare(t.term, this.liveTerm) > 0).sort((a, b) => compare(a.term, b.term));
  }

  private takenOutside(code: string): boolean {
    return this.input.audit.terms.some((t) => t.attempts.some((a) => a.code === code && (a.passed || a.inProgress)));
  }

  plannedOutsideCurriculum(): string[] {
    const planned = this.termsAhead().flatMap((t) => t.placements.flatMap((p) => p.courseCode ?? []));
    return [...new Set(planned)].filter((code) => !coverageOf(this.input.audit, code) && !this.takenOutside(code));
  }

  strip(lang: Lang): StripTerm[] {
    const cell = (code: string, credits: number, colour: Colour, state: CellState): StripCell => ({ code, name: this.name(code, lang), credits, colour, state });
    const fromAttempt = (a: TermAttempt) => cell(a.code, a.credits, this.rowOf(a.requirementGroupId)?.colour ?? 'none', a.inProgress ? 'cur' : a.passed ? 'done' : 'fail');
    const past = this.history.map((summary, index) => {
      const cells = summary.attempts.map(fromAttempt);
      return { term: summary.term, index, now: false, cells, credits: sum(cells), average: summary.average };
    });
    const nowCells = (this.live?.attempts ?? []).map(fromAttempt);
    const now = { term: this.liveTerm, index: this.nowIndex, now: true, cells: nowCells, credits: sum(nowCells), average: null };
    const outside = new Set(this.plannedOutsideCurriculum());
    const future = this.termsAhead().map((t) => {
      const cells = t.placements.flatMap((p): StripCell[] => {
        if (p.kind === 'slot') return [{ code: '', name: '', credits: p.credits ?? 0, colour: this.rowOf(p.requirementGroupId ?? null)?.colour ?? 'none', state: 'todo' }];
        const catalogued = p.courseCode && outside.has(p.courseCode) ? this.input.catalog?.get(p.courseCode) : undefined;
        if (catalogued) return [cell(catalogued.code, catalogued.credits, 'none', 'todo')];
        const c = p.courseCode ? coverageOf(this.input.audit, p.courseCode) : null;
        if (!c || c.status === 'passed' || c.status === 'in_progress') return [];
        return [cell(c.code, c.credits, this.rows.find((r) => r.codes.includes(c.code))?.colour ?? 'none', 'todo')];
      });
      return { term: t.term, index: null, now: false, cells, credits: sum(cells), average: null };
    });
    return [...past, now, ...future].filter((t) => t.now || t.cells.length > 0);
  }

  gpaChange(index: number): { change: number; since: Term } | null {
    const terms = this.live && this.live.average !== null ? [...this.history, this.live] : this.history;
    for (let i = Math.min(index, terms.length - 1); i > 0; i--) {
      const t = terms[i]!;
      if (t.average === null) continue;
      return t.cumulativeAccumulatedAverageChange ? { change: t.cumulativeAccumulatedAverageChange, since: terms[i - 1]!.term } : null;
    }
    return null;
  }

  slotCredits(): number {
    return (this.input.plan?.terms ?? []).flatMap((t) => t.placements).reduce((total, p) => total + (p.kind === 'slot' ? (p.credits ?? 0) : 0), 0);
  }
}

function coverageOf<C extends TermCourseCoverage>(standing: { groups: readonly { courses: readonly C[] }[] }, code: string): C | null {
  for (const g of standing.groups) for (const c of g.courses) if (c.code === code && c.status !== 'counted_in_other_group') return c;
  return null;
}

function rowsOf(audit: DegreeAudit): Row[] {
  const codesOf = (ids: readonly string[]) =>
    audit.groups.filter((g) => ids.includes(g.id)).flatMap((g) => g.courses.filter((c) => c.status !== 'counted_in_other_group').map((c) => c.code));
  const groupRow = ({ group, colour }: ShownGroup, block: string): GroupRow => ({
    key: group.id,
    hash: `#group-${group.id}`,
    name: group.name,
    nameEn: group.nameEn,
    colour,
    required: group.requiredCredits,
    kind: 'group',
    compulsory: group.kind === 'compulsory',
    block,
    groupIds: [group.id],
    codes: codesOf([group.id]),
  });
  const togetherRow = (combined: CombinedMinimumCoverage, block: string): TogetherRow => ({
    key: combined.id,
    hash: `#combined-${combined.id}`,
    name: combined.name,
    nameEn: null,
    colour: 'none',
    required: combined.creditsMin,
    kind: 'together',
    compulsory: false,
    block,
    groupIds: [...combined.groupIds],
    codes: codesOf(combined.groupIds),
  });
  return groupBlocks(audit).flatMap(({ key, groups, combined }) => [
    ...groups.map((shown) => groupRow(shown, key)),
    ...combined.map((c) => togetherRow(c, key)),
  ]);
}

export function blocksOf(rows: readonly RowState[]): RowState[][] {
  const blocks = new Map<string, RowState[]>();
  for (const state of rows) blocks.set(state.row.block, [...(blocks.get(state.row.block) ?? []), state]);
  return [...blocks.values()];
}

function liveTermOf(terms: readonly TermSummary[], today: Term): Term {
  const inProgress = terms.filter((t) => t.inProgressCourseCodes.length > 0).map((t) => t.term).sort(compare).pop();
  return inProgress ?? today;
}

export function calendarEnd(events: readonly CalendarEvent[], term: Term): string | null {
  const end = events.find((e) => e.kind === 'term_end' && e.academicYear === term.year && e.term === term.number);
  if (!end) return null;
  const [year, month] = end.endsOn.split('-');
  return `${month}/${year}`;
}

export const DONUT = { size: 200, outer: 104, inner: 84, gapDegrees: 0.6, sweepRadius: 94 } as const;
const FULL_TURN = 360;
const QUARTER_TURN = 90;
const HALF_TURN = 180;
const MIN_SPAN_DEGREES = 0.01;

export type SegmentKind = 'd' | 'c' | 'left';

export interface Segment {
  state: RowState | null;
  kind: SegmentKind;
  path: string;
  hit: string;
}

function point(radius: number, degrees: number): [number, number] {
  const a = ((degrees - QUARTER_TURN) * Math.PI) / HALF_TURN;
  const centre = DONUT.size / 2;
  return [centre + radius * Math.cos(a), centre + radius * Math.sin(a)];
}

export function sector(from: number, to: number): string {
  if (to - from <= MIN_SPAN_DEGREES) return '';
  const big = to - from > HALF_TURN ? 1 : 0;
  const { outer: R, inner: r } = DONUT;
  const [x0, y0] = point(R, from);
  const [x1, y1] = point(R, to);
  const [x2, y2] = point(r, to);
  const [x3, y3] = point(r, from);
  return `M${x0} ${y0}A${R} ${R} 0 ${big} 1 ${x1} ${y1}L${x2} ${y2}A${r} ${r} 0 ${big} 0 ${x3} ${y3}Z`;
}

type Shares = Record<SegmentKind, number>;

function ownShares({ row, d, c, left }: RowState): Shares {
  return { d: row.required === null ? d : Math.min(d, row.required), c, left: left ?? 0 };
}

function sharedCredits(state: RowState, members: readonly RowState[]): Shares {
  const counted = members.filter(({ row }) => row.required !== null);
  const taken = (credits: (member: RowState) => number) => counted.reduce((total, member) => total + credits(member), 0);
  const required = state.row.required ?? 0;
  const whole = Math.max(0, required - taken(({ row }) => row.required ?? 0));
  const d = Math.min(whole, Math.max(0, Math.min(state.d, required) - taken((member) => ownShares(member).d)));
  const c = Math.min(whole - d, Math.max(0, state.c - taken((member) => member.c)));
  return { d, c, left: whole - d - c };
}

function ringShares(rows: readonly RowState[]): Map<RowState, Shares> {
  const shares = new Map(rows.map((state) => [state, ownShares(state)]));
  for (const state of rows) {
    const members = rows.filter((other) => other !== state && state.row.groupIds.includes(other.row.key));
    if (!members.length) continue;
    const pool = sharedCredits(state, members);
    for (const member of members.filter(({ row }) => row.required === null)) {
      const own = shares.get(member)!;
      const d = Math.min(own.d, pool.d);
      const c = Math.min(own.c, pool.c);
      pool.d -= d;
      pool.c -= c;
      shares.set(member, { d, c, left: 0 });
    }
    shares.set(state, pool);
  }
  return shares;
}

export function segments(rows: readonly RowState[], total: number | null): Segment[] {
  const parts: { state: RowState | null; kind: SegmentKind; n: number }[] = [];
  const shares = ringShares(rows);
  for (const kind of ['d', 'c', 'left'] as const) {
    for (const state of rows) {
      const n = shares.get(state)![kind];
      if (n > 0) parts.push({ state, kind, n });
    }
  }
  const drawn = parts.reduce((t, p) => t + p.n, 0);
  const ring = Math.max(drawn, total ?? 0);
  if (ring > drawn) parts.push({ state: null, kind: 'left', n: ring - drawn });
  let at = 0;
  return parts.map((p) => {
    const span = (p.n / ring) * FULL_TURN;
    const seg = { state: p.state, kind: p.kind, path: sector(at + DONUT.gapDegrees / 2, at + span - DONUT.gapDegrees / 2), hit: sector(at, at + span) };
    at += span;
    return seg;
  });
}

export const SPARK_MIN_TERMS = 3;
export const SPARK = { width: 104, height: 34, pad: 5, inset: 10, bleed: 6, dot: 2.6, dotOn: 4, hit: 8 } as const;
export interface Plotted {
  x: number;
  y: number;
}

export const scaleOf = (values: readonly number[], margin: number): [number, number] => [Math.min(...values) - margin, Math.max(...values) + margin];

export function sparkPoints(values: readonly number[], lo: number, hi: number): Plotted[] {
  const step = values.length > 1 ? SPARK.width / (values.length - 1) : 0;
  const y = (v: number) => SPARK.height - SPARK.pad - ((v - lo) / (hi - lo)) * (SPARK.height - SPARK.inset);
  return values.map((v, i) => ({ x: values.length > 1 ? i * step : SPARK.width / 2, y: y(v) }));
}

export const termShort = (term: Term, kind: TermKind | null, lang: Lang) =>
  `${kind === 'summer' ? (lang === 'vi' ? 'Hè ' : 'Summer ') : `${lang === 'vi' ? 'HK' : 'T'}${term.number} `}${String(term.year).slice(2)}–${String(term.year + 1).slice(2)}`;
