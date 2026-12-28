<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { focusDialogOpener, runThenFocus } from '../focus.js';
import { onBeforeRouteLeave, onBeforeRouteUpdate, RouterLink, useRouter } from 'vue-router';
import { statusOf } from '../api.js';
import { useAuth } from '../auth/store.js';
import CourseTile from '../components/CourseTile.vue';
import LoadSwap from '../components/LoadSwap.vue';
import SelectMenu from '../components/SelectMenu.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { courseName, localGroupName, matches } from '../curriculum/present.js';
import { groupClass, groupGlyph, type GroupId } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import { shake } from '../motion.js';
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
import { play, reducedMotion, snapshot, tokenMs, type Lift } from './flip.js';
import { BAR_CODES, KIND_STYLE, onlyBarCodes } from './issue-view.js';
import IssuesPanel from './IssuesPanel.vue';
import { isLocked, setLocked } from './lock.js';
import { PLANNER_MESSAGES } from './messages.js';
import PanelToggles from './PanelToggles.vue';
import PlanTabs from './PlanTabs.vue';
import { usePlanCourses, usePlanView } from './present.js';
import { useDropPreview, usePlanSession, type IssueMoveResult } from './session.js';
import { isStacked, useSidePanel, type SidePanel } from './side-panel.js';
import StatusStrip from './StatusStrip.vue';
import TermLoad from './TermLoad.vue';
import TileStatus from './TileStatus.vue';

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
const stripEl = ref<HTMLElement | null>(null);
const checkPanel = ref<InstanceType<typeof IssuesPanel> | null>(null);
const heading = ref<HTMLHeadingElement | null>(null);
const trayTitle = ref<HTMLHeadingElement | null>(null);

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
    addTarget.value = termKey(start.find((row) => compareTerms(row.term, currentTermNow()) >= 0)?.term ?? start[0]!.term);
    void nextTick(startAtAddTarget);
  },
  revert(toSaved) {
    const refused = board.value;
    animate(toSaved);
    forgetUnsaved();
    shakeReturned(refused);
    lifted.value = null;
  },
  changedElsewhere() {
    changedElsewhereId.value = props.id;
    retryPlan();
  },
});
const { plan, board, saved, newKey, issues, issuesStatus, fresh, retryCheck, showPreviewed, saveState, busy, save, loaded } = session;
const { moving, previews, previewRow, previewAll, stopPreview, checkIssueMove } = useDropPreview(session);
const courses = usePlanCourses(plan);
const { curriculum, catalog, groupNames, slotOffers, passedCodes, past, earned, inProgressNow, auditPending } = courses;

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

const retryCourses = runThenFocus(curriculum.reload, trayTitle);

const dragging = shallowRef<Moving | null>(null);
const over = ref<DropTarget | null>(null);
const dropRow = computed(() => (over.value?.startsWith('row:') ? over.value.slice(4) : null));
const draggingPlaced = computed(() => !!dragging.value && 'key' in dragging.value);

const { nameOf, shortName, tileTitle, ctx, hoverKey, panelPreview, dropOf, rows } = usePlanView({ board, issues, courses, moving, previews, lifted, dropRow });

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
  if (!isUndoKey(event) || locked.value || inOwnUndoField(event.target)) return;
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
  const said = add(code) === null ? null : announcement.value;
  if (said && isStacked()) toast.show(said);
  void nextTick(() => document.getElementById(next ? `add-${next.course.code}` : 'course-search')?.focus());
}

const query = ref('');
const RETAKE = 'retake';
const poolGroup = ref<GroupId | typeof RETAKE | ''>('');
const addTargetTerm = computed(() => board.value.find((row) => termKey(row.term) === addTarget.value)?.term ?? board.value[0]?.term ?? null);
const unplaced = computed(() => {
  const placed = placedCodes(board.value);
  const now = new Set(inProgressNow.value.map((c) => c.code));
  return [...catalog.value.values()].filter(({ course }) => !placed.has(course.code) && !now.has(course.code));
});
const toPlace = computed(() => unplaced.value.filter(({ course }) => !passedCodes.value.has(course.code)));
const toRetake = computed(() => unplaced.value.filter(({ course }) => passedCodes.value.has(course.code)));
const poolGroups = computed(() => [...new Set(toPlace.value.map((c) => c.colour))]);
const poolChoices = computed(() => {
  if (poolGroup.value === RETAKE) return toRetake.value;
  if (poolGroup.value) return toPlace.value.filter(({ colour }) => colour === poolGroup.value);
  return query.value.trim() ? unplaced.value : toPlace.value;
});
const shown = computed(() => poolChoices.value.filter(({ course }) => matches(query.value, course.code, course.nameVi, course.nameEn)));
const slotsShown = computed(() => (query.value.trim() ? [] : slotOffers.value.filter(({ colour }) => !poolGroup.value || colour === poolGroup.value)));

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
  const left = button?.getBoundingClientRect().left;
  const before = board.value;
  const next = withNextRow(before);
  board.value = next;
  if (saved.value === before) saved.value = next;
  await nextTick();
  if (!button || left === undefined) return;
  const by = button.getBoundingClientRect().left - left;
  if (by > 0) stripEl.value?.scrollBy?.({ left: by, behavior: scrollBehaviour() });
}

async function jumpTo(key: number): Promise<void> {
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

function restingKey(event: KeyboardEvent, tile: Tile, rowIndex: number): boolean {
  if (event.key === ' ') lift(tile, rowIndex);
  else if (event.key === 'Delete') remove(tile);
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
  if (locked.value) return;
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

const { panel, show: showPanel } = useSidePanel();

function openPanel(which: Exclude<SidePanel, 'closed'>): void {
  showPanel(which);
  if (!isStacked()) return;
  void nextTick(() => (which === 'courses' ? trayTitle.value?.focus() : checkPanel.value?.focus()));
}
function togglePanel(which: Exclude<SidePanel, 'closed'>): void {
  if (panel.value === which && !isStacked()) showPanel('closed');
  else openPanel(which);
}
function closePanel(which: Exclude<SidePanel, 'closed'>): void {
  showPanel('closed');
  void nextTick(() => document.querySelector<HTMLElement>(`[aria-controls="plan-${which}"]`)?.focus());
}
function addCoursesTo(key: string): void {
  addTarget.value = key;
  showPanel('courses');
  void nextTick(() => document.getElementById('course-search')?.focus());
}
function startAtAddTarget(): void {
  const strip = stripEl.value;
  const column = document.getElementById(`term-${addTarget.value}`)?.closest<HTMLElement>('.trow');
  if (strip && column) strip.scrollLeft += column.getBoundingClientRect().left - strip.getBoundingClientRect().left;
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
        <RouterLink class="back-link" :to="{ name: 'plan-list' }" data-test="back-to-list"><Icon name="left" size="sm" />{{ m.allPlansLink }}</RouterLink>
        <h1 ref="heading" tabindex="-1">{{ plan?.name ?? m.title }}</h1>
        <p class="sr-only" data-test="keyboard-hint">{{ m.keyboardHint }}</p>
      </div>
      <div v-if="plan" class="head-actions">
        <button class="btn icon-only" type="button" :disabled="history.length === 0 || locked" :aria-label="m.undo" :title="`${m.undo} (Ctrl+Z)`" data-test="undo" @click="undo"><Icon name="undo" size="sm" /></button>
        <button class="btn icon-only" type="button" :aria-pressed="locked" :aria-label="locked ? m.unlock : m.lock" :title="locked ? m.unlock : m.lock" data-test="lock" @click="toggleLock"><Icon :name="locked ? 'lock' : 'unlock'" size="sm" /></button>
        <button class="btn" type="button" :disabled="busy" data-test="what-if" @click="whatIf"><Icon name="fork" size="sm" />{{ m.whatIf }}</button>
        <button class="btn" type="button" data-test="share-plan" @click="openSharing"><Icon name="globe" size="sm" />{{ m.share }}</button>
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
        <PlanTabs :id="plan.id" ref="tabs" :name="plan.name" :curriculum="plan.curriculum" :busy="busy" />
        <PanelToggles :panel="panel" :attached="panelPreview?.attached ?? issues" :checking="issuesStatus === 'loading'" @toggle="togglePanel" />
      </div>
      <StatusStrip :attached="issues" :check-status="issuesStatus" :earned="earned" :save-state="saveState.status" @retry="retryFromStrip" />
      <p v-if="locked" class="callout info" role="status" data-test="locked-note"><Icon name="lock" size="sm" /><span>{{ m.lockedNote }}</span></p>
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

      <div ref="boardEl" class="planner-layout" :class="{ wide: panel === 'closed', 'is-locked': locked }">
        <div class="planner-main">
          <div ref="stripEl" class="board-strip" :class="{ moving: !!dragging }" data-drop-strip>
            <TransitionGroup name="row" tag="div" class="rows" role="list" :aria-label="m.termsLabel" data-drop-gap>
              <div
                v-for="(row, r) in rows"
                :key="row.key"
                role="listitem"
                :class="['trow', row.tone, row.drop?.tone, { over: dropRow === row.key || lifted?.target === r, 'drop-target': lifted?.target === r, current: row.current, stale: !fresh }]"
                :aria-labelledby="`term-${row.key}`"
                :data-drop="`row:${row.key}`"
                :data-test="`term-${row.key}`"
              >
                <header class="term-head">
                  <div class="tname">
                    <h3 :id="`term-${row.key}`" tabindex="-1">{{ row.name }}</h3>
                    <span v-if="row.current" class="chip ink" data-test="current">{{ m.current }}</span>
                    <span v-else-if="row.summer" class="chip">{{ m.summerShort }}</span>
                  </div>
                  <small class="when" data-test="when">{{ row.when }}</small>
                  <TermLoad v-if="row.load" :load="row.load" :meter="row.meter" :cap="row.cap" :label="row.name" />
                  <ul v-if="row.issues.length" :class="['row-issues', { 'sr-only': onlyBarCodes(row.issues) }]">
                    <li
                      v-for="(issue, i) in row.issues"
                      :key="i"
                      :class="['ri', issue.kind, { 'sr-only': BAR_CODES.has(issue.code) }]"
                      :title="`${m.issue[issue.code](issue, ctx)}\n${issue.citation}`"
                      :data-test="`row-issue-${issue.kind}`"
                    >
                      <Icon :name="KIND_STYLE[issue.kind].icon" size="sm" />
                      <span aria-hidden="true">{{ m.issueTitle[issue.code] }}</span>
                      <span class="sr-only">{{ m.kinds[issue.kind] }}: {{ m.issue[issue.code](issue, ctx) }} {{ issue.citation }}</span>
                    </li>
                  </ul>
                  <p v-if="row.drop?.reason" class="drop-reason" data-test="drop-reason">
                    <Icon :name="DROP_ICON[row.drop.tone] ?? 'alert'" size="sm" :class="{ spin: row.drop.tone === 'checking' }" /><span>{{ row.drop.reason }}</span>
                  </p>
                </header>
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
                    <CourseTile :id="c.placement ? `tile-${c.placement.tile.key}-body` : undefined" :code="c.code" :name="c.name ?? undefined" :credits="c.credits" :group="c.colour">
                      <template #status>
                        <TileStatus :issues="c.placement?.issues ?? []"><Icon name="lock" size="sm" />{{ m.locked }}</TileStatus>
                      </template>
                      <span v-if="c.placement?.tip" class="sr-only">{{ c.placement.tip }}</span>
                    </CourseTile>
                  </li>
                  <li
                    v-for="t in row.tiles"
                    :id="`tile-${t.tile.key}`"
                    :key="t.tile.key"
                    :class="[t.classes, { lifted: lifted?.key === t.tile.key, 'dragging-src': dragging && 'key' in dragging && dragging.key === t.tile.key }]"
                    :tabindex="locked ? undefined : 0"
                    :title="t.tip || undefined"
                    :aria-label="t.label"
                    :aria-describedby="`tile-${t.tile.key}-body`"
                    :aria-roledescription="locked ? undefined : 'draggable'"
                    :data-flip="`tile-${t.tile.key}`"
                    :data-test="`tile-${t.tile.placement.courseCode ?? 'slot'}`"
                    @keydown="onTileKey($event, t.tile, r)"
                    @blur="onTileBlur(t.tile)"
                    @pointerdown="grab($event, { key: t.tile.key })"
                  >
                    <CourseTile :id="`tile-${t.tile.key}-body`" :code="t.code" :name="t.name ?? undefined" :credits="t.credits" :group="t.colour" :vacant="t.slot">
                      <template #status>
                        <TileStatus :issues="t.issues">
                          <span v-if="t.slot">{{ m.slotNotChosen }}</span>
                          <span v-else-if="t.group" data-test="tile-group">{{ t.group }}</span>
                        </TileStatus>
                      </template>
                      <small v-if="t.taken" class="taken" data-test="tile-taken">{{ t.taken }}</small>
                      <ul v-if="t.issues.length || t.unknowns.length" class="sr-only">
                        <li v-for="(issue, i) in t.issues" :key="i" :data-test="`tile-issue-${issue.kind}`">
                          {{ m.kinds[issue.kind] }}: {{ m.issue[issue.code](issue, ctx) }} {{ issue.citation }}
                        </li>
                        <li v-if="t.unknowns.length" data-test="tile-issue-unknown">{{ m.unknownWhat(t.unknowns) }}</li>
                      </ul>
                    </CourseTile>
                    <div class="ptile-acts">
                      <button type="button" :disabled="r === 0" :aria-label="m.moveEarlier(t.title)" :title="m.moveEarlier(t.title)" data-test="earlier" @click="moveBy(t.tile, -1)"><Icon name="left" size="sm" /></button>
                      <button type="button" :disabled="r === rows.length - 1" :aria-label="m.moveLater(t.title)" :title="m.moveLater(t.title)" data-test="later" @click="moveBy(t.tile, 1)"><Icon name="right" size="sm" /></button>
                      <button type="button" :aria-label="m.remove(t.title)" :title="m.remove(t.title)" data-test="remove" @click="remove(t.tile)"><Icon name="x" size="sm" /></button>
                    </div>
                  </li>
                  <li v-if="row.placeholder" class="tile-ph" aria-hidden="true" data-test="placeholder">
                    <span class="k">{{ row.placeholder.title }}</span>
                    <span v-if="row.placeholder.credits !== null">+{{ m.credits(row.placeholder.credits) }}</span>
                  </li>
                  <li v-else-if="locked && row.tiles.length === 0 && !row.now" class="empty-term">{{ m.emptyTerm }}</li>
                </ul>
                <button v-if="!locked" class="add-here" type="button" :aria-label="m.addCoursesTo(row.name)" :data-test="`add-to-${row.key}`" @click="addCoursesTo(row.key)"><Icon name="plus" size="sm" />{{ m.addCourses }}</button>
              </div>
            </TransitionGroup>
            <button v-if="board.length" class="add-row" type="button" :disabled="locked || board.length >= MAX_PLAN_TERMS" data-test="add-row" @click="addRow">
              <Icon name="plus" size="sm" />{{ m.addTerm(nameOf(nextTerm(board[board.length - 1]!.term))) }}
            </button>
          </div>

          <section v-if="past" class="card past" :aria-label="m.pastTitle" data-test="past">
            <div class="past-head">
              <h3>{{ m.pastTitle }}</h3>
              <p><b>{{ past.accumulated }}</b> {{ m.accumulated }}</p>
              <small>{{ past.span }}</small>
            </div>
            <ul class="codes">
              <li v-for="c in past.courses" :key="c.code">
                <button :class="['code', 'press', c.colour && ['c', groupClass(c.colour)]]" type="button" :title="`${c.name}\n${m.showInExplorer(c.code)}`" :data-test="`past-${c.code}`" @click="showInExplorer(c.code)">{{ c.code }}</button>
              </li>
            </ul>
          </section>
        </div>

        <Transition name="panel">
        <section
          v-show="panel === 'courses'"
          id="plan-courses"
          class="card tray"
          :class="{ 'can-drop': draggingPlaced, over: draggingPlaced && over === 'pool' }"
          aria-labelledby="tray-title"
          :data-drop="draggingPlaced ? 'pool' : undefined"
          data-test="tray"
        >
          <div class="tray-head">
            <h2 id="tray-title" ref="trayTitle" tabindex="-1">{{ m.courses }}</h2>
            <span v-if="curriculum.status.value === 'loaded'" class="tray-count" data-test="courses-count">{{ toPlace.length }}</span>
            <button class="btn ghost sm icon-only" type="button" :aria-label="m.closePanel" :title="m.closePanel" data-test="close-courses" @click="closePanel('courses')"><Icon name="x" size="sm" /></button>
          </div>
          <div class="tray-tools">
            <label class="search">
              <span class="sr-only">{{ m.search }}</span>
              <Icon name="search" size="sm" />
              <input id="course-search" v-model="query" class="input" type="search" :placeholder="m.searchPlaceholder" />
            </label>
            <div class="field add-to">
              <span class="label">{{ m.addTo }}</span>
              <SelectMenu v-model="addTarget" class="wrap-value" :options="board.map((row) => ({ value: termKey(row.term), label: nameOf(row.term) }))" :aria-label="m.addTo" data-test="add-to" />
            </div>
            <div v-if="poolGroups.length > 1 || toRetake.length" class="pool-chips" role="group" :aria-label="m.groupFilter">
              <button class="chip" type="button" :aria-pressed="poolGroup === ''" data-test="pool-group-all" @click="poolGroup = ''">{{ m.allGroups }}</button>
              <button v-for="g in poolGroups" :key="g" class="chip" type="button" :aria-pressed="poolGroup === g" :data-test="`pool-group-${g}`" @click="poolGroup = poolGroup === g ? '' : g">
                <span :class="['glyph', 'xs', groupClass(g)]" aria-hidden="true">{{ groupGlyph(g) }}</span>{{ shortName(g) }}
              </button>
              <button v-if="toRetake.length" class="chip" type="button" :aria-pressed="poolGroup === RETAKE" data-test="pool-group-retake" @click="poolGroup = poolGroup === RETAKE ? '' : RETAKE"><Icon name="refresh" size="sm" />{{ m.retake }}</button>
            </div>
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
                <CourseTile :code="course.code" :name="courseName(course, locale.lang)" :credits="course.credits" :group="colour" density="compact">
                  <template v-if="passedCodes.has(course.code)" #status><span class="passed" data-test="passed"><Icon name="check" size="sm" />{{ m.passedMark }}</span></template>
                  <template #trailing>
                    <button
                      :id="`add-${course.code}`"
                      class="btn sm icon-only add-btn"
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
                <CourseTile :code="shortName(s.colour)" :name="localGroupName(s.group, locale.lang)" :credits="s.credits" :group="s.colour" density="compact" vacant>
                  <template #status>{{ m.slotNotChosen }}</template>
                  <template #trailing>
                    <button
                      class="btn sm icon-only add-btn"
                      type="button"
                      :disabled="locked"
                      :aria-label="m.addSlot(localGroupName(s.group, locale.lang), addTargetTerm ? nameOf(addTargetTerm) : '')"
                      :title="m.addSlot(localGroupName(s.group, locale.lang), addTargetTerm ? nameOf(addTargetTerm) : '')"
                      data-test="add-slot"
                      @click="addSlotTo(s.group.id, s.credits)"
                    >
                      <Icon name="plus" size="sm" />
                    </button>
                  </template>
                </CourseTile>
              </li>
            </ul>
          </div>
        </section>
        </Transition>

        <Transition name="panel">
        <IssuesPanel
          v-show="panel === 'check'"
          ref="checkPanel"
          :attached="issues"
          :status="issuesStatus"
          :ctx="ctx"
          :preview="panelPreview"
          @retry="retryCheck"
          @focus-tile="jumpTo"
          @close="closePanel('check')"
        >
          <template #issue-action="{ issue }">
            <template v-if="canCheckMove(issue)">
              <button class="btn sm" type="button" data-test="check-issue-move" :aria-label="issueMoveLabel(m.checkIssueMove, issue)" :aria-disabled="resultFor(issue)?.status === 'checking'" @click="suggestMove(issue)">{{ m.checkIssueMove }}</button>
              <button v-if="issueMove?.issue === issue && issueMove.result.status === 'ready'" class="btn sm primary" type="button" data-test="apply-issue-move" :aria-label="issueMoveLabel(m.moveToTerm(nameOf(issueMove.result.term)), issue)" @click="applyIssueMove(issue)">{{ m.moveToTerm(nameOf(issueMove.result.term)) }}</button>
              <span class="move-status" :class="{ 'sr-only': !resultFor(issue) || resultFor(issue)?.status === 'ready' }" role="status" data-test="issue-move-status">{{ issueMoveMessage(issue) }}</span>
            </template>
          </template>
        </IssuesPanel>
        </Transition>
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
.page-head h1 { overflow-wrap: anywhere; }
.head-actions { gap: 8px; }
.btn[aria-pressed='true'] { background: var(--acc-bg); color: var(--acc-ink); border-color: transparent; }
.editor-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px 16px; flex-wrap: wrap; }
.save-error { overflow-wrap: anywhere; }
.editor-skeleton { display: grid; gap: 16px; }
.skeleton-terms { display: grid; grid-template-columns: repeat(auto-fit, minmax(236px, 1fr)); gap: 12px; }

.planner-layout { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 16px; align-items: start; }
.planner-layout.wide { grid-template-columns: minmax(0, 1fr); }
.planner-main { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; min-width: 0; }
.tray, .issues-panel { position: sticky; top: 16px; max-height: calc(100dvh - 32px); }
.panel-enter-active { transition: opacity var(--dur-medium) var(--ease-out), transform var(--dur-medium) var(--ease-out); }
.panel-enter-from { opacity: 0; transform: translateX(16px); }

.board-strip { position: relative; display: flex; align-items: stretch; gap: 12px; margin: -4px 0; padding: 4px 2px 12px; overflow-x: auto; overscroll-behavior-x: contain; scroll-snap-type: x proximity; scroll-padding-inline: 2px; }
.board-strip.moving { scroll-snap-type: none; }
.rows { flex: 1 0 auto; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(236px, 1fr); gap: 12px; }
.trow {
  display: flex; flex-direction: column; gap: 12px; min-width: 0; min-height: 280px; padding: 12px; scroll-snap-align: start;
  background: var(--surface-2); border: 1px solid var(--edge); border-radius: var(--r);
  transition: border-color var(--dur-small) var(--ease-out), background-color var(--dur-small) var(--ease-out), box-shadow var(--dur-small) var(--ease-out);
}
.trow.stale :deep(.cap), .trow.stale :deep(.course-status) { opacity: 0.55; }
.trow.current { border-color: var(--edge-strong); }
.term-head { display: grid; gap: 8px; padding: 0 4px; }
.tname { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 26px; }
.tname h3 { min-width: 0; font-size: var(--fs-body); font-weight: 600; }
.when { margin-top: -8px; font-size: var(--fs-sm); color: var(--ink-3); font-variant-numeric: tabular-nums; }
.tiles { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; align-content: start; }
.empty-term { padding: 16px 8px; text-align: center; font-size: var(--fs-sm); color: var(--ink-3); }

.pcourse, .ptile { position: relative; min-width: 0; border-radius: var(--r-sm); user-select: none; -webkit-user-select: none; cursor: grab; transition: opacity var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-out); }
.ptile:focus-visible { outline: 2px solid var(--info); outline-offset: 2px; }
.ptile.locked, .is-locked .ptile, .is-locked .pcourse { cursor: default; }
.ptile.lifted { transform: scale(1.03); z-index: 1; box-shadow: var(--shadow-lg); }
.dragging-src { opacity: 0.35; }
.taken { font-size: var(--fs-sm); color: var(--ink-2); }
.pcourse :deep(.course-name) { -webkit-line-clamp: none; line-clamp: none; }
.passed { display: inline-flex; align-items: center; gap: 4px; font-size: var(--fs-sm); color: var(--ink-2); }
.ptile-acts { position: absolute; right: 8px; bottom: 8px; display: flex; gap: 4px; padding: 2px; border-radius: var(--r-xs); background: var(--surface); }
.ptile-acts button { display: grid; place-items: center; width: 26px; height: 26px; padding: 0; border: 0; border-radius: var(--r-xs); background: none; color: var(--ink-2); cursor: pointer; }
.ptile-acts button:disabled { opacity: 0.35; cursor: default; }
.ptile-acts button:focus-visible { outline: 2px solid var(--info); }
.is-locked .ptile-acts { display: none; }
@media (hover: hover) {
  .back-link:hover { color: var(--ink); }
  .add-here:hover, .add-row:hover:not(:disabled) { background: var(--surface-3); color: var(--ink); }
}
@media (hover: hover) and (pointer: fine) and (min-width: 621px) {
  .ptile-acts { opacity: 0; pointer-events: none; transition: opacity var(--dur-press) var(--ease-out); }
  .ptile:hover .ptile-acts, .ptile:focus-within .ptile-acts { opacity: 1; pointer-events: auto; }
  .ptile-acts button:hover:not(:disabled) { background: var(--surface-3); color: var(--ink); }
}
@media (hover: none), (pointer: coarse), (max-width: 620px) {
  .ptile:not(.locked) :deep(.course-foot) { padding-right: 116px; min-height: 32px; }
  .ptile:not(.locked) :deep(.course-foot:has(.chip)) { padding: 0 0 40px; }
  .ptile-acts button { width: 36px; height: 32px; }
}

.ghost-tile { transition: none !important; position: fixed; left: 0; top: 0; z-index: 95; margin: 0; list-style: none; pointer-events: none; box-shadow: var(--shadow-lg); will-change: transform; transform-origin: 40% 50%; }
.ghost-tile .ptile-acts, .ghost-tile .add-btn { display: none; }
@media (hover: hover) and (pointer: fine) { :global(body.dragging), :global(body.dragging *) { cursor: grabbing !important; } }
.tile-ph { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 64px; padding: 8px 12px; border: 2px dashed var(--edge-strong); border-radius: var(--r-sm); font-size: var(--fs-sm); color: var(--ink-2); animation: ph-in var(--dur-small) var(--ease-out); }
.tile-ph .k { min-width: 0; font-weight: 600; overflow-wrap: anywhere; }
@keyframes ph-in { from { opacity: 0; transform: scale(0.95); } }

.add-here, .add-row { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 40px; padding: 8px 12px; border: 1px dashed var(--edge-strong); border-radius: var(--r-sm); background: none; color: var(--ink-2); font: inherit; font-size: var(--fs-sm); font-weight: 600; cursor: pointer; transition: background-color var(--dur-small) var(--ease-out), color var(--dur-small) var(--ease-out); }
.add-row { flex: 0 0 120px; flex-direction: column; border-radius: var(--r); scroll-snap-align: end; }
.add-row:disabled { opacity: 0.5; cursor: not-allowed; }
.row-enter-active { transition: opacity var(--dur-medium) var(--ease-out), transform var(--dur-medium) var(--ease-out); }
.row-enter-from { opacity: 0; transform: translateX(16px); }

.row-issues { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.ri { display: flex; align-items: flex-start; gap: 4px; font-size: var(--fs-sm); color: var(--ink-2); }
.ri .icon { flex: none; margin-top: 2px; }
.ri.violation .icon { color: var(--bad); }
.ri.flag .icon { color: color-mix(in oklab, var(--warn) 72%, var(--ink)); }
.drop-reason { display: none; align-items: flex-start; gap: 8px; margin: 0; font-size: var(--fs-sm); font-weight: 600; line-height: 1.4; }
.drop-reason .icon { flex: none; margin-top: 2px; }
.trow.over .drop-reason { display: flex; }
.trow.ok-drop, .tray.can-drop { border-color: color-mix(in oklab, var(--ok) 50%, var(--edge)); }
.trow.warn-drop { border-color: color-mix(in oklab, var(--warn) 55%, var(--edge)); }
.trow.bad-drop { border-color: color-mix(in oklab, var(--bad) 50%, var(--edge)); }
.trow.over { border-color: var(--info); box-shadow: 0 0 0 2px var(--info); background: var(--surface); }
.trow.over.ok-drop, .tray.over { border-color: var(--ok); box-shadow: 0 0 0 2px var(--ok); }
.trow.over.warn-drop { border-color: var(--warn); box-shadow: 0 0 0 2px var(--warn); }
.trow.over.bad-drop { border-color: var(--bad); box-shadow: 0 0 0 2px var(--bad); }
.trow.over.home { border-color: var(--edge-strong); box-shadow: none; }

.past { display: grid; gap: 12px; padding: 16px; }
.past-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 16px; font-size: var(--fs-sm); color: var(--ink-2); font-variant-numeric: tabular-nums; }
.past-head h3 { font-size: var(--fs-md); font-weight: 600; color: var(--ink); }
.past-head p { margin: 0; }
.past-head b { font-weight: 600; color: var(--ink); }
.past-head small { font-size: inherit; color: var(--ink-3); }
.codes { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; }
.codes .code { border: 0; min-height: 24px; cursor: pointer; }

.tray { display: flex; flex-direction: column; gap: 12px; min-width: 0; padding: 0; overflow: hidden; }
.tray-head { display: flex; align-items: center; gap: 8px; padding: 16px 12px 0 16px; }
.tray-head h2 { font-size: var(--fs-lg); }
.tray-count { flex: 1; font-size: var(--fs-md); color: var(--ink-3); font-variant-numeric: tabular-nums; }
.tray-head .btn { margin-left: auto; }
.tray-tools { display: grid; gap: 12px; padding: 0 16px; }
.search { position: relative; display: block; }
.search .icon { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--ink-3); }
.search .input { padding-left: 36px; }
.add-to { grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 12px; }
.pool-chips { display: flex; flex-wrap: wrap; gap: 4px; }
.pool-chips .chip { font-family: inherit; cursor: pointer; padding: 0 8px; }
.pool-chips .chip[aria-pressed='true'] { background: var(--acc-bg); color: var(--acc-ink); }
.tray-load { padding: 0 16px 16px; }
.tray-scroll { position: relative; min-height: 0; overflow-y: auto; padding: 4px 16px 16px; border-top: 1px solid var(--line); }
.tray-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
.tray-scroll .tray-list { padding-top: 8px; }
.tray-note { margin: 12px 0 4px; font-size: var(--fs-md); color: var(--ink-2); }
.move-status { flex: 1 0 100%; font-size: var(--fs-sm); color: var(--ink-2); }

.drop-bin {
  position: fixed; left: 50%; bottom: 24px; z-index: 96; transform: translateX(-50%); display: flex; align-items: center; gap: 12px; padding: 16px 22px; white-space: nowrap;
  border-radius: var(--r-lg); background: var(--surface); border: 2px dashed var(--edge-strong); box-shadow: var(--shadow-lg); color: var(--ink-2);
  transition: transform var(--dur-small) var(--ease-out), background-color var(--dur-small) var(--ease-out), border-color var(--dur-small) var(--ease-out), color var(--dur-small) var(--ease-out);
}
.drop-bin b { font-weight: 600; }
.drop-bin.over { transform: translateX(-50%) scale(1.03); border-color: var(--bad); border-style: solid; color: color-mix(in oklab, var(--bad) 85%, var(--ink)); }
.bin-enter-active, .bin-leave-active { transition: opacity var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-out); }
.bin-enter-from, .bin-leave-to { opacity: 0; transform: translate(-50%, 24px); }

@media (max-width: 1100px) {
  .planner-layout { grid-template-columns: minmax(0, 1fr); }
  .tray, .issues-panel { position: static; max-height: none; }
  .tray-scroll { max-height: 70dvh; }
}
@media (max-width: 960px) { .drop-bin { bottom: calc(var(--tabbar-reserve, 88px) + 8px); } }
@media (max-width: 620px) {
  .page-head { gap: 12px; }
  .rows { grid-auto-columns: min(82vw, 320px); }
  .board-strip { scroll-snap-type: x mandatory; }
  .add-row { flex-basis: 96px; }
}
@media (prefers-reduced-motion: reduce) { .board-strip { scroll-behavior: auto; } }
</style>
