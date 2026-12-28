<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { focusDialogOpener, runThenFocus } from '../focus.js';
import { onBeforeRouteLeave, onBeforeRouteUpdate, RouterLink, useRouter } from 'vue-router';
import { statusOf } from '../api.js';
import { useAuth } from '../auth/store.js';
import { readStored, writeStored } from '../browser-storage.js';
import SelectMenu from '../components/SelectMenu.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { courseName, localGroupName, matches } from '../curriculum/present.js';
import { groupClass, groupGlyph, type GroupId } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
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
import CapMeter from './CapMeter.vue';
import { pointerDrag, type DropTarget } from './drag.js';
import { FLIP_MS, play, reducedMotion, snapshot, type Lift } from './flip.js';
import { BAR_CODES, KIND_STYLE } from './issue-view.js';
import IssuesPanel from './IssuesPanel.vue';
import { isLocked, setLocked } from './lock.js';
import { PLANNER_MESSAGES } from './messages.js';
import PlanTabs from './PlanTabs.vue';
import { usePlanCourses, usePlanView } from './present.js';
import { useDropPreview, usePlanSession, type IssueMoveResult } from './session.js';
import StatusStrip from './StatusStrip.vue';

const HISTORY_MAX = 50;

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
  },
  revert(toSaved) {
    animate(toSaved);
    forgetUnsaved();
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
const { curriculum, requirementGroups, catalog, groupNames, slotOffers, transcriptCodes, passedCodes, past, inProgressNow, auditPending } = courses;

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
  add(code);
  void nextTick(() => document.getElementById(next ? `add-${next.course.code}` : 'course-search')?.focus());
}

const query = ref('');
const poolGroup = ref<GroupId | ''>('');
const addTargetTerm = computed(() => board.value.find((row) => termKey(row.term) === addTarget.value)?.term ?? board.value[0]?.term ?? null);
const unplaced = computed(() => {
  const placed = placedCodes(board.value);
  const now = new Set(inProgressNow.value.map((c) => c.code));
  return [...catalog.value.values()].filter(({ course }) => !placed.has(course.code) && !now.has(course.code));
});
const unplacedCount = computed(() => unplaced.value.filter(({ course }) => !passedCodes.value.has(course.code)).length);
const poolGroups = computed(() => [...new Set(unplaced.value.map((c) => c.colour))]);
const shown = computed(() =>
  unplaced.value.filter(({ course, colour }) => (!poolGroup.value || colour === poolGroup.value) && matches(query.value, course.code, course.nameVi, course.nameEn)),
);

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
  const top = button?.getBoundingClientRect().top;
  const before = board.value;
  const next = withNextRow(before);
  board.value = next;
  if (saved.value === before) saved.value = next;
  await nextTick();
  if (!button || top === undefined) return;
  const by = button.getBoundingClientRect().top - top;
  if (by > 0) window.scrollBy({ top: by, behavior: scrollBehaviour() });
}

async function jumpTo(key: number): Promise<void> {
  await nextTick();
  const el = document.getElementById(`tile-${key}`);
  if (!el) return;
  if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'center', behavior: scrollBehaviour() });
  el.focus({ preventScroll: true });
  ring(el, 'flash');
}
function ring(el: HTMLElement, cls: 'flash' | 'shake'): void {
  if (reducedMotion()) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
}
function shakeOnceLanded(key: number): void {
  void nextTick(() => {
    const el = document.getElementById(`tile-${key}`);
    if (el) setTimeout(() => ring(el, 'shake'), FLIP_MS);
  });
}

function showInExplorer(code: string): void {
  void router.push({ name: 'explorer', query: { course: code } });
}

async function revealRow(index: number): Promise<void> {
  await nextTick();
  const el = boardEl.value?.querySelectorAll<HTMLElement>('.trow')[index];
  if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest', behavior: scrollBehaviour() });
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

function liftedKey(event: KeyboardEvent, tile: Tile, target: number, rowIndex: number): boolean {
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') pickRow(tile, target, event.key === 'ArrowUp' ? -1 : 1);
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

const RAIL_KEY = 'oc-planner-rail';
const collapsed = ref(readStored(RAIL_KEY) === 'mini');
function toggleRail(): void {
  collapsed.value = !collapsed.value;
  writeStored(RAIL_KEY, collapsed.value ? 'mini' : 'open');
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
        <RouterLink class="back-link" :to="{ name: 'plan-list' }" data-test="back-to-list"><Icon name="left" size="sm" />{{ m.backToList }}</RouterLink>
        <h1 ref="heading" tabindex="-1">{{ plan?.name ?? m.title }}</h1>
        <p>{{ m.editorLead }}</p>
        <p class="sr-only" data-test="keyboard-hint">{{ m.keyboardHint }}</p>
      </div>
      <div v-if="plan" class="head-actions">
        <button
          :class="['btn', { 'lock-on': locked }]"
          type="button"
          :aria-pressed="locked"
          :title="m.lockHint"
          data-test="lock"
          @click="toggleLock"
        >
          <Icon :name="locked ? 'lock' : 'unlock'" size="sm" />{{ locked ? m.unlock : m.lock }}
        </button>
        <button class="btn" type="button" :disabled="history.length === 0 || locked" :title="`${m.undo} (Ctrl+Z)`" data-test="undo" @click="undo"><Icon name="undo" size="sm" />{{ m.undo }}</button>
        <button class="btn" type="button" :disabled="busy" :title="m.whatIfHint" data-test="what-if" @click="whatIf"><Icon name="fork" size="sm" />{{ m.whatIf }}</button>
        <button class="btn primary" type="button" :title="m.shareHint" data-test="share-plan" @click="openSharing"><Icon name="globe" size="sm" />{{ m.share }}</button>
      </div>
    </header>

    <p v-if="loaded.status.value === 'loading'" class="t3">{{ m.loading }}</p>
    <div v-else-if="loaded.status.value === 'failed'" class="callout bad" role="alert">
      <Icon name="alert" />
      <div v-if="statusOf(loaded.error.value) === 404">
        <p>{{ m.notFound }}</p>
        <RouterLink class="btn sm" :to="{ name: 'plan-list' }">{{ m.allPlans }}</RouterLink>
      </div>
      <div v-else>
        <p>{{ m.loadFailed }}</p>
        <button class="btn sm" type="button" @click="retryPlan">{{ m.retry }}</button>
      </div>
    </div>

    <template v-else-if="plan">
      <PlanTabs :id="plan.id" ref="tabs" :name="plan.name" :curriculum="plan.curriculum" :busy="busy" />
      <p v-if="locked" class="callout info small lock-note" role="status" data-test="locked-note"><Icon name="lock" size="sm" /><span>{{ m.lockedNote }}</span></p>
      <StatusStrip :attached="issues" :check-status="issuesStatus" :group-count="requirementGroups.length" :save-state="saveState.status" />
      <p class="small t3">{{ m.curriculum(plan.curriculum.code) }}</p>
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

      <div class="planner-layout" :class="{ 'rail-mini': collapsed }">
        <div ref="boardEl" class="planner-main" :class="{ 'is-locked': locked }">
          <section
            class="card tray"
            :class="{ 'ok-drop': draggingPlaced, over: draggingPlaced && over === 'pool' }"
            aria-labelledby="tray-title"
            :data-drop="draggingPlaced ? 'pool' : undefined"
            data-test="tray"
          >
            <div class="tray-head">
              <h2 id="tray-title" ref="trayTitle" tabindex="-1">{{ m.courses }}</h2>
              <span v-if="curriculum.status.value === 'loaded'" class="chip" data-test="courses-count">{{ m.coursesCount(unplacedCount) }}</span>
              <div v-if="poolGroups.length > 1" class="pool-chips" role="group" :aria-label="m.groupFilter">
                <button class="chip" type="button" :aria-pressed="poolGroup === ''" data-test="pool-group-all" @click="poolGroup = ''">{{ m.allGroups }}</button>
                <button
                  v-for="g in poolGroups"
                  :key="g"
                  :class="['chip', 'soft', groupClass(g)]"
                  type="button"
                  :aria-pressed="poolGroup === g"
                  :data-test="`pool-group-${g}`"
                  @click="poolGroup = poolGroup === g ? '' : g"
                >
                  <span class="glyph xs" aria-hidden="true">{{ groupGlyph(g) }}</span>{{ shortName(g) }}
                </button>
              </div>
              <p v-if="draggingPlaced" class="drop-reason tray-reason"><Icon name="trash" size="sm" /><span>{{ m.dropToRemove }}</span></p>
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
            </div>
            <p v-if="curriculum.status.value === 'loading'" class="t3">{{ m.loading }}</p>
            <div v-else-if="curriculum.status.value === 'failed'" class="callout warn small" role="alert">
              <Icon name="alert" size="sm" />
              <div>
                <p>{{ statusOf(curriculum.error.value) === 404 ? m.noCurriculum : m.curriculumFailed }}</p>
                <button class="btn sm" type="button" @click="retryCourses">{{ m.retry }}</button>
              </div>
            </div>
            <template v-else>
              <StatusRegion>
                <p v-if="unplaced.length === 0" class="small t2">{{ m.allPlaced }}</p>
                <p v-else-if="shown.length === 0" class="small t2">{{ m.noMatch }}</p>
              </StatusRegion>
              <ul v-if="shown.length > 0" class="tray-list">
                <li
                  v-for="{ course, colour } in shown"
                  :key="course.code"
                  :class="['pcourse', groupClass(colour), { 'dragging-src': dragging && 'code' in dragging && dragging.code === course.code }]"
                  :data-flip="`pool-${course.code}`"
                  :data-test="`pool-${course.code}`"
                  @pointerdown="grab($event, { code: course.code })"
                >
                  <span class="top">
                    <span class="k">{{ course.code }}</span>
                    <span class="cr">{{ m.credits(course.credits) }}</span>
                  </span>
                  <span class="nm" :title="courseName(course, locale.lang)">{{ courseName(course, locale.lang) }}</span>
                  <span class="sub">
                    <span class="glabel">{{ shortName(colour) }}</span>
                    <span v-if="passedCodes.has(course.code)" class="mark passed" data-test="passed"><Icon name="check" size="sm" />{{ m.passedMark }} · {{ m.gradeImprovement }}</span>
                    <span v-else-if="transcriptCodes.has(course.code)" class="mark" data-test="in-transcript"><Icon name="file" size="sm" />{{ m.inTranscript }}</span>
                  </span>
                  <button
                    class="add-btn"
                    type="button"
                    :aria-label="trayAction(course.code)"
                    :title="trayAction(course.code)"
                    :id="`add-${course.code}`"
                    :data-test="`add-${course.code}`"
                    @click="addFromTray(course.code)"
                  >
                    <Icon :name="passedCodes.has(course.code) ? 'undo' : 'plus'" size="sm" />
                  </button>
                </li>
              </ul>
            </template>
            <div v-if="slotOffers.length && curriculum.status.value === 'loaded'" class="slot-offers">
              <h3 class="xs t3">{{ m.slotsTitle }}</h3>
              <ul class="tray-list">
                <li
                  v-for="s in slotOffers"
                  :key="s.group.id"
                  :class="['pcourse', 'slot', groupClass(s.colour)]"
                  data-test="slot-offer"
                  @pointerdown="grab($event, { slot: s.group.id, credits: s.credits })"
                >
                  <span class="top">
                    <span class="k">{{ shortName(s.colour) }}</span>
                    <span class="cr">{{ m.credits(s.credits) }}</span>
                  </span>
                  <span class="nm">{{ localGroupName(s.group, locale.lang) }}</span>
                  <span class="sub"><span class="glabel">{{ m.slotNotChosen }}</span></span>
                  <button
                    class="add-btn"
                    type="button"
                    :aria-label="m.addSlot(localGroupName(s.group, locale.lang), addTargetTerm ? nameOf(addTargetTerm) : '')"
                    :title="m.addSlot(localGroupName(s.group, locale.lang), addTargetTerm ? nameOf(addTargetTerm) : '')"
                    data-test="add-slot"
                    @click="addSlotTo(s.group.id, s.credits)"
                  >
                    <Icon name="plus" size="sm" />
                  </button>
                </li>
              </ul>
            </div>
          </section>

          <section v-if="past" class="trow past" :aria-label="m.pastTitle" data-test="past">
            <div class="trow-l">
              <div class="tname"><h3>{{ m.pastTitle }}</h3></div>
              <small class="t3">{{ past.span }}</small>
              <p class="tload"><b class="num">{{ past.accumulated }}</b> {{ m.accumulated }}</p>
            </div>
            <ul class="codes">
              <li v-for="c in past.courses" :key="c.code">
                <button :class="['code', 'c', groupClass(c.colour)]" type="button" :title="`${c.name}\n${m.showInExplorer(c.code)}`" :data-test="`past-${c.code}`" @click="showInExplorer(c.code)">{{ c.code }}</button>
              </li>
            </ul>
          </section>

          <TransitionGroup name="row" tag="div" class="rows" role="list" :aria-label="m.termsLabel" data-drop-gap>
            <div
              v-for="(row, r) in rows"
              :key="row.key"
              role="listitem"
              :class="['trow', row.tone, row.drop?.tone, { over: dropRow === row.key || lifted?.target === r, 'drop-target': lifted?.target === r, stale: !fresh, now: row.now }]"
              :aria-labelledby="`term-${row.key}`"
              :data-drop="`row:${row.key}`"
              :data-test="`term-${row.key}`"
            >
              <div class="trow-l">
                <div class="tname">
                  <h3 :id="`term-${row.key}`" tabindex="-1">{{ row.name }}</h3>
                  <span v-if="row.summer" class="chip info">{{ m.summer }}</span>
                  <span v-if="row.now" class="chip info" data-test="now"><Icon name="lock" size="sm" />{{ m.inProgress }}</span>
                  <small class="when" data-test="when">{{ row.when }}</small>
                </div>
                <div v-if="row.load" class="tload" :class="{ up: row.load.delta > 0, down: row.load.delta < 0 }" :title="row.load.caps" data-test="load">
                  <template v-if="row.load.atLeast">{{ `${m.atLeast} ` }}</template><b :key="row.load.credits" class="pop">{{ row.load.credits }}</b>{{ m.ofCap(row.load.max) }}<span class="sr-only">{{ ` · ${row.load.caps}` }}</span>
                  <span v-if="row.load.delta" :class="['delta', row.load.delta > 0 ? 'up' : 'down']" data-test="load-delta">{{ row.load.delta > 0 ? '+' : '−' }}{{ Math.abs(row.load.delta) }}</span>
                </div>
                <CapMeter v-if="row.meter" :meter="row.meter" :cap="row.cap" variant="editor" :class="{ preview: !!row.load?.delta }">
                  <i :class="['pre', { minus: (row.load?.delta ?? 0) < 0 }]" :style="{ left: `${row.meter.from}%`, width: `${row.meter.to - row.meter.from}%` }" />
                </CapMeter>
                <p v-if="row.drop?.reason" class="drop-reason" data-test="drop-reason">
                  <Icon :name="row.drop.tone === 'ok-drop' ? 'check' : row.drop.tone === 'checking' || row.drop.tone === 'failed-drop' ? 'refresh' : row.drop.tone === 'unknown-drop' ? 'info' : 'alert'" size="sm" /><span>{{ row.drop.reason }}</span>
                </p>
                <ul v-if="row.issues.length" class="row-issues">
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
              </div>
              <ul class="tiles">
                <li
                  v-for="c in row.inProgress"
                  :id="c.placement ? `tile-${c.placement.tile.key}` : undefined"
                  :key="`now-${c.code}`"
                  :class="[c.placement?.classes ?? ['ptile', groupClass(c.colour)], 'locked']"
                  :tabindex="c.placement ? -1 : undefined"
                  :title="c.placement?.tip || undefined"
                  :aria-label="c.placement?.label"
                  :aria-describedby="c.placement ? `tile-${c.placement.tile.key}-body` : undefined"
                  :data-test="`now-${c.code}`"
                >
                  <span v-if="c.placement?.bad" class="flag-badge" aria-hidden="true">!</span>
                  <div :id="c.placement ? `tile-${c.placement.tile.key}-body` : undefined" class="ptile-body">
                    <span class="top">
                      <span class="k">{{ c.code }}</span>
                      <span v-if="c.credits !== null" class="cr">{{ m.credits(c.credits) }}</span>
                    </span>
                    <span v-if="c.name" class="nm">{{ c.name }}</span>
                    <span class="sub"><Icon name="lock" size="sm" />{{ m.locked }}</span>
                    <span v-if="c.placement?.tip" class="sr-only">{{ c.placement.tip }}</span>
                  </div>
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
                  <span v-if="t.bad" class="flag-badge" aria-hidden="true">!</span>
                  <div :id="`tile-${t.tile.key}-body`" class="ptile-body">
                    <span class="top">
                      <span class="k">{{ t.title }}</span>
                      <span v-if="t.credits !== null" class="cr">{{ m.credits(t.credits) }}</span>
                    </span>
                    <span v-if="t.name" class="nm">{{ t.name }}</span>
                    <span v-else-if="t.slot" class="nm t3">{{ m.slotNotChosen }}</span>
                    <span v-if="t.group || t.taken" class="sub">
                      <span v-if="t.taken" class="rt" data-test="tile-taken"><Icon name="refresh" size="sm" />{{ t.taken }}</span>
                      <span v-if="t.group" class="glabel" data-test="tile-group">{{ t.group }}</span>
                    </span>
                    <ul v-if="t.issues.length || t.unknowns.length" class="sr-only">
                      <li v-for="(issue, i) in t.issues" :key="i" :data-test="`tile-issue-${issue.kind}`">
                        {{ m.kinds[issue.kind] }}: {{ m.issue[issue.code](issue, ctx) }} {{ issue.citation }}
                      </li>
                      <li v-if="t.unknowns.length" data-test="tile-issue-unknown">{{ m.unknownWhat(t.unknowns) }}</li>
                    </ul>
                  </div>
                  <div class="ptile-acts">
                    <button type="button" :disabled="r === 0" :aria-label="m.moveEarlier(t.title)" :title="m.moveEarlier(t.title)" data-test="earlier" @click="moveBy(t.tile, -1)">
                      <Icon name="up" size="sm" />
                    </button>
                    <button type="button" :disabled="r === rows.length - 1" :aria-label="m.moveLater(t.title)" :title="m.moveLater(t.title)" data-test="later" @click="moveBy(t.tile, 1)">
                      <Icon name="down" size="sm" />
                    </button>
                    <button type="button" class="rm" :aria-label="m.remove(t.title)" :title="m.remove(t.title)" data-test="remove" @click="remove(t.tile)">
                      <Icon name="x" size="sm" />
                    </button>
                  </div>
                </li>
                <li v-if="row.placeholder" :class="['tile-ph', row.placeholder.colour ? groupClass(row.placeholder.colour) : 'g-none']" aria-hidden="true" data-test="placeholder">
                  <span class="k">{{ row.placeholder.title }}</span>
                  <span v-if="row.placeholder.credits !== null" class="cr">+{{ m.credits(row.placeholder.credits) }}</span>
                </li>
                <li v-else-if="row.tiles.length === 0 && !row.now" class="drop-hint">{{ m.dropHere }}</li>
              </ul>
            </div>
          </TransitionGroup>
          <button v-if="board.length" class="add-row" type="button" :disabled="board.length >= MAX_PLAN_TERMS" data-test="add-row" @click="addRow">
            <Icon name="plus" size="sm" />{{ m.addTerm(nameOf(nextTerm(board[board.length - 1]!.term))) }}
          </button>
        </div>

        <IssuesPanel
          :attached="issues"
          :status="issuesStatus"
          :ctx="ctx"
          :collapsed="collapsed"
          :preview="panelPreview"
          @retry="retryCheck"
          @focus-tile="jumpTo"
          @toggle="toggleRail"
        >
          <template #issue-action="{ issue }">
            <div v-if="canCheckMove(issue)" class="issue-move-actions">
              <button class="btn sm" type="button" data-test="check-issue-move" :aria-label="issueMoveLabel(m.checkIssueMove, issue)" :aria-disabled="resultFor(issue)?.status === 'checking'" @click="suggestMove(issue)">{{ m.checkIssueMove }}</button>
              <button v-if="issueMove?.issue === issue && issueMove.result.status === 'ready'" class="btn sm" type="button" data-test="apply-issue-move" :aria-label="issueMoveLabel(m.moveToTerm(nameOf(issueMove.result.term)), issue)" @click="applyIssueMove(issue)">{{ m.moveToTerm(nameOf(issueMove.result.term)) }}</button>
              <span class="small" :class="{ 'sr-only': !resultFor(issue) || resultFor(issue)?.status === 'ready' }" role="status" data-test="issue-move-status">{{ issueMoveMessage(issue) }}</span>
            </div>
          </template>
        </IssuesPanel>
      </div>
    </template>

    <Transition name="bin">
      <div v-if="draggingPlaced" class="drop-bin" :class="{ over: over === 'bin' }" data-drop="bin" data-test="drop-bin">
        <span class="ic" aria-hidden="true"><Icon name="trash" /></span>
        <span><b>{{ m.binLabel }}</b><small>{{ m.binHint }}</small></span>
      </div>
    </Transition>

    <SharePlanDialog v-if="plan" :open="sharing" :plan-id="plan.id" :plan-name="plan.name" @close="sharing = false" />

    <p class="sr-only" aria-live="polite" data-test="announcer">{{ announcement }}</p>
  </div>
</template>

<style scoped>
.planner-page { max-width: 1480px; }
.back-link { display: inline-flex; align-items: center; gap: 6px; margin-bottom: 6px; font-weight: 600; font-size: var(--fs-md); color: var(--ink-2); text-decoration: none; }
.back-link:hover { color: var(--ink); }
.btn.lock-on { background: color-mix(in oklab, var(--info) 12%, var(--surface)); border-color: color-mix(in oklab, var(--info) 45%, var(--edge)); color: color-mix(in oklab, var(--info) 80%, var(--ink)); }
.lock-note { display: flex; align-items: center; gap: 8px; }
.save-error { overflow-wrap: anywhere; }
.planner-main.is-locked .pcourse, .planner-main.is-locked .ptile { cursor: default; }
.planner-main.is-locked .pcourse:hover, .planner-main.is-locked .ptile:hover { transform: none; box-shadow: none; }
.planner-main.is-locked .ptile-acts, .planner-main.is-locked .add-btn, .planner-main.is-locked .add-row { display: none; }
.planner-page .page-head > div:first-child { min-width: 0; flex: 1 1 320px; }
.planner-page .page-head h1 { overflow-wrap: anywhere; }
.planner-page .page-head { display: flex; justify-content: space-between; gap: 16px; flex-wrap: wrap; align-items: flex-start; }
.planner-page .head-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.planner-layout { --rail: 340px; display: grid; grid-template-columns: minmax(0, 1fr) var(--rail); gap: 18px; align-items: start; transition: grid-template-columns var(--dur-medium) var(--ease-move); }
.planner-layout.rail-mini { --rail: 60px; }
.planner-main { display: grid; gap: 14px; min-width: 0; }
.planner-layout .issues-panel { position: sticky; top: 20px; max-height: calc(100vh - 40px); }
.issue-move-actions { display: flex; flex: 1 0 100%; flex-wrap: wrap; align-items: center; gap: 6px; }

.tray { position: relative; padding: 14px 16px 16px; display: grid; gap: 12px; transition: background var(--dur-small) var(--ease-out), box-shadow var(--dur-small) var(--ease-out), border-color var(--dur-small) var(--ease-out); }
.tray-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.tray-head h2 { font-size: var(--fs-lg); }
.pool-chips { display: flex; gap: 6px; flex-wrap: wrap; margin-left: auto; }
.pool-chips .chip { cursor: pointer; font: inherit; font-size: var(--fs-sm); font-weight: 600; padding-left: 4px; transition: background var(--dur-small) var(--ease-out), color var(--dur-small) var(--ease-out), box-shadow var(--dur-small) var(--ease-out); }
.pool-chips .chip:not(.soft) { padding-left: 10px; }
.pool-chips .chip[aria-pressed='true'] { background: var(--acc-bg); color: var(--acc-ink); }
.pool-chips .chip.soft[aria-pressed='true'] { background: var(--c); color: var(--on); }
.pool-chips .chip.soft[aria-pressed='true'] .glyph { background: color-mix(in oklab, var(--on) 22%, transparent); color: var(--on); }
.tray-tools { display: flex; gap: 10px; flex-wrap: wrap; align-items: flex-end; }
.tray-tools .search { position: relative; flex: 1 1 240px; display: block; }
.tray-tools .search .icon { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--ink-3); }
.tray-tools .search .input { padding-left: 36px; }
.tray-tools .add-to { flex: 0 1 220px; }
.tray-list { list-style: none; margin: 0; padding: 4px 4px 4px 2px; display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; max-height: 330px; overflow-y: auto; }
.tray .tray-reason { position: absolute; z-index: 2; top: 10px; right: 12px; max-width: calc(100% - 24px); box-shadow: var(--shadow-sm); }
.tray.over .tray-reason { display: flex; }
.slot-offers { display: grid; gap: 6px; }
.slot-offers h3 { font-weight: 600; }

.pcourse, .ptile {
  position: relative; display: grid; gap: 4px; align-content: start; min-width: 0; padding: 9px 11px 9px 15px; border-radius: var(--r-sm);
  background: var(--surface); color: var(--ink); border: 1px solid var(--edge-strong); text-align: left;
  user-select: none; -webkit-user-select: none; cursor: grab;
  transition: opacity var(--dur-small) var(--ease-out), box-shadow var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-move), border-color var(--dur-small) var(--ease-out);
}
.pcourse::before, .ptile::before { content: ''; position: absolute; left: 4px; top: 8px; bottom: 8px; width: 3px; border-radius: var(--r-xs); background: var(--c, var(--edge-strong)); }
.pcourse:hover, .ptile:hover { box-shadow: var(--shadow-lg); transform: translateY(-1px); border-color: color-mix(in oklab, var(--c, var(--ink-3)) 45%, var(--edge-strong)); }
.pcourse:active, .ptile:active { cursor: grabbing; }
.pcourse .top, .ptile .top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.pcourse .k, .ptile .k, .tile-ph .k { font: 700 var(--fs-xs) var(--mono); letter-spacing: 0.02em; opacity: 0.9; }
.pcourse .cr, .ptile .cr { font: 600 var(--fs-xs) var(--display); padding: 1px 7px; border-radius: var(--r-pill); background: var(--c, var(--surface-3)); color: var(--on, var(--ink)); white-space: nowrap; }
.ptile { min-height: var(--tile-h, 102px); align-content: stretch; }
.tile-ph { height: var(--tile-h, 102px); }
.ptile-body { grid-template-rows: auto 1fr auto; }
.pcourse .nm, .ptile .nm {
  font-weight: 600; font-size: var(--fs-md); line-height: 1.3; overflow-wrap: anywhere; align-self: start;
}
.ptile .nm { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
.pcourse .sub, .ptile .sub { font-size: var(--fs-xs); color: var(--ink-3); display: flex; gap: 6px; align-items: center; min-width: 0; }
.pcourse .sub { overflow: hidden; white-space: nowrap; }
.pcourse .sub > * { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.ptile .sub { flex-wrap: wrap; overflow-wrap: anywhere; }
.ptile .sub > * { min-width: 0; }
.ptile .sub .rt { flex: none; max-width: 100%; }
.pcourse .sub .icon, .ptile .sub .icon, .ptile .rt .icon { width: 13px; height: 13px; }
.pcourse .mark { display: inline-flex; align-items: center; gap: 4px; }
.pcourse { min-height: var(--tile-h, 102px); grid-template-rows: auto 1fr auto; padding-right: 34px; }
.pcourse .add-btn {
  position: absolute; right: 6px; bottom: 6px; width: 26px; height: 26px; display: grid; place-items: center; padding: 0;
  border: 0; border-radius: var(--r-sm); background: var(--c-soft); color: var(--c-ink); cursor: pointer; opacity: 0.85; transition: background var(--dur-small) var(--ease-out), color var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-move);
}
.pcourse .add-btn:hover { background: var(--c); color: var(--on); transform: scale(1.08); opacity: 1; }
.pcourse.slot, .ptile.slot { background: var(--surface-2); color: var(--ink-2); border-style: dashed; box-shadow: none; }
.pcourse.slot::before, .ptile.slot::before { display: none; }
.pcourse.slot .cr, .ptile.slot .cr { background: var(--surface-3); color: var(--ink); }
.ptile.locked { cursor: default; border-color: transparent; box-shadow: inset 0 0 0 2px var(--c); }
.ptile.locked::before { display: none; }
.ptile.locked:hover { transform: none; box-shadow: inset 0 0 0 2px var(--c); }
.ptile.locked .k { color: var(--c-ink); opacity: 1; }
.ptile.locked .sub { color: var(--c-ink); font-weight: 600; }
.ptile.has-violation { outline: 2px solid var(--bad); outline-offset: 2px; }
.ptile.has-flag { outline: 2px dashed var(--warn); outline-offset: 2px; }
.ptile .rt { display: flex; align-items: center; gap: 5px; font-size: var(--fs-xs); font-weight: 600; color: color-mix(in oklab, var(--warn) 65%, var(--ink)); }
.flag-badge {
  position: absolute; top: -9px; right: -9px; z-index: 1; width: 22px; height: 22px; border-radius: var(--r-pill); display: grid; place-items: center;
  background: var(--bad); color: #fff; border: 1px solid var(--edge); font: 700 var(--fs-xs) var(--display); animation: badge-in var(--dur-small) var(--ease-out);
}
.ptile.lifted { outline: 2px solid var(--info); outline-offset: 2px; transform: translateY(-3px) scale(1.02); box-shadow: var(--shadow-lg); }
.pcourse.dragging-src, .ptile.dragging-src { opacity: 0.3; transform: none; box-shadow: none; }
.ptile-body { display: grid; gap: 4px; min-width: 0; }
.ptile-acts {
  position: absolute; right: 6px; bottom: 6px; display: flex; gap: 2px; padding: 2px; border-radius: var(--r-sm);
  background: var(--surface); border: 1px solid var(--edge); box-shadow: var(--shadow-sm); opacity: 0; transform: translateY(3px);
  transition: opacity var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-move); pointer-events: none;
}
.ptile:hover .ptile-acts, .ptile:focus-within .ptile-acts, .ptile.lifted .ptile-acts { opacity: 1; transform: none; pointer-events: auto; }
.ptile-acts button { width: 24px; height: 24px; display: grid; place-items: center; padding: 0; border: 0; border-radius: var(--r-xs); background: none; color: var(--ink-2); cursor: pointer; }
.ptile-acts button:hover:not(:disabled) { background: var(--surface-2); color: var(--ink); }
.ptile-acts button.rm:hover { background: color-mix(in oklab, var(--bad) 12%, var(--surface)); color: var(--bad); }
.ptile-acts button:disabled { opacity: 0.35; cursor: default; }
@media (hover: none) { .ptile-acts { opacity: 1; transform: none; pointer-events: auto; } }

.ghost-tile {
  transition: none !important;
  position: fixed; left: 0; top: 0; z-index: 95; margin: 0; list-style: none; pointer-events: none; box-shadow: var(--shadow-lg);
  will-change: transform; transform-origin: 40% 50%; animation: lift var(--dur-small) var(--ease-out);
}
.ghost-tile .ptile-acts, .ghost-tile .add-btn { display: none; }
@keyframes lift { from { box-shadow: var(--shadow-sm); } }
@media (hover: hover) and (pointer: fine) { :global(body.dragging), :global(body.dragging *) { cursor: grabbing !important; } }
.tile-ph {
  align-self: stretch; min-height: 64px; border-radius: var(--r-sm); border: 2px dashed var(--c, var(--ink-3)); background: var(--c-air, var(--surface-2));
  display: flex; flex-direction: column; justify-content: center; gap: 2px; padding: 8px 12px; color: var(--c-ink, var(--ink-2));
  animation: ph-in var(--dur-small) var(--ease-out);
}
.tile-ph .cr { font: 700 var(--fs-lg) var(--display); letter-spacing: -0.01em; }
@keyframes ph-in { from { opacity: 0; transform: scale(0.85); } }

.rows { display: grid; gap: 10px; }
.trow {
  position: relative; display: grid; grid-template-columns: 228px minmax(0, 1fr); gap: 20px; align-items: start;
  padding: 14px 16px; background: var(--surface); border: 1px solid var(--edge); border-radius: var(--r);
  transition: opacity var(--dur-small) var(--ease-out), filter var(--dur-small) var(--ease-out), border-color var(--dur-small) var(--ease-out), background var(--dur-small) var(--ease-out), box-shadow var(--dur-small) var(--ease-out);
}
.trow-l { display: grid; gap: 8px; align-content: start; min-width: 0; }
.trow.past { background: var(--surface-2); }
.trow.past .codes { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 5px; align-content: flex-start; }
.trow.past .code { border: 0; cursor: pointer; padding: 2px 7px; transition: transform var(--dur-small) var(--ease-move), box-shadow var(--dur-small) var(--ease-out); }
.trow.past .code:hover { transform: translateY(-1px); box-shadow: 0 2px 0 color-mix(in oklab, var(--c) 45%, transparent); }
.trow.now { background: color-mix(in oklab, var(--info) 6%, var(--surface)); }
.trow.has-violation { border-color: color-mix(in oklab, var(--bad) 45%, var(--edge)); }
.trow.has-flag { border-color: color-mix(in oklab, var(--warn) 45%, var(--edge)); }
.tname { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
.tname h3 { font: 700 var(--fs-body) var(--display); letter-spacing: -0.01em; }
.tname .when { flex-basis: 100%; font-size: var(--fs-xs); color: var(--ink-3); font-variant-numeric: tabular-nums; }
.tload { font-size: var(--fs-sm); color: var(--ink-3); font-variant-numeric: tabular-nums; }
.tload b { display: inline-block; font: 700 var(--fs-xl) var(--display); color: var(--ink); letter-spacing: -0.02em; transition: color var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-move); }
.tload.up b { color: var(--info); transform: translateY(-1px); }
.tload.down b { color: var(--ink-3); }
.tload .delta { margin-left: 6px; font-weight: 700; font-size: var(--fs-sm); animation: rise var(--dur-small) var(--ease-out); }
.tload .delta.up { color: var(--info); }
.tload .delta.down { color: var(--ink-3); }
.tiles { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; align-content: start; min-width: 0; }
.drop-hint { border: 1px dashed var(--edge-strong); border-radius: var(--r-sm); padding: 18px 12px; text-align: center; color: var(--ink-3); font-size: var(--fs-sm); grid-column: 1 / -1; }
.add-row {
  display: flex; justify-content: center; align-items: center; gap: 8px; width: 100%; border: 1px dashed var(--edge-strong); border-radius: var(--r); background: transparent; cursor: pointer;
  font: inherit; font-weight: 600; color: var(--ink-2); padding: 16px; transition: background var(--dur-small) var(--ease-out), color var(--dur-small) var(--ease-out), border-color var(--dur-small) var(--ease-out);
}
.add-row:hover:not(:disabled) { background: var(--surface); color: var(--ink); border-color: var(--edge-strong); }
.add-row:disabled { opacity: 0.5; cursor: not-allowed; }
.row-enter-active { transition: opacity var(--dur-medium) var(--ease-out), transform var(--dur-medium) var(--ease-move); }
.row-enter-from { opacity: 0; transform: translateY(-10px) scale(0.99); }

.cap .pre {
  position: absolute; top: 0; bottom: 0; left: 0; width: 0; border-radius: 0 var(--r-pill) var(--r-pill) 0; background: var(--ok); opacity: 0.5;
  transition: width var(--dur-medium) var(--ease-move), left var(--dur-medium) var(--ease-move), background-color var(--dur-small) var(--ease-out);
}
.cap.ok .pre:not(.minus) { background: var(--ok); }
.cap.under .pre:not(.minus) { background: var(--warn); }
.cap.over .pre:not(.minus) { background: var(--bad); }
.cap.preview .pre { animation: pre-pulse 0.9s var(--ease-move) infinite alternate; }
.cap .pre.minus { background: var(--ink-3); opacity: 0.22; animation: none; }
@keyframes pre-pulse { from { opacity: 0.35; } to { opacity: 0.75; } }

.drop-reason {
  display: none; align-items: flex-start; gap: 6px; margin: 0; padding: 6px 10px; border-radius: var(--r-sm);
  font-size: var(--fs-xs); font-weight: 600; line-height: 1.4; background: var(--surface-2); color: var(--ink-2);
}
.drop-reason .icon { flex: none; width: 14px; height: 14px; margin-top: 1px; }
.trow.over .drop-reason { display: flex; animation: rise var(--dur-small) var(--ease-out); }
.trow.checking .drop-reason .icon { animation: spin 0.9s linear infinite; }
.trow.ok-drop, .tray.ok-drop { border-color: color-mix(in oklab, var(--ok) 40%, var(--edge)); background: color-mix(in oklab, var(--ok) 3%, var(--surface)); box-shadow: 0 0 0 2px color-mix(in oklab, var(--ok) 22%, transparent); }
.trow.warn-drop { border-color: color-mix(in oklab, var(--warn) 45%, var(--edge)); box-shadow: 0 0 0 2px color-mix(in oklab, var(--warn) 20%, transparent); }
.trow.bad-drop { border-color: color-mix(in oklab, var(--bad) 35%, var(--edge)); box-shadow: 0 0 0 2px color-mix(in oklab, var(--bad) 18%, transparent); }
.trow.over.ok-drop, .tray.over.ok-drop { background: color-mix(in oklab, var(--ok) 6%, var(--surface)); box-shadow: 0 0 0 3px color-mix(in oklab, var(--ok) 30%, transparent), var(--shadow-lg); }
.trow.over.warn-drop { background: color-mix(in oklab, var(--warn) 6%, var(--surface)); box-shadow: 0 0 0 3px color-mix(in oklab, var(--warn) 28%, transparent), var(--shadow-lg); }
.trow.over.bad-drop { background: color-mix(in oklab, var(--bad) 5%, var(--surface)); box-shadow: 0 0 0 3px color-mix(in oklab, var(--bad) 28%, transparent), var(--shadow-lg); }
.trow.ok-drop .drop-reason, .tray.ok-drop .drop-reason { background: color-mix(in oklab, var(--ok) 14%, var(--surface)); color: color-mix(in oklab, var(--ok) 80%, var(--ink)); }
.trow.warn-drop .drop-reason { background: color-mix(in oklab, var(--warn) 14%, var(--surface)); color: color-mix(in oklab, var(--warn) 78%, var(--ink)); }
.trow.unknown-drop { border-color: color-mix(in oklab, var(--info) 35%, var(--edge)); box-shadow: 0 0 0 2px color-mix(in oklab, var(--info) 16%, transparent); }
.trow.over.unknown-drop { background: color-mix(in oklab, var(--info) 5%, var(--surface)); box-shadow: 0 0 0 3px color-mix(in oklab, var(--info) 26%, transparent), var(--shadow-lg); }
.trow.unknown-drop .drop-reason { background: color-mix(in oklab, var(--info) 12%, var(--surface)); color: color-mix(in oklab, var(--info) 80%, var(--ink)); }
.trow.bad-drop .drop-reason { background: color-mix(in oklab, var(--bad) 12%, var(--surface)); color: color-mix(in oklab, var(--bad) 85%, var(--ink)); }
.trow.home { opacity: 0.85; }
.trow.failed-drop .drop-reason { background: var(--surface-2); color: var(--ink-3); }
.trow.stale :deep(.cap .track) { opacity: 0.55; }
@keyframes rise { from { opacity: 0; transform: translateY(-4px); } }
@keyframes spin { to { transform: rotate(360deg); } }

.row-issues { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 5px; }
.ri { display: inline-flex; align-items: center; gap: 5px; padding: 2px 8px 2px 6px; border-radius: var(--r-pill); font-size: var(--fs-xs); font-weight: 600; cursor: help; }
.ri .icon { width: 13px; height: 13px; }
.ri.violation { background: color-mix(in oklab, var(--bad) 12%, var(--surface)); color: color-mix(in oklab, var(--bad) 82%, var(--ink)); }
.ri.flag { background: color-mix(in oklab, var(--warn) 14%, var(--surface)); color: color-mix(in oklab, var(--warn) 76%, var(--ink)); }
.ri.unknown { background: transparent; border: 1px dashed var(--edge-strong); color: var(--ink-3); }

.drop-bin {
  position: fixed; left: 50%; bottom: 24px; z-index: 96; transform: translateX(-50%); display: flex; align-items: center; gap: 12px;
  padding: 12px 22px 12px 12px; border-radius: var(--r-lg); background: var(--surface); border: 2px dashed var(--edge-strong); box-shadow: var(--shadow-lg);
  color: var(--ink-2); transition: transform var(--dur-small) var(--ease-out), background var(--dur-small) var(--ease-out), border-color var(--dur-small) var(--ease-out), color var(--dur-small) var(--ease-out);
}
.drop-bin .ic { width: 44px; height: 44px; border-radius: var(--r-sm); display: grid; place-items: center; background: var(--surface-2); color: var(--ink-2); transition: background var(--dur-small) var(--ease-out), color var(--dur-small) var(--ease-out); }
.drop-bin b { display: block; font-size: var(--fs-body); color: var(--ink); }
.drop-bin small { display: block; font-size: var(--fs-xs); color: var(--ink-3); }
.drop-bin.over { transform: translateX(-50%) scale(1.08); border-color: var(--bad); border-style: solid; background: color-mix(in oklab, var(--bad) 8%, var(--surface)); }
.drop-bin.over .ic { background: var(--bad); color: #fff; animation: wiggle var(--dur-large) var(--ease-out); }
.drop-bin.over b { color: color-mix(in oklab, var(--bad) 85%, var(--ink)); }
.bin-enter-active, .bin-leave-active { transition: opacity var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-out); }
.bin-enter-from, .bin-leave-to { opacity: 0; transform: translate(-50%, 40px) scale(0.9); }
@keyframes wiggle { 20% { transform: rotate(-12deg); } 40% { transform: rotate(10deg); } 60% { transform: rotate(-6deg); } 80% { transform: rotate(3deg); } }
@keyframes badge-in { from { transform: scale(0); } }

.num { font-weight: 700; font-variant-numeric: tabular-nums; }
@media (max-width: 1180px) {
  .planner-layout, .planner-layout.rail-mini { grid-template-columns: minmax(0, 1fr); }
  .planner-layout .issues-panel { position: static; max-height: none; order: -1; }
}
@media (max-width: 760px) {
  .trow { grid-template-columns: minmax(0, 1fr); gap: 12px; padding: 14px; }
}
@media (max-width: 620px) {
  .tiles, .tray-list { grid-template-columns: 1fr; }
  .tray-tools .add-to { flex: 1 1 100%; }
  .drop-bin { bottom: 16px; }
}
</style>
