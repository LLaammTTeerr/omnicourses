import { computed, nextTick, onScopeDispose, ref, shallowRef } from 'vue';
import { HttpError, mayHaveTakenEffect, SECOND_MS, statusOf } from '../api.js';
import { useAsyncLoad } from '../async-load.js';
import { useAuth } from '../auth/store.js';
import { useMessages } from '../locale.js';
import { useOnboarding } from '../onboarding/store.js';
import { useToast } from '../shell/toast.js';
import { currentTermNow, termKey, type Term } from '../terms.js';
import { fetchPlan, fetchPlanIssues, PLAN_CHANGED, previewPlanDrops, savePlacements, type Plan, type PlanIssues } from './api.js';
import {
  attachIssues,
  boardBody,
  boardOf,
  boardWith,
  compareTerms,
  dropVerdict,
  homeOf,
  isHome,
  MAX_PLAN_TERMS,
  placementOf,
  PREVIEW_KEY,
  removeTile,
  rowsFor,
  sameTerms,
  sameTiles,
  worsensPlan,
  type AttachedIssues,
  type Board,
  type DropVerdict,
  type Moving,
} from './board.js';
import { rememberLastPlan } from './last-plan.js';
import { PLANNER_MESSAGES } from './messages.js';

export const SAVE_RETRY_MS = [2000, 5000, 10000];
export const FIRST_CHECK_WAIT_MS = 1_000;
const BAD_REQUEST = 400;
const NOT_FOUND = 404;
const TOO_MANY_REQUESTS = 429;

export interface SessionHooks {
  reset(): void;
  opened(plan: Plan, board: Board): void;
  revert(toSaved: () => void): void;
  changedElsewhere(): void;
  deleted(): void;
}

export type SaveState = { status: 'saved' | 'saving' | 'signed_out' } | { status: 'failed'; serverText: string | null };

interface Opened {
  id: string;
}

interface Sent {
  report: PlanIssues | null;
}

interface Answer extends Sent {
  updated: Plan;
}

class PlanChangedElsewhere extends Error {}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function usePlanSession(id: () => string, hooks: SessionHooks) {
  const auth = useAuth();
  const onboarding = useOnboarding();
  const toast = useToast();
  const m = useMessages(PLANNER_MESSAGES);
  const isSignedOut = (e: unknown) => statusOf(e) === 401 || !auth.signedIn;

  const plan = shallowRef<Plan | null>(null);
  const board = shallowRef<Board>([]);
  const saved = shallowRef<Board>([]);
  let opened: Opened = { id: id() };
  let disposed = false;
  onScopeDispose(() => {
    disposed = true;
  });
  let nextKey = 0;
  const newKey = () => nextKey++;

  const issues = shallowRef<AttachedIssues | null>(null);
  const issuesStatus = ref<'loading' | 'failed' | 'idle'>('loading');
  let checkCall = 0;
  let savedIssues: AttachedIssues | null = null;
  let sentWithoutAnswer: Board[] = [];

  function dropCheckInFlight(): void {
    ++checkCall;
    if (issuesStatus.value === 'loading') issuesStatus.value = 'idle';
  }

  const shows = (snapshot: Board) => issues.value !== null && sameTiles(issues.value.board, snapshot);

  function checkWithSave(sending: Board): void {
    ++checkCall;
    if (!shows(sending)) issuesStatus.value = 'loading';
  }

  function show(snapshot: Board, report: PlanIssues): void {
    ++checkCall;
    issues.value = attachIssues(snapshot, report);
    issuesStatus.value = 'idle';
  }

  function leaveDeleted(): void {
    plan.value = null;
    hooks.deleted();
  }

  async function check(snapshot: Board): Promise<void> {
    const call = ++checkCall;
    issuesStatus.value = 'loading';
    try {
      const report = await fetchPlanIssues(opened.id);
      if (call !== checkCall) return;
      issues.value = savedIssues = attachIssues(snapshot, report);
      issuesStatus.value = 'idle';
    } catch (e) {
      if (call !== checkCall) return;
      if (isSignedOut(e)) {
        issuesStatus.value = 'idle';
        return;
      }
      if (statusOf(e) === NOT_FOUND) {
        leaveDeleted();
        return;
      }
      console.error('Checking the plan failed:', e);
      issuesStatus.value = 'failed';
    }
  }

  function showPreviewed(previewed: AttachedIssues | null): void {
    if (previewed && sameTerms(boardBody(previewed.board), boardBody(board.value))) show(board.value, previewed.report);
  }

  function retryCheck(): void {
    if (!busy.value && auth.signedIn) void check(saved.value);
  }

  const fresh = computed(() => shows(board.value));

  const saveState = shallowRef<SaveState>({ status: 'saved' });
  const busy = computed(() => saveState.value.status === 'saving');

  async function recoverSaved(mine: Opened, sending: Board): Promise<Plan | null> {
    try {
      const found = await fetchPlan(mine.id);
      return mine === opened && sameTerms(boardBody(sending), found.terms) ? found : null;
    } catch (e) {
      if (isSignedOut(e)) throw e;
      return null;
    }
  }

  const mayHaveSaved = (e: unknown): boolean => !isSignedOut(e) && mayHaveTakenEffect(e);

  async function catchUp(mine: Opened, sending: Board, mayRetry: boolean): Promise<Answer | null> {
    const found = await fetchPlan(mine.id);
    if (mine !== opened) return null;
    if (sameTerms(boardBody(sending), found.terms)) return { updated: found, report: null };
    const isOurs = [saved.value, ...sentWithoutAnswer].some((ours) => sameTerms(boardBody(ours), found.terms));
    if (!mayRetry || !isOurs) throw new PlanChangedElsewhere();
    plan.value = found;
    return null;
  }

  async function send(mine: Opened, sending: Board, retryMs: number | undefined): Promise<Answer | null> {
    try {
      const { check: report, ...updated } = await savePlacements(mine.id, boardBody(sending), plan.value!.updatedAt);
      return { updated, report };
    } catch (e) {
      if (e instanceof HttpError && e.code === PLAN_CHANGED) return catchUp(mine, sending, retryMs !== undefined);
      if (statusOf(e) === TOO_MANY_REQUESTS && retryMs !== undefined) {
        await wait(retryMs);
        return null;
      }
      if (!mayHaveSaved(e)) throw e;
      const updated = await recoverSaved(mine, sending);
      if (updated) return { updated, report: null };
      if (mine === opened) sentWithoutAnswer.push(sending);
      throw e;
    }
  }

  async function sendUntilSaved(mine: Opened): Promise<Sent | null> {
    let waits = 0;
    let report: PlanIssues | null = null;
    while (!sameTiles(board.value, saved.value)) {
      const sending = board.value;
      checkWithSave(sending);
      const answer = await send(mine, sending, SAVE_RETRY_MS[waits]);
      if (mine !== opened) return null;
      waits = answer ? 0 : waits + 1;
      if (!answer) continue;
      report = answer.report;
      plan.value = answer.updated;
      saved.value = sending;
      sentWithoutAnswer = [];
      savedIssues = report && attachIssues(sending, report);
    }
    saved.value = board.value;
    return { report };
  }

  function showSavedIssues(): void {
    if (!shows(saved.value)) issues.value = savedIssues && sameTiles(savedIssues.board, saved.value) ? savedIssues : null;
  }

  function failSave(e: unknown): void {
    dropCheckInFlight();
    hooks.revert(() => (board.value = saved.value));
    if (isSignedOut(e)) {
      showSavedIssues();
      saveState.value = { status: 'signed_out' };
      const notice = m.value.saveSessionEnded;
      toast.show(notice);
      void nextTick(() => toast.show(notice));
      return;
    }
    console.error('Saving the plan failed:', e);
    const refusal = e instanceof HttpError && e.status === BAD_REQUEST ? e.details.join('; ') : '';
    saveState.value = { status: 'failed', serverText: refusal || null };
    void check(saved.value);
  }

  async function save(): Promise<void> {
    const mine = opened;
    if (busy.value) {
      checkWithSave(board.value);
      return;
    }
    saveState.value = { status: 'saving' };
    try {
      const sent = await sendUntilSaved(mine);
      if (!sent) return;
      saveState.value = { status: 'saved' };
      if (sent.report) show(saved.value, sent.report);
      else void check(saved.value);
    } catch (e) {
      if (mine !== opened) return;
      if (e instanceof PlanChangedElsewhere) hooks.changedElsewhere();
      else if (statusOf(e) === NOT_FOUND) leaveDeleted();
      else failSave(e);
    }
  }

  async function graduationTarget(): Promise<Term | null> {
    return onboarding.load().then(
      (answers) => answers.targetGraduationTerm,
      () => null,
    );
  }

  const loaded = useAsyncLoad(
    'the plan',
    async () => {
      const mine: Opened = (opened = { id: id() });
      if (plan.value?.id !== mine.id) plan.value = null;
      const userId = auth.user?.id;
      const stillOpening = () => !disposed && mine === opened && auth.user?.id === userId;
      dropCheckInFlight();
      issues.value = savedIssues = null;
      sentWithoutAnswer = [];
      saveState.value = { status: 'saved' };
      hooks.reset();
      const found = await fetchPlan(mine.id);
      const target = await graduationTarget();
      if (!stillOpening()) return found;
      const start = boardOf(found.terms, rowsFor(found.terms, currentTermNow(), target), newKey);
      await Promise.race([check(start), wait(FIRST_CHECK_WAIT_MS)]);
      if (!stillOpening()) return found;
      plan.value = found;
      rememberLastPlan(found.id);
      board.value = start;
      saved.value = start;
      hooks.opened(found, start);
      return found;
    },
    id,
    { oldData: 'dropped' },
  );

  return {
    plan,
    board,
    saved,
    newKey,
    openedId: () => opened.id,
    issues,
    issuesStatus,
    fresh,
    retryCheck,
    showPreviewed,
    saveState,
    busy,
    save,
    loaded,
  };
}

export type PlanSession = ReturnType<typeof usePlanSession>;

export interface RowPreview {
  status: 'loading' | 'done' | 'failed';
  attached: AttachedIssues | null;
  verdict: DropVerdict | null;
}

export type IssueMoveResult =
  | { status: 'ready'; term: Term; attached: AttachedIssues }
  | { status: 'limited'; retryInSeconds: number }
  | { status: 'none' | 'failed' };

const LOADING: RowPreview = { status: 'loading', attached: null, verdict: null };
const FAILED: RowPreview = { status: 'failed', attached: null, verdict: null };
const UNASKED = null;
const DROP_PREVIEW_LIMIT_WINDOW_MS = 60_000;

export function useDropPreview(session: Pick<PlanSession, 'board' | 'issues' | 'openedId' | 'retryCheck'>) {
  const auth = useAuth();
  const { board, issues } = session;
  const moving = shallowRef<Moving | null>(null);
  const previews = shallowRef<Map<string, RowPreview>>(new Map());
  let previewAbort: AbortController | null = null;
  let previewOf: Moving | null = null;
  let refusedUntil = 0;

  function startFor(what: Moving): void {
    if (previewOf === what) return;
    previewAbort?.abort();
    previewAbort = new AbortController();
    previewOf = what;
    previews.value = new Map();
  }

  function needsAsking(snapshot: Board, what: Moving, term: Term): boolean {
    const had = previews.value.get(termKey(term));
    if (had && had.status !== 'failed') return false;
    return !isHome(snapshot, what, termKey(term)) && boardWith(snapshot, what, term) !== snapshot;
  }

  async function requestPreviews(snapshot: Board, what: Moving, targets: Term[], signal: AbortSignal): Promise<Map<string, RowPreview> | null> {
    const placement = placementOf(snapshot, what);
    if (!placement || Date.now() < refusedUntil) return null;
    const tileKey = 'key' in what ? what.key : PREVIEW_KEY;
    const without = 'key' in what ? removeTile(snapshot, what.key) : snapshot;
    const before = issues.value;
    try {
      const { reports } = await previewPlanDrops(session.openedId(), { terms: boardBody(without), placement, targets }, signal);
      return new Map(reports.map(({ term, issues: report }) => {
        const attached = attachIssues(boardWith(snapshot, what, term), report);
        return [termKey(term), { status: 'done', attached, verdict: dropVerdict(attached, tileKey, term, before) }];
      }));
    } catch (e) {
      if (signal.aborted) return null;
      if (statusOf(e) === NOT_FOUND) {
        session.retryCheck();
        return null;
      }
      if (!(e instanceof HttpError) || e.status !== TOO_MANY_REQUESTS) throw e;
      refusedUntil = Date.now() + (e.retryAfterMs ?? DROP_PREVIEW_LIMIT_WINDOW_MS);
      return null;
    }
  }

  function previewRows(what: Moving, terms: readonly Term[]): void {
    startFor(what);
    if (Date.now() < refusedUntil) return;
    const snapshot = board.value;
    const targets = terms.filter((term) => needsAsking(snapshot, what, term)).slice(0, MAX_PLAN_TERMS);
    if (!targets.length || !placementOf(snapshot, what)) return;
    const setAll = (value: (term: Term) => RowPreview | typeof UNASKED) => {
      if (previewOf !== what) return;
      const next = new Map(previews.value);
      for (const term of targets) {
        const preview = value(term);
        if (preview === UNASKED) next.delete(termKey(term));
        else next.set(termKey(term), preview);
      }
      previews.value = next;
    };
    setAll(() => LOADING);
    const { signal } = previewAbort!;
    requestPreviews(snapshot, what, targets, signal)
      .then((results) => setAll((term) => results ? results.get(termKey(term)) ?? FAILED : UNASKED))
      .catch((e) => {
        if (signal.aborted) return;
        if (statusOf(e) === 401 || !auth.signedIn) {
          stopPreview();
          return;
        }
        console.error('Previewing a drop failed:', e);
        setAll(() => FAILED);
      });
  }

  function refusedNow(): IssueMoveResult | null {
    const waitMs = refusedUntil - Date.now();
    return waitMs > 0 ? { status: 'limited', retryInSeconds: Math.ceil(waitMs / SECOND_MS) } : null;
  }

  async function checkIssueMove(key: number, signal: AbortSignal): Promise<IssueMoveResult> {
    const snapshot = board.value;
    const what = { key };
    const source = homeOf(snapshot, what);
    const now = currentTermNow();
    const targets = snapshot.map((row) => row.term)
      .filter((term) => compareTerms(term, now) >= 0 && !isHome(snapshot, what, termKey(term)))
      .slice(0, MAX_PLAN_TERMS);
    if (!targets.length) return { status: 'none' };
    const before = issues.value;
    const results = await requestPreviews(snapshot, what, targets, signal);
    if (!results) return refusedNow() ?? { status: 'failed' };
    for (const term of targets) {
      const attached = results.get(termKey(term))?.attached;
      if (attached && !worsensPlan(before, attached, source, term)) return { status: 'ready', term, attached };
    }
    return { status: targets.every((term) => results.has(termKey(term))) ? 'none' : 'failed' };
  }

  const previewRow = (what: Moving, term: Term) => previewRows(what, [term]);
  const previewAll = (what: Moving) => previewRows(what, board.value.map((row) => row.term));

  function stopPreview(): void {
    previewAbort?.abort();
    previewAbort = null;
    previewOf = null;
    previews.value = new Map();
  }

  return { moving, previews, previewRow, previewAll, stopPreview, checkIssueMove };
}
