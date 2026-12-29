<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { focusDialogOpener, runThenFocus } from '../focus.js';
import { onBeforeRouteLeave, onBeforeRouteUpdate, RouterLink, useRouter } from 'vue-router';
import { statusOf } from '../api.js';
import { useAuth } from '../auth/store.js';
import type { CourseState } from '../components/course-state.js';
import CourseTile from '../components/CourseTile.vue';
import GroupFilter, { type FilterGroup } from '../components/GroupFilter.vue';
import { chordHint } from '../components/key-hint.js';
import LoadSwap from '../components/LoadSwap.vue';
import SelectMenu from '../components/SelectMenu.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { courseName, groupColour, localGroupName, matches } from '../curriculum/present.js';
import { useLocale, useMessages } from '../locale.js';
import { shake, tokenMs } from '../motion.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import type { IconName } from '../shell/icons.js';
import { useToast } from '../shell/toast.js';
import SharePlanDialog from '../sharing/SharePlanDialog.vue';
import { currentTermNow, termKey, type Term } from '../terms.js';
import type { PlanIssue } from './api.js';
import {
  addCourse,
  addSlot,
  compareTerms,
  findTile,
  isHome,
  MAX_PLAN_TERMS,
  moveTile,
  nextTerm,
  placedCodes,
  removeTile,
  sameTiles,
  withNextRow,
  type Board,
  type Moving,
  type Tile,
} from './board.js';
import { pointerDrag, type DropTarget } from './drag.js';
import { play, reducedMotion, snapshot, type Lift } from './flip.js';
import IssuesPanel from './IssuesPanel.vue';
import { isLocked, setLocked } from './lock.js';
import { PLANNER_MESSAGES } from './messages.js';
import PanelToggles from './PanelToggles.vue';
import PlanTabs from './PlanTabs.vue';
import { usePlanCourses, usePlanView } from './present.js';
import { useDropPreview, usePlanSession, type IssueMoveResult } from './session.js';
import SidePanel from './SidePanel.vue';
import { useSidePanel, type SidePanel as PanelName } from './side-panel.js';
import StatusStrip from './StatusStrip.vue';
import TermCodesButton from './TermCodesButton.vue';
import TermHead from './TermHead.vue';
import TermLoad from './TermLoad.vue';

const HISTORY_MAX = 50;

const DROP_ICON: Readonly<Record<string, IconName>> = { 'ok-drop': 'check', checking: 'refresh', 'failed-drop': 'refresh', 'unknown-drop': 'info' };

const props = defineProps<{ id: string }>();
const auth = useAuth();
const locale = useLocale();
const toast = useToast();
const router = useRouter();
const m = useMessages(PLANNER_MESSAGES);

const lifted = shallowRef<{ key: number; target: number } | null>(null);
const locked = ref(false);
const sharing = ref(false);
const changedElsewhereId = ref<string | null>(null);
const history = shallowRef<{ board: Board; said: string }[]>([]);
const addTarget = ref('');
const boardEl = ref<HTMLElement | null>(null);
const heading = ref<HTMLHeadingElement | null>(null);
const trayTools = ref<HTMLElement | null>(null);

const defaultAddTarget = (rows: Board) => termKey(rows.find((row) => compareTerms(row.term, currentTermNow()) >= 0)?.term ?? rows[0]!.term);

const session = usePlanSession(() => props.id, {
  reset() {
    lifted.value = null;
    sharing.value = false;
    history.value = [];
  },
  opened(found, start) {
    drag.stop();
    endDrag();
    lifted.value = null;
    locked.value = isLocked(found.id);
    addTarget.value = defaultAddTarget(start);
  },
  revert(toSaved) {
    const refused = board.value;
    takeBackAdded();
    animate(toSaved);
    forgetUnsaved();
    shakeReturned(refused);
    lifted.value = null;
  },
  changedElsewhere() {
    takeBackAdded();
    changedElsewhereId.value = props.id;
    retryPlan();
  },
  deleted() {
    takeBackAdded();
    retryPlan();
  },
});
const { plan, board, saved, newKey, issues, issuesStatus, fresh, retryCheck, showPreviewed, saveState, busy, save, loaded } = session;
const { moving, previews, previewRow, previewAll, stopPreview, checkIssueMove } = useDropPreview(session);
const courses = usePlanCourses(plan);
const { curriculum, catalog, requirementGroups, groupNames, slotOffers, passedCodes, gradeOf, past, earned, inProgressNow, auditPending } = courses;

const canSuggestMove = computed(() => auth.signedIn && fresh.value && issuesStatus.value === 'idle' && !busy.value && !locked.value && !moving.value);
const unavailableMoveKeys = computed(() => {
  const now = currentTermNow();
  const currentTiles = board.value.find(({ term }) => compareTerms(term, now) === 0)?.tiles ?? [];
  const inProgressCodes = new Set(inProgressNow.value.map(({ code }) => code));
  return new Set(currentTiles
    .filter(({ placement }) => placement.courseCode && (auditPending.value || inProgressCodes.has(placement.courseCode)))
    .map(({ key }) => key));
});
const issueMove = shallowRef<{ issue: PlanIssue; result: IssueMoveResult | { status: 'checking' } } | null>(null);
let moveCheck: AbortController | null = null;

function clearIssueMove(): void {
  moveCheck?.abort();
  moveCheck = null;
  issueMove.value = null;
}

watch([board, issues, canSuggestMove], clearIssueMove, { flush: 'sync' });

function canCheckMove(issue: PlanIssue): boolean {
  const key = issues.value?.tileOf.get(issue);
  return canSuggestMove.value && key !== undefined && !unavailableMoveKeys.value.has(key) && issue.kind === 'violation' && issue.courseCode !== null
    && (issue.code === 'not_offered' || issue.code === 'prerequisite_not_met' || issue.code === 'before_earliest_term');
}

const resultFor = (issue: PlanIssue) => issueMove.value?.issue === issue ? issueMove.value.result : null;

function issueMoveLabel(action: string, issue: PlanIssue): string {
  const term = issue.term ? nameOf(issue.term) : null;
  return [action, issue.courseCode, m.value.issueTitle[issue.code], term].filter(Boolean).join(' · ');
}

function missingEarliestTerm(issue: PlanIssue): Term | null {
  const required = issue.requiredTerm;
  if (issue.code !== 'before_earliest_term' || !required) return null;
  return board.value.some(({ term }) => compareTerms(term, required) >= 0) ? null : required;
}

function issueMoveMessage(issue: PlanIssue): string {
  const missing = missingEarliestTerm(issue);
  const result = resultFor(issue);
  switch (result?.status) {
    case 'checking': return m.value.issueMoveChecking;
    case 'ready': return m.value.issueMoveReady(nameOf(result.term));
    case 'none': return missing && issue.courseCode ? m.value.issueMoveMissingTerm(issue.courseCode, nameOf(missing)) : m.value.issueMoveNone;
    case 'failed': return m.value.issueMoveFailed;
    case 'limited': return m.value.issueMoveLimited(result.retryInSeconds);
    default: return '';
  }
}

async function suggestMove(issue: PlanIssue): Promise<void> {
  if (!canCheckMove(issue) || resultFor(issue)?.status === 'checking') return;
  clearIssueMove();
  if (missingEarliestTerm(issue)) {
    issueMove.value = { issue, result: { status: 'none' } };
    return;
  }
  const key = issues.value!.tileOf.get(issue)!;
  const pending = (moveCheck = new AbortController());
  issueMove.value = { issue, result: { status: 'checking' } };
  try {
    const result = await checkIssueMove(key, pending.signal);
    if (!pending.signal.aborted) issueMove.value = { issue, result };
  } catch (e) {
    if (pending.signal.aborted) return;
    console.error('Checking an issue move failed:', e);
    issueMove.value = { issue, result: { status: 'failed' } };
  }
}

function applyIssueMove(issue: PlanIssue): void {
  const result = resultFor(issue);
  if (!canCheckMove(issue) || result?.status !== 'ready') return;
  const key = issues.value!.tileOf.get(issue)!;
  const found = findTile(board.value, key);
  if (!found) return;
  const tile = found.row.tiles[found.index]!;
  change(result.attached.board, m.value.moved(tileTitle(tile), nameOf(result.term)));
  showPreviewed(result.attached);
  void jumpTo(key);
}

const retryPlan = runThenFocus(loaded.reload, heading);
const retryFromStrip = runThenFocus(retryCheck, heading);
const dismissChangedElsewhere = runThenFocus(() => (changedElsewhereId.value = null), heading);

const retryCourses = runThenFocus(curriculum.reload, trayTools);

const dragging = shallowRef<Moving | null>(null);
const over = ref<DropTarget | null>(null);
const dropRow = computed(() => (over.value?.startsWith('row:') ? over.value.slice(4) : null));
const isDragged = (tile: Tile) => !!dragging.value && 'key' in dragging.value && dragging.value.key === tile.key;
const draggingPlaced = computed(() => !!dragging.value && 'key' in dragging.value);

const { nameOf, tileTitle, ctx, hoverKey, panelPreview, dropOf, rows } = usePlanView({ board, issues, courses, moving, previews, lifted, dropRow });

const announcement = ref('');
function announce(text: string): void {
  announcement.value = text;
}
const liftedTo = ref('');
const hoverReason = computed(() => {
  const reason = hoverKey.value ? (dropOf(hoverKey.value)?.reason ?? '') : '';
  return reason === m.value.dropChecking ? '' : reason;
});
function announceDrop(reason: string): void {
  announce([lifted.value ? liftedTo.value : '', reason].filter(Boolean).join(' '));
}

function animate(fn: () => void, lift?: Lift): void {
  const before = snapshot(boardEl.value);
  fn();
  void nextTick(() => play(boardEl.value, before, lift));
}

function change(next: Board, said?: string, undoing = false, lift?: Lift): void {
  if (next === board.value || locked.value) return;
  if (!undoing) history.value = [...history.value.slice(1 - HISTORY_MAX), { board: board.value, said: said ?? '' }];
  animate(() => (board.value = next), lift);
  if (said) announce(said);
  void save();
}

function forgetUnsaved(): void {
  const kept = [...history.value];
  while (kept.length) {
    const last = kept.pop()!;
    if (sameTiles(last.board, saved.value)) break;
  }
  history.value = kept;
}

function undo(): void {
  const last = history.value.at(-1);
  if (!last) {
    toast.show(m.value.nothingToUndo);
    return;
  }
  history.value = history.value.slice(0, -1);
  lifted.value = null;
  const said = m.value.undone(last.said);
  change(last.board, said, true);
  toast.show(said);
}

const isUndoKey = (event: KeyboardEvent) => (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !event.shiftKey;
const inOwnUndoField = (target: EventTarget | null) => !!(target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])');

function onWindowKey(event: KeyboardEvent): void {
  if (!isUndoKey(event) || locked.value || inOwnUndoField(event.target) || document.querySelector('dialog[open]')) return;
  event.preventDefault();
  undo();
}

function openSharing(event: MouseEvent): void {
  focusDialogOpener(event);
  sharing.value = true;
}

function toggleLock(): void {
  if (!plan.value) return;
  locked.value = !locked.value;
  setLocked(plan.value.id, locked.value);
  if (locked.value) {
    drag.stop();
    endDrag();
    dropLifted();
  }
  announce(locked.value ? m.value.lockedNote : m.value.unlock);
}

async function focusTile(key: number): Promise<void> {
  await nextTick();
  document.getElementById(`tile-${key}`)?.focus();
}

function moveBy(tile: Tile, step: -1 | 1): void {
  const found = findTile(board.value, tile.key);
  if (!found) return;
  const to = board.value[board.value.indexOf(found.row) + step];
  if (!to) return;
  change(moveTile(board.value, tile.key, to.term), m.value.moved(tileTitle(tile), nameOf(to.term)));
  void focusTile(tile.key);
}

function remove(tile: Tile, moveFocus = true): void {
  const found = findTile(board.value, tile.key);
  const visibleTiles = rows.value.find(({ row }) => row === found?.row)?.tiles ?? [];
  const index = visibleTiles.findIndex(({ tile: visible }) => visible.key === tile.key);
  const beside = index < 0 ? undefined : visibleTiles[index + 1] ?? visibleTiles[index - 1];
  change(removeTile(board.value, tile.key), m.value.removed(tileTitle(tile)));
  if (!moveFocus || !found) return;
  const termId = `term-${termKey(found.row.term)}`;
  void nextTick(() => {
    const next = (beside && document.getElementById(`tile-${beside.tile.key}`)) || document.getElementById(termId);
    next?.focus({ preventScroll: true });
  });
}

function addFromTray(code: string): void {
  const listed = shown.value;
  const at = listed.findIndex(({ course }) => course.code === code);
  const next = listed[at + 1] ?? listed[at - 1];
  showAdded(add(code));
  void nextTick(() => document.getElementById(next ? `add-${next.course.code}` : 'course-search')?.focus());
}

const addedInSheet = ref('');
function showAdded(key: number | null): void {
  if (sheet.value) addedInSheet.value = key === null ? '' : announcement.value;
  else if (key !== null) toast.show(announcement.value);
}
function takeBackAdded(): void {
  addedInSheet.value = '';
  toast.show('');
}

const query = ref('');
const RETAKE = 'retake';
const poolGroup = ref<string | null>(null);
const addTargetTerm = computed(() => board.value.find((row) => termKey(row.term) === addTarget.value)?.term ?? null);
watch(board, (rows) => {
  if (rows.length && !addTargetTerm.value) addTarget.value = defaultAddTarget(rows);
});
const unplaced = computed(() => {
  const placed = placedCodes(board.value);
  const now = new Set(inProgressNow.value.map((c) => c.code));
  return [...catalog.value.values()].filter(({ course }) => !placed.has(course.code) && !now.has(course.code));
});
const toPlace = computed(() => unplaced.value.filter(({ course }) => !passedCodes.value.has(course.code)));
const toRetake = computed(() => unplaced.value.filter(({ course }) => passedCodes.value.has(course.code)));
const inGroup = computed(() => new Map(requirementGroups.value.map(({ id, courses: listed }) => [id, new Set(listed.map(({ code }) => code))])));
const poolGroups = computed<FilterGroup[]>(() => {
  const coverage = new Map(issues.value?.report.coverage.groups.map((group) => [group.id, group.requiredCredits]) ?? []);
  return requirementGroups.value
    .filter(({ id }) => toPlace.value.some(({ course }) => inGroup.value.get(id)!.has(course.code)))
    .map((group) => ({ id: group.id, name: localGroupName(group, locale.lang), colour: groupColour(group), earned: earned.value?.byRequirement.get(group.id), needed: coverage.get(group.id) }));
});
const poolTotal = computed(() => {
  const needed = issues.value?.report.coverage.totalRequired;
  return earned.value && needed ? { earned: earned.value.total, needed } : null;
});
const poolExtras = computed(() => (toRetake.value.length ? [{ id: RETAKE, name: m.value.retake, icon: 'refresh' as const, count: m.value.takenCourses(toRetake.value.length) }] : []));
const targetRow = computed(() => rows.value.find(({ key }) => key === addTarget.value) ?? null);
const poolChoices = computed(() => {
  if (poolGroup.value === RETAKE) return toRetake.value;
  const chosen = poolGroup.value && inGroup.value.get(poolGroup.value);
  if (chosen) return toPlace.value.filter(({ course }) => chosen.has(course.code));
  return query.value.trim() ? unplaced.value : toPlace.value;
});
const shown = computed(() => poolChoices.value.filter(({ course }) => matches(query.value, course.code, course.nameVi, course.nameEn)));
const slotsShown = computed(() => (query.value.trim() ? [] : slotOffers.value.filter(({ group }) => !poolGroup.value || group.id === poolGroup.value)));

function trayState(code: string): CourseState {
  const grade = gradeOf.value.get(code) ?? null;
  if (passedCodes.value.has(code)) return { kind: 'passed', grade };
  return grade === null ? { kind: 'notTaken' } : { kind: 'failed', grade };
}
function trayAction(code: string): string {
  const term = addTargetTerm.value ? nameOf(addTargetTerm.value) : '';
  return passedCodes.value.has(code) ? m.value.addGradeImprovement(code, term) : m.value.add(code, term);
}

function add(code: string, to: Term | null = addTargetTerm.value, from?: DOMRect): number | null {
  if (!to) return null;
  const key = newKey();
  change(addCourse(board.value, code, to, key), m.value.added(code, nameOf(to)), false, from && { flip: `tile-${key}`, rect: from });
  return key;
}
function addSlotTo(groupId: string, credits: number, to: Term | null = addTargetTerm.value, from?: DOMRect): number | null {
  if (!to) return null;
  const key = newKey();
  const group = groupNames.value.get(groupId);
  const said = m.value.added(m.value.slot(group ? localGroupName(group, locale.lang) : m.value.slotGroupUnknown), nameOf(to));
  change(addSlot(board.value, groupId, credits, to, key), said, false, from && { flip: `tile-${key}`, rect: from });
  return key;
}

const scrollBehaviour = (): ScrollBehavior => (reducedMotion() ? 'auto' : 'smooth');

async function addRow(event?: MouseEvent): Promise<void> {
  if (locked.value || board.value.length >= MAX_PLAN_TERMS) return;
  const button = event?.currentTarget as HTMLElement | undefined;
  const before = board.value;
  const next = withNextRow(before);
  board.value = next;
  if (saved.value === before) saved.value = next;
  await nextTick();
  button?.scrollIntoView?.({ block: 'nearest', behavior: scrollBehaviour() });
}

async function jumpTo(key: number): Promise<void> {
  if (sheet.value) showPanel('closed');
  await nextTick();
  const el = document.getElementById(`tile-${key}`);
  if (!el) return;
  if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'center', inline: 'center', behavior: scrollBehaviour() });
  el.focus({ preventScroll: true });
  flash(el);
}
function flash(el: HTMLElement): void {
  if (reducedMotion()) return;
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
  el.addEventListener('animationend', () => el.classList.remove('flash'), { once: true });
}
function shakeOnceLanded(key: number, flight = '--dur-spring'): void {
  void nextTick(() => {
    const el = document.getElementById(`tile-${key}`);
    if (el) setTimeout(() => shake(el), tokenMs(flight));
  });
}
function shakeReturned(refused: Board): void {
  const termOf = (from: Board, key: number) => {
    const found = findTile(from, key);
    return found && termKey(found.row.term);
  };
  for (const { tiles } of board.value)
    for (const { key } of tiles) if (termOf(refused, key) !== termOf(board.value, key)) shakeOnceLanded(key, '--dur-medium');
}

function showInExplorer(code: string): void {
  void router.push({ name: 'explorer', query: { course: code } });
}

function generate(): void {
  if (plan.value && !locked.value) void router.push({ name: 'plan-generate', query: { plan: plan.value.id } });
}
const isEmpty = computed(() => board.value.every(({ tiles }) => tiles.length === 0));

async function revealRow(index: number): Promise<void> {
  await nextTick();
  const el = boardEl.value?.querySelectorAll<HTMLElement>('.rows .trow')[index];
  if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: scrollBehaviour() });
}

function pickRow(tile: Tile, from: number, step: -1 | 1): void {
  const target = Math.max(0, Math.min(board.value.length - 1, from + step));
  lifted.value = { key: tile.key, target };
  liftedTo.value = m.value.liftTarget(tileTitle(tile), nameOf(board.value[target]!.term));
  announceDrop(hoverReason.value);
  if (moving.value) previewRow(moving.value, board.value[target]!.term);
  void revealRow(target);
}

function dropLiftedOn(tile: Tile, target: number, rowIndex: number): void {
  const to = board.value[target]!.term;
  const previewed = previews.value.get(termKey(to))?.attached ?? null;
  dropLifted();
  if (target === rowIndex) announce(m.value.liftCancelled(tileTitle(tile)));
  else {
    change(moveTile(board.value, tile.key, to), m.value.moved(tileTitle(tile), nameOf(to)));
    showPreviewed(previewed);
  }
  void focusTile(tile.key);
}

const ARROW_STEP: Readonly<Record<string, -1 | 1>> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

function liftedKey(event: KeyboardEvent, tile: Tile, target: number, rowIndex: number): boolean {
  if (event.key in ARROW_STEP) pickRow(tile, target, ARROW_STEP[event.key]!);
  else if (event.key === 'Enter' || event.key === ' ') dropLiftedOn(tile, target, rowIndex);
  else if (event.key === 'Escape') {
    dropLifted();
    announce(m.value.liftCancelled(tileTitle(tile)));
  } else return false;
  return true;
}

function lift(tile: Tile, rowIndex: number): void {
  lifted.value = { key: tile.key, target: rowIndex };
  moving.value = { key: tile.key };
  previewAll(moving.value);
  announce(m.value.lifted(tileTitle(tile), nameOf(board.value[rowIndex]!.term)));
}

const REMOVE_KEYS = ['Delete', 'Backspace'];

function restingKey(event: KeyboardEvent, tile: Tile, rowIndex: number): boolean {
  if (event.key === ' ') lift(tile, rowIndex);
  else if (REMOVE_KEYS.includes(event.key)) remove(tile);
  else return false;
  return true;
}

function onTileKey(event: KeyboardEvent, tile: Tile, rowIndex: number): void {
  if (event.target !== event.currentTarget || locked.value) return;
  const current = lifted.value?.key === tile.key ? lifted.value : null;
  const handled = current ? liftedKey(event, tile, current.target, rowIndex) : restingKey(event, tile, rowIndex);
  if (handled) event.preventDefault();
}
function dropLifted(): void {
  lifted.value = null;
  moving.value = null;
  stopPreview();
}
function onTileBlur(tile: Tile): void {
  if (lifted.value?.key === tile.key) dropLifted();
}

watch(hoverReason, (reason) => {
  if (reason) announceDrop(reason);
});
watch(
  () => (dragging.value ? over.value : null),
  (target) => {
    const what = moving.value;
    const row = target?.startsWith('row:') ? board.value.find((r) => `row:${termKey(r.term)}` === target) : undefined;
    if (what && row) previewRow(what, row.term);
  },
);

const drag = pointerDrag<Moving>({
  begin(what) {
    dragging.value = what;
    moving.value = what;
    lifted.value = null;
    previewAll(what);
  },
  over(target) {
    over.value = target;
  },
  accepts(what, target) {
    if (target === 'pool' || target === 'bin') return 'key' in what;
    return !target.startsWith('row:') || !isHome(board.value, what, target.slice(4));
  },
  drop(what, target, from) {
    const preview = target.startsWith('row:') ? previews.value.get(target.slice(4)) : undefined;
    endDrag();
    const key = dropOn(what, target, from);
    showPreviewed(preview?.attached ?? null);
    if (key !== null && preview?.verdict?.kind === 'violation') shakeOnceLanded(key);
  },
  cancel() {
    endDrag();
  },
});
function grab(event: PointerEvent, what: Moving): void {
  if (locked.value || (sheet.value && !('key' in what))) return;
  drag.down(event, event.currentTarget as HTMLElement, what);
}
function endDrag(): void {
  dragging.value = null;
  over.value = null;
  if (!lifted.value) {
    moving.value = null;
    stopPreview();
  }
}
function takeOut(what: Moving): void {
  const found = 'key' in what ? findTile(board.value, what.key) : undefined;
  if (found) remove(found.row.tiles[found.index]!, false);
}
function dropOn(what: Moving, target: DropTarget, from: DOMRect): number | null {
  if (target === 'pool' || target === 'bin') {
    takeOut(what);
    return null;
  }
  const term = board.value.find((row) => `row:${termKey(row.term)}` === target)?.term;
  if (!term) return null;
  if ('code' in what) return add(what.code, term, from);
  if ('slot' in what) return addSlotTo(what.slot, what.credits, term, from);
  const found = findTile(board.value, what.key);
  if (!found) return null;
  change(moveTile(board.value, what.key, term), m.value.moved(tileTitle(found.row.tiles[found.index]!), nameOf(term)), false, { flip: `tile-${what.key}`, rect: from });
  return what.key;
}

const { panel, sheet, show: showPanel } = useSidePanel();

function togglePanel(which: Exclude<PanelName, 'closed'>): void {
  addedInSheet.value = '';
  showPanel(panel.value === which ? 'closed' : which);
}
function closePanel(which: Exclude<PanelName, 'closed'>): void {
  showPanel('closed');
  if (sheet.value) return;
  void nextTick(() => document.querySelector<HTMLElement>(`[aria-controls="plan-${which}"]`)?.focus());
}
function addCoursesTo(event: Event, key: string): void {
  focusDialogOpener(event);
  addTarget.value = key;
  addedInSheet.value = '';
  showPanel('courses');
  if (sheet.value) return;
  void nextTick(() => document.getElementById('course-search')?.focus());
}

const tabs = ref<InstanceType<typeof PlanTabs> | null>(null);
function whatIf(): void {
  if (plan.value && !busy.value) void tabs.value?.copy(m.value.whatIfName(plan.value.name));
}

function canLeavePlan(): boolean {
  if (!session.busy.value || !auth.signedIn) return true;
  toast.show(m.value.savingWait);
  return false;
}

onBeforeRouteLeave(canLeavePlan);
onBeforeRouteUpdate((to, from) => to.params.id === from.params.id || canLeavePlan());

function onBeforeUnload(event: BeforeUnloadEvent): void {
  if (session.busy.value) event.preventDefault();
}

onMounted(() => {
  window.addEventListener('keydown', onWindowKey);
  window.addEventListener('beforeunload', onBeforeUnload);
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onWindowKey);
  window.removeEventListener('beforeunload', onBeforeUnload);
  drag.stop();
  stopPreview();
  clearIssueMove();
});

usePageTitle(() => plan.value?.name ?? m.value.title);
</script>

<template>
  <div class="page planner-page">
    <header class="page-head">
      <div>
        <RouterLink class="back-link" :to="{ name: 'plan-list' }" data-test="back-to-list"><Icon name="left" size="sm" /><span>{{ m.allPlansLink }}</span></RouterLink>
        <div class="plan-title">
          <h1 ref="heading" tabindex="-1">{{ plan?.name ?? m.title }}</h1>
          <span v-if="locked" class="chip" role="status" data-test="locked-note"><Icon name="lock" size="sm" />{{ m.lockedNote }}</span>
        </div>
        <p class="sr-only" data-test="keyboard-hint">{{ m.keyboardHint(chordHint('Z')) }}</p>
      </div>
      <div v-if="plan" class="head-actions">
        <button class="btn icon-only" type="button" :disabled="history.length === 0 || locked" :aria-label="m.undo" :title="`${m.undo} (${chordHint('Z')})`" data-test="undo" @click="undo"><Icon name="undo" size="sm" /></button>
        <button class="btn lock" type="button" :aria-label="locked ? m.unlock : m.lock" :title="locked ? m.unlock : m.lock" data-test="lock" @click="toggleLock"><span class="lock-face" :data-other="locked ? m.lock : m.unlock"><span class="icon-label"><Icon :name="locked ? 'unlock' : 'lock'" size="sm" /><span class="lock-word">{{ locked ? m.unlock : m.lock }}</span></span></span></button>
        <button class="btn" type="button" data-test="share-plan" :aria-label="m.share" :title="m.share" @click="openSharing"><Icon name="globe" size="sm" /><span class="share-word">{{ m.share }}</span></button>
        <button :class="['btn', isEmpty ? 'primary' : 'action']" type="button" :disabled="locked" data-test="generate-into" @click="generate"><Icon name="flag" size="sm" />{{ m.generateShort }}</button>
      </div>
    </header>

    <div v-if="loaded.status.value === 'failed' && statusOf(loaded.error.value) === 404" class="callout bad" role="alert">
      <Icon name="alert" />
      <div>
        <p>{{ m.notFound }}</p>
        <RouterLink class="btn sm" :to="{ name: 'plan-list' }">{{ m.allPlansLink }}</RouterLink>
      </div>
    </div>
    <LoadSwap v-else-if="!plan || loaded.status.value !== 'loaded'" :status="loaded.status.value" :failed-text="m.loadFailed" @retry="retryPlan">
      <template #skeleton>
        <div class="editor-skeleton">
          <Skeleton shape="block" height="112px" />
          <div class="skeleton-terms"><Skeleton v-for="n in 3" :key="n" shape="block" height="360px" /></div>
        </div>
      </template>
    </LoadSwap>

    <template v-else>
      <div class="editor-bar">
        <PlanTabs :id="plan.id" ref="tabs" :name="plan.name" :curriculum="plan.curriculum" :busy="busy" @what-if="whatIf" @plan-missing="retryCheck" />
        <PanelToggles :panel="panel" :attached="panelPreview?.attached ?? issues" :checking="issuesStatus === 'loading'" @toggle="togglePanel" />
      </div>
      <StatusStrip :attached="issues" :check-status="issuesStatus" :earned="earned?.total ?? null" :save-state="saveState.status" @retry="retryFromStrip" />
      <p v-if="saveState.status === 'failed'" class="callout bad save-error" role="alert" data-test="save-error">
        <Icon name="alert" />
        <span v-if="saveState.serverText">{{ m.saveRefused.lead }} (<span lang="en">{{ saveState.serverText }}</span>). {{ m.saveRefused.rest }}</span>
        <span v-else>{{ m.saveFailed }}</span>
      </p>
      <div v-if="changedElsewhereId === id" class="callout warn" role="alert" data-test="changed-elsewhere">
        <Icon name="alert" />
        <div>
          <p>{{ m.changedElsewhere }}</p>
          <button class="btn sm" type="button" @click="dismissChangedElsewhere">{{ m.dismiss }}</button>
        </div>
      </div>

      <div ref="boardEl" class="planner-layout" :class="{ wide: sheet || panel === 'closed', 'is-locked': locked }">
        <div class="planner-main">
          <h2 class="sr-only">{{ m.termsLabel }}</h2>
          <div class="board" data-drop-gap>
            <TransitionGroup name="row" tag="div" class="rows" role="list" :aria-label="m.termsLabel">
              <div
                v-for="(row, r) in rows"
                :key="row.key"
                role="listitem"
                :class="['trow', row.tone, row.drop?.tone, { over: dropRow === row.key || lifted?.target === r, 'drop-target': lifted?.target === r, current: row.current, stale: !fresh }]"
                :aria-labelledby="`term-${row.key}`"
                :data-flip="`term-${row.key}`"
                :data-drop="`row:${row.key}`"
                :data-test="`term-${row.key}`"
              >
                <TermHead :heading-id="`term-${row.key}`" :name="row.name" :when="row.when" :summer="row.summer" :current="row.current" :load="row.load" :meter="row.meter" :cap="row.cap" :issues="row.issues">
                  <ul v-if="row.issues.length" class="sr-only">
                    <li v-for="(issue, i) in row.issues" :key="i" :data-test="`row-issue-${issue.kind}`">{{ m.kinds[issue.kind] }}: {{ m.issue[issue.code](issue, ctx) }} {{ issue.citation }}</li>
                  </ul>
                </TermHead>
                <ul class="tiles">
                  <li
                    v-for="c in row.inProgress"
                    :id="c.placement ? `tile-${c.placement.tile.key}` : undefined"
                    :key="`now-${c.code}`"
                    :class="[c.placement?.classes ?? 'ptile', 'locked']"
                    :tabindex="c.placement ? -1 : undefined"
                    :title="c.placement?.tip || undefined"
                    :aria-label="c.placement?.label"
                    :aria-describedby="c.placement ? `tile-${c.placement.tile.key}-body` : undefined"
                    :data-test="`now-${c.code}`"
                  >
                    <CourseTile :id="c.placement ? `tile-${c.placement.tile.key}-body` : undefined" context="board" :code="c.code" :name="c.name ?? undefined" :credits="c.credits" :group="c.colour" :state="c.placement?.issues.length ? c.placement.state : { kind: 'inProgress' }">
                      <span v-if="c.placement?.tip" class="sr-only">{{ c.placement.tip }}</span>
                    </CourseTile>
                  </li>
                  <li
                    v-for="t in row.tiles"
                    :id="`tile-${t.tile.key}`"
                    :key="t.tile.key"
                    :class="[t.classes, { lifted: lifted?.key === t.tile.key, 'dragging-src': isDragged(t.tile) }]"
                    :tabindex="locked ? undefined : 0"
                    :title="[t.group, t.tip].filter(Boolean).join('\n') || undefined"
                    :aria-label="t.label"
                    :aria-describedby="`tile-${t.tile.key}-body`"
                    :aria-roledescription="locked ? undefined : 'draggable'"
                    :data-flip="`tile-${t.tile.key}`"
                    :data-test="`tile-${t.tile.placement.courseCode ?? 'slot'}`"
                    @keydown="onTileKey($event, t.tile, r)"
                    @blur="onTileBlur(t.tile)"
                    @pointerdown="grab($event, { key: t.tile.key })"
                  >
                    <CourseTile :id="`tile-${t.tile.key}-body`" context="board" :drag="lifted?.key === t.tile.key ? 'lifted' : isDragged(t.tile) ? 'source' : null" :code="t.code" :name="t.name ?? undefined" :credits="t.credits" :group="t.colour" :vacant="t.slot" :state="t.state">
                      <template v-if="!locked" #trailing>
                        <button class="tile-control" type="button" :disabled="r === 0" :aria-label="m.moveEarlier(t.title)" :title="m.moveEarlier(t.title)" data-test="earlier" @click="moveBy(t.tile, -1)"><Icon name="up" size="sm" /></button>
                        <button class="tile-control" type="button" :disabled="r === rows.length - 1" :aria-label="m.moveLater(t.title)" :title="m.moveLater(t.title)" data-test="later" @click="moveBy(t.tile, 1)"><Icon name="down" size="sm" /></button>
                        <button class="tile-control" type="button" :aria-label="m.remove(t.title)" :title="m.remove(t.title)" data-test="remove" @click="remove(t.tile)"><Icon name="x" size="sm" /></button>
                      </template>
                      <span v-if="t.group" class="sr-only" data-test="tile-group">{{ t.group }}</span>
                      <span v-if="t.taken" class="sr-only" data-test="tile-taken">{{ t.taken }}</span>
                      <ul v-if="t.issues.length || t.unknowns.length" class="sr-only">
                        <li v-for="(issue, i) in t.issues" :key="i" :data-test="`tile-issue-${issue.kind}`">
                          {{ m.kinds[issue.kind] }}: {{ m.issue[issue.code](issue, ctx) }} {{ issue.citation }}
                        </li>
                        <li v-if="t.unknowns.length" data-test="tile-issue-unknown">{{ m.unknownWhat(t.unknowns) }}</li>
                      </ul>
                    </CourseTile>
                  </li>
                  <li class="next-place">
                    <div v-if="row.placeholder" :class="['course-drop', row.drop?.tone]" aria-hidden="true" data-test="placeholder">
                      <b>{{ row.placeholder.title }}</b>
                      <span v-if="row.placeholder.credits !== null">+{{ m.credits(row.placeholder.credits) }}</span>
                      <span v-if="row.drop?.reason" class="drop-reason" data-test="drop-reason"><Icon :name="DROP_ICON[row.drop.tone] ?? 'alert'" size="sm" :class="{ spin: row.drop.tone === 'checking' }" /><span :class="row.drop.tone === 'checking' ? 'sr-only' : 'why'">{{ row.drop.reason }}</span></span>
                    </div>
                    <span v-else-if="locked && row.tiles.length === 0 && !row.now" class="empty-term">{{ m.emptyTerm }}</span>
                    <template v-else>
                      <button class="add-here" type="button" :disabled="locked" :aria-label="m.addCoursesTo(row.name)" :data-test="`add-to-${row.key}`" @click="addCoursesTo($event, row.key)"><Icon name="plus" size="sm" />{{ m.addCourses }}</button>
                      <TermCodesButton :row="row.row" :groups="requirementGroups" />
                    </template>
                  </li>
                </ul>
              </div>
            </TransitionGroup>
            <button v-if="board.length" class="add-row" type="button" data-flip="add-row" :disabled="locked || board.length >= MAX_PLAN_TERMS" data-test="add-row" @click="addRow">
              <Icon name="plus" size="sm" /><span>{{ m.addTerm(nameOf(nextTerm(board[board.length - 1]!.term))) }}</span>
            </button>
          </div>

          <details v-if="past" class="card past" data-flip="past" data-test="past">
            <summary>
              <Icon name="chev" size="sm" />
              <h3>{{ m.pastTitle }}</h3>
              <span :title="past.span">{{ m.takenCourses(past.courses.length) }}</span>
              <span>{{ m.accumulated(past.accumulated) }}<template v-if="past.towardTotal !== past.accumulated">, {{ m.countTowardGraduation(past.towardTotal) }}</template></span>
            </summary>
            <ul class="taken-list">
              <li v-for="c in past.courses" :key="c.code">
                <CourseTile as="button" density="mini" :code="c.code" :name="c.name" :group="c.colour" :state="{ kind: 'passed', grade: c.grade }" :title="`${c.name}\n${m.showInExplorer(c.code)}`" :aria-label="`${c.code} ${c.name}. ${m.showInExplorer(c.code)}`" :data-test="`past-${c.code}`" @click="showInExplorer(c.code)" />
              </li>
            </ul>
          </details>
        </div>

        <SidePanel
          id="plan-courses"
          :title="m.courses"
          :open="panel === 'courses'"
          :sheet="sheet"
          close-hook="close-courses"
          :class="{ 'can-drop': draggingPlaced, over: draggingPlaced && over === 'pool' }"
          :data-drop="draggingPlaced ? 'pool' : undefined"
          data-test="tray"
          @close="closePanel('courses')"
        >
          <template #count><span v-if="curriculum.status.value === 'loaded'" class="tray-count" data-test="courses-count">{{ toPlace.length }}</span></template>
          <template v-if="targetRow" #load>
            <div class="sheet-load" data-test="sheet-load">
              <b>{{ targetRow.name }}</b>
              <TermLoad v-if="targetRow.load" :load="targetRow.load" :meter="targetRow.meter" :cap="targetRow.cap" :label="targetRow.name" hook="sheet-term-load" />
              <p role="status" data-test="sheet-added">{{ addedInSheet }}</p>
            </div>
          </template>
          <div ref="trayTools" class="tray-tools" tabindex="-1">
            <label class="search-field">
              <span class="sr-only">{{ m.search }}</span>
              <Icon name="search" size="sm" />
              <input id="course-search" v-model="query" class="input" type="search" :placeholder="m.searchPlaceholder" />
            </label>
            <div class="field add-to">
              <span class="label">{{ m.addTo }}</span>
              <SelectMenu v-model="addTarget" class="wrap-value" :options="board.map((row) => ({ value: termKey(row.term), label: nameOf(row.term) }))" :aria-label="m.addTo" data-test="add-to" />
            </div>
            <GroupFilter v-model="poolGroup" narrow :groups="poolGroups" :total="poolTotal" :extras="poolExtras" :label="m.groupFilter" data-test="pool-group" />
          </div>
          <LoadSwap v-if="curriculum.status.value !== 'loaded'" class="tray-load" :status="curriculum.status.value" :failed-text="statusOf(curriculum.error.value) === 404 ? m.noCurriculum : m.curriculumFailed" @retry="retryCourses">
            <template #skeleton><div class="tray-list"><Skeleton v-for="n in 5" :key="n" shape="block" height="72px" /></div></template>
          </LoadSwap>
          <div v-else class="tray-scroll">
            <StatusRegion>
              <p v-if="unplaced.length === 0" class="tray-note">{{ m.allPlaced }}</p>
              <p v-else-if="shown.length === 0" class="tray-note">{{ m.noMatch }}</p>
            </StatusRegion>
            <ul v-if="shown.length > 0" class="tray-list">
              <li
                v-for="{ course, colour } in shown"
                :key="course.code"
                :class="['pcourse', { 'dragging-src': dragging && 'code' in dragging && dragging.code === course.code }]"
                :data-flip="`pool-${course.code}`"
                :data-test="`pool-${course.code}`"
                @pointerdown="grab($event, { code: course.code })"
              >
                <CourseTile :code="course.code" :name="courseName(course, locale.lang)" :credits="course.credits" :group="colour" context="tray" :state="trayState(course.code)" whole-name>
                  <template #trailing>
                    <button
                      :id="`add-${course.code}`"
                      class="btn action sm icon-only add-btn"
                      type="button"
                      :disabled="locked"
                      :aria-label="trayAction(course.code)"
                      :title="trayAction(course.code)"
                      :data-test="`add-${course.code}`"
                      @click="addFromTray(course.code)"
                    >
                      <Icon name="plus" size="sm" />
                    </button>
                  </template>
                </CourseTile>
              </li>
            </ul>
            <ul v-if="slotsShown.length" class="tray-list slot-offers">
              <li v-for="s in slotsShown" :key="s.group.id" class="pcourse slot" data-test="slot-offer" @pointerdown="grab($event, { slot: s.group.id, credits: s.credits })">
                <CourseTile :code="m.electives" :name="localGroupName(s.group, locale.lang)" :credits="s.credits" :group="s.colour" context="tray" vacant :state="{ kind: 'slot' }" whole-name>
                  <template #trailing>
                    <button
                      class="btn action sm icon-only add-btn"
                      type="button"
                      :disabled="locked"
                      :aria-label="m.addSlot(localGroupName(s.group, locale.lang), addTargetTerm ? nameOf(addTargetTerm) : '')"
                      :title="m.addSlot(localGroupName(s.group, locale.lang), addTargetTerm ? nameOf(addTargetTerm) : '')"
                      data-test="add-slot"
                      @click="showAdded(addSlotTo(s.group.id, s.credits))"
                    >
                      <Icon name="plus" size="sm" />
                    </button>
                  </template>
                </CourseTile>
              </li>
            </ul>
          </div>
        </SidePanel>

        <SidePanel
          id="plan-check"
          :title="m.issuesTitle"
          :open="panel === 'check'"
          :sheet="sheet"
          close-hook="close-check"
          prints
          :aria-busy="issuesStatus === 'loading'"
          data-test="issues-panel"
          @close="closePanel('check')"
        >
          <IssuesPanel
            :earned="earned?.byRequirement ?? null"
            :attached="issues"
            :status="issuesStatus"
            :ctx="ctx"
            :preview="panelPreview"
            @retry="retryCheck"
            @focus-tile="jumpTo"
          >
            <template #issue-action="{ issue }">
              <template v-if="canCheckMove(issue)">
                <button class="btn sm" type="button" data-test="check-issue-move" :aria-busy="resultFor(issue)?.status === 'checking'" :aria-label="issueMoveLabel(m.checkIssueMove, issue)" :aria-disabled="resultFor(issue)?.status === 'checking'" @click="suggestMove(issue)"><Icon :name="resultFor(issue)?.status === 'checking' ? 'refresh' : 'search'" size="sm" :class="{ spin: resultFor(issue)?.status === 'checking' }" />{{ m.checkIssueMove }}</button>
                <button v-if="issueMove?.issue === issue && issueMove.result.status === 'ready'" class="btn sm primary" type="button" data-test="apply-issue-move" :aria-label="issueMoveLabel(m.moveToTerm(nameOf(issueMove.result.term)), issue)" @click="applyIssueMove(issue)">{{ m.moveToTerm(nameOf(issueMove.result.term)) }}</button>
                <span class="move-status" :class="{ 'sr-only': !resultFor(issue) || ['ready', 'checking'].includes(resultFor(issue)!.status) }" role="status" data-test="issue-move-status">{{ issueMoveMessage(issue) }}</span>
              </template>
            </template>
          </IssuesPanel>
        </SidePanel>
      </div>
    </template>

    <Transition name="bin">
      <div v-if="draggingPlaced" class="drop-bin" :class="{ over: over === 'bin' }" data-drop="bin" data-test="drop-bin"><Icon name="trash" /><b>{{ m.removeHere }}</b></div>
    </Transition>

    <SharePlanDialog v-if="plan" :open="sharing" :plan-id="plan.id" :plan-name="plan.name" @close="sharing = false" />

    <p class="sr-only" aria-live="polite" data-test="announcer">{{ announcement }}</p>
  </div>
</template>

<style scoped>
.planner-page { max-width: 1480px; gap: 16px; }
.back-link { display: inline-flex; align-items: center; gap: 4px; margin-bottom: 4px; font-weight: 600; font-size: var(--fs-sm); color: var(--ink-2); text-decoration: none; }
.page-head > div:first-child { min-width: 0; flex: 1 1 240px; }
.page-head h1 { min-width: 0; overflow-wrap: anywhere; }
.plan-title { display: flex; align-items: center; gap: 12px; min-width: 0; }
.plan-title .chip { flex: none; }
.lock-face { display: grid; justify-items: center; }
.lock-face::after { content: attr(data-other) / ''; height: 0; padding-left: 24px; overflow: hidden; visibility: hidden; }
.head-actions { gap: 8px; }
.editor-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px 16px; flex-wrap: wrap; }
.save-error { overflow-wrap: anywhere; }
.editor-skeleton { display: grid; gap: 16px; }
.skeleton-terms { display: grid; grid-template-columns: repeat(auto-fit, minmax(236px, 1fr)); gap: 12px; }

.planner-layout { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 16px; align-items: start; }
.planner-layout.wide { grid-template-columns: minmax(0, 1fr); }
.planner-main { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; min-width: 0; }

.board { container: board / inline-size; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.rows { display: contents; }
.trow {
  display: flex; flex-direction: column; gap: 12px; min-width: 0; padding: 12px;
  background: var(--surface-2); border: 1px solid var(--edge); border-radius: var(--r);
  transition: border-color var(--dur-small) var(--ease-out), background-color var(--dur-small) var(--ease-out), box-shadow var(--dur-small) var(--ease-out);
}
.trow.stale { --meter-opacity: 0.55; }
.trow.current { border-color: var(--edge-strong); }
.tiles { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 188px), 1fr)); gap: 8px; align-content: start; }
.next-place { --place-height: calc(90px + var(--tile-line-board)); display: grid; grid-template-rows: minmax(0, 1fr); grid-auto-rows: auto; gap: 8px; min-width: 0; min-height: var(--place-height); }
.empty-term { display: grid; place-items: center; font-size: var(--fs-sm); color: var(--ink-2); }

.pcourse, .ptile { position: relative; min-width: 0; border-radius: var(--r-sm); user-select: none; -webkit-user-select: none; cursor: grab; transition: opacity var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-spring); }
.ptile:focus-visible { outline: 2px solid var(--info); outline-offset: 2px; }
.ptile.locked, .is-locked .ptile, .is-locked .pcourse { cursor: default; }
.ptile.lifted { z-index: 1; }
@media (hover: hover) {
  .back-link:hover { color: var(--ink); }
  .add-here:hover, .add-row:hover:not(:disabled) { background: var(--surface-3); color: var(--ink); }
}
.ghost-tile { transition: none !important; position: fixed; left: 0; top: 0; z-index: 95; margin: 0; list-style: none; pointer-events: none; box-shadow: var(--shadow-lg); will-change: transform; transform-origin: 40% 50%; }
@media (hover: hover) and (pointer: fine) {
  .ptile :deep(.course-controls) { position: absolute; right: 0; bottom: 0; height: calc(var(--tile-line-board) - 1px); padding: 0 4px 0 8px; background: inherit; }
}
.ghost-tile :deep(.course-controls) { visibility: hidden; }
@media (hover: hover) and (pointer: fine) { :global(body.dragging), :global(body.dragging *) { cursor: grabbing !important; user-select: none; -webkit-user-select: none; } }
.course-drop { padding: 8px; overflow: hidden; text-align: center; }
.course-drop b { font-size: var(--fs-sm); font-weight: 600; color: var(--ink); overflow-wrap: anywhere; }
.course-drop.ok-drop { border-color: var(--ok); }
.course-drop.warn-drop { border-color: var(--warn); }
.course-drop.bad-drop { border-color: var(--bad); }
.drop-reason { display: inline-flex; align-items: flex-start; justify-content: center; gap: 4px; min-width: 0; font-weight: 600; line-height: 1.35; color: var(--ink); text-align: left; }
.drop-reason .icon { flex: none; width: 14px; height: 14px; margin-top: 1px; }
.drop-reason .why { min-width: 0; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; overflow: hidden; }

.add-here, .add-row { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 40px; padding: 8px 12px; border: 1px dashed var(--edge-strong); border-radius: var(--r-sm); background: var(--bg); color: var(--ink-2); font: inherit; font-size: var(--fs-sm); font-weight: 600; cursor: pointer; user-select: none; -webkit-user-select: none; transition: background-color var(--dur-small) var(--ease-out), color var(--dur-small) var(--ease-out); }
.add-row { min-height: 56px; border-radius: var(--r); scroll-margin-bottom: calc(var(--tabbar-reserve, 0px) + 16px); }
.add-row:disabled { opacity: 0.5; cursor: not-allowed; }
.row-enter-active { transition: opacity var(--dur-medium) var(--ease-out), transform var(--dur-medium) var(--ease-spring); }
.row-enter-from { opacity: 0; transform: translateX(16px); }

.trow.ok-drop { border-color: color-mix(in oklab, var(--ok) 50%, var(--edge)); }
.trow.warn-drop { border-color: color-mix(in oklab, var(--warn) 55%, var(--edge)); }
.trow.bad-drop { border-color: color-mix(in oklab, var(--bad) 50%, var(--edge)); }
.trow.over { border-color: var(--info); box-shadow: 0 0 0 2px var(--info); background: var(--surface); }
.trow.over.ok-drop { border-color: var(--ok); box-shadow: 0 0 0 2px var(--ok); }
.trow.over.warn-drop { border-color: var(--warn); box-shadow: 0 0 0 2px var(--warn); }
.trow.over.bad-drop { border-color: var(--bad); box-shadow: 0 0 0 2px var(--bad); }
.trow.over.home { border-color: var(--edge-strong); box-shadow: none; }

.past { padding: 0; }
.past summary { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; padding: 16px; list-style: none; cursor: pointer; font-size: var(--fs-sm); color: var(--ink-2); font-variant-numeric: tabular-nums; }
.past summary::-webkit-details-marker { display: none; }
.past summary .icon { margin-right: -8px; transition: transform var(--dur-small) var(--ease-spring); }
.past[open] summary .icon { transform: rotate(90deg); }
.past summary h3 { font-size: var(--fs-md); font-weight: 600; color: var(--ink); }
.taken-list { list-style: none; margin: 0; padding: 0 16px 16px; display: grid; grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 8px; }

.sheet-load { display: grid; gap: 4px; }
.sheet-load b { font-weight: 600; color: var(--ink); }
.sheet-load p { margin: 0; min-height: 1.5em; }
.tray-count { font-size: var(--fs-md); color: var(--ink-3); font-variant-numeric: tabular-nums; }
.tray-tools { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.tray-tools:focus { outline: none; }
.add-to { grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 12px; }
.tray-load { padding-top: 12px; }
.tray-scroll { padding-top: 4px; }
.tray-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
.tray-scroll .tray-list { padding-top: 8px; }
.tray-note { margin: 12px 0 4px; font-size: var(--fs-md); color: var(--ink-2); }
.move-status { flex: 1 0 100%; font-size: var(--fs-sm); color: var(--ink-2); }

.drop-bin {
  position: fixed; left: 50%; bottom: 24px; z-index: 96; transform: translateX(-50%); display: flex; align-items: center; gap: 12px; padding: 16px 22px; white-space: nowrap;
  border-radius: var(--r-lg); background: var(--surface); border: 2px dashed var(--edge-strong); box-shadow: var(--shadow-lg); color: var(--ink-2);
  transition: transform var(--dur-small) var(--ease-spring), background-color var(--dur-small) var(--ease-out), border-color var(--dur-small) var(--ease-out), color var(--dur-small) var(--ease-out);
}
.drop-bin b { font-weight: 600; }
.drop-bin.over { transform: translateX(-50%) scale(1.03); border-color: var(--bad); border-style: solid; color: color-mix(in oklab, var(--bad) 85%, var(--ink)); }
.bin-enter-active, .bin-leave-active { transition: opacity var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-spring); }
.bin-enter-from, .bin-leave-to { opacity: 0; transform: translate(-50%, 24px); }

@media screen and (max-width: 1100px) {
  .planner-layout { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 960px) { .drop-bin { bottom: calc(var(--tabbar-reserve, 88px) + 8px); } }
@media (max-width: 620px) {
  .planner-page { gap: 12px; }
  .page-head { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 4px 12px; }
  .page-head > div:first-child { display: contents; }
  .plan-title { grid-column: 1 / -1; grid-row: 2; }
  .back-link { margin: 0; min-height: 40px; padding-right: 12px; }
  .back-link > span, .lock-word, .share-word { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .head-actions .btn:is(.lock, :has(> .share-word)) { width: var(--control); }
  .lock-face::after { content: none; }
  .editor-bar { flex-wrap: nowrap; gap: 8px; }
}
@media print {
  .back-link, .page-head p, .panel-toggles, .next-place, .add-row, .trow:not(:has(.ptile)), .ptile :deep(.course-controls) { display: none; }
  .planner-layout, .planner-main, .board, .rows { display: block; }
  .trow, .past { margin-bottom: 12px; }
  .tiles { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .ptile :deep(.course-name) { display: block; }
  .past::details-content { content-visibility: visible; }
}
</style>
