<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { focusDialogOpener, focusOnceRendered, runThenFocus } from '../focus.js';
import { onBeforeRouteLeave, RouterLink } from 'vue-router';
import { statusOf } from '../api.js';
import { reportFailure, useAsyncLoad } from '../async-load.js';
import { useAuth } from '../auth/store.js';
import EmptyState from '../components/EmptyState.vue';
import LoadSwap from '../components/LoadSwap.vue';
import ModalDialog from '../components/ModalDialog.vue';
import SelectMenu from '../components/SelectMenu.vue';
import Skeleton from '../components/Skeleton.vue';
import { fetchCurriculum, fetchCurriculumStanding, type CurriculumCourse } from '../curriculum/api.js';
import { useMessages } from '../locale.js';
import { shake } from '../motion.js';
import { useOnboarding } from '../onboarding/store.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import { useToast } from '../shell/toast.js';
import { parseTermKey, termKey } from '../terms.js';
import { fetchTranscript, TERM_NUMBERS, TRANSCRIPT_RESULTS } from './api.js';
import { TRANSCRIPT_MESSAGES } from './messages.js';
import { useTranscriptDraft } from './draft.js';
import type { PastedRow } from './paste.js';
import PasteTranscriptDialog from './PasteTranscriptDialog.vue';
import { MAX_ROWS, normalizeCode, problems, yearChoices, type DraftRow, type Problem } from './rows.js';

const DOUBLE_CLICK_MS = 500;
const REFUSAL_REST_MS = 1_000;

const auth = useAuth();
const onboarding = useOnboarding();
const toast = useToast();
const m = useMessages(TRANSCRIPT_MESSAGES);

const curriculumCourses = shallowRef<ReadonlyMap<string, CurriculumCourse> | null>(null);
const failedCodes = shallowRef<ReadonlySet<string>>(new Set());
const { rows, dirty, diff, adoptSaved, send, addBlankRow, remove, putBack, cancel, appendPasted, replaceWithPasted, syncAutoFill } = useTranscriptDraft(curriculumCourses);

async function loadCurriculumInBackground(): Promise<void> {
  try {
    const answers = onboarding.answers ?? (auth.signedIn ? await onboarding.load() : null);
    if (!answers?.finished || !answers.program || answers.cohort === null) {
      curriculumCourses.value = null;
      return;
    }
    const curriculum = await fetchCurriculum(answers.program, answers.cohort);
    const byCode = new Map<string, CurriculumCourse>();
    for (const group of curriculum.requirementGroups) {
      for (const course of group.courses) byCode.set(normalizeCode(course.code), course);
    }
    curriculumCourses.value = byCode;
    await loadFailedCourses();
  } catch {
    curriculumCourses.value = null;
  }
}

async function loadFailedCourses(): Promise<void> {
  failedCodes.value = new Set();
  const { program, cohort } = onboarding.answers ?? {};
  if (!program || !cohort) return;
  try {
    const { courses } = await fetchCurriculumStanding(program, cohort);
    failedCodes.value = new Set(courses.filter((course) => course.transcriptStatus === 'failed').map((course) => normalizeCode(course.code)));
  } catch (e) {
    reportFailure('Loading the failed courses for the transcript', e);
  }
}

void loadCurriculumInBackground();

const { status, reload } = useAsyncLoad('the transcript', async () => adoptSaved(await fetchTranscript()));
const heading = ref<HTMLHeadingElement | null>(null);
const addRowButton = ref<HTMLButtonElement | null>(null);
const reviewTitle = ref<HTMLHeadingElement | null>(null);
const strip = ref<HTMLElement | null>(null);
const saveButton = ref<HTMLButtonElement | null>(null);

const retry = runThenFocus(reload, heading);

const full = computed(() => rows.value.length >= MAX_ROWS);
const checked = computed(() => rows.value.map((row) => ({ row, problems: problems(row) })));
const toFix = computed(() => checked.value.filter((entry) => entry.problems.length > 0).length);
const years = computed(() => yearChoices(rows.value));
const termOptions = computed(() => years.value.flatMap((year) => TERM_NUMBERS.map((n) => ({ value: termKey({ year, number: n }), label: m.value.term(year, n) }))));
const resultOptions = computed(() => TRANSCRIPT_RESULTS.map((result) => ({ value: result, label: m.value.results[result] })));
const editing = ref(new Set<number>());
const isEditing = (row: DraftRow, rowProblems: readonly Problem[]): boolean => editing.value.has(row.key) || rowProblems.length > 0;
const shownResult = (row: DraftRow): string => (row.result && row.result !== 'graded' ? m.value.results[row.result] : '');
const isFailed = (row: DraftRow): boolean => row.result === 'fail' || (!dirty.value && row.result === 'graded' && failedCodes.value.has(normalizeCode(row.courseCode)));
async function edit(row: DraftRow): Promise<void> {
  editing.value.add(row.key);
  await nextTick();
  document.getElementById(`code-${row.key}`)?.focus();
}
const setTerm = (row: DraftRow, value: string) => Object.assign(row, parseTermKey(value));
const describedBy = (row: DraftRow, rowProblems: Problem[], field: Problem) => (rowProblems.includes(field) ? `problems-${row.key}` : undefined);
const label = (index: number) => m.value.rowLabel(index + 1, normalizeCode(rows.value[index]!.courseCode));

function ignoreHeldEnter(event: KeyboardEvent): void {
  if (event.repeat && event.target instanceof HTMLButtonElement) event.preventDefault();
}

function notInCurriculum(row: DraftRow, rowProblems: readonly Problem[]): boolean {
  if (!curriculumCourses.value || rowProblems.includes('courseCode')) return false;
  return !curriculumCourses.value.has(normalizeCode(row.courseCode));
}

function onCodeBlur(row: DraftRow): void {
  row.courseCode = normalizeCode(row.courseCode);
  syncAutoFill(row);
}

const pasteOpen = ref(false);
const saving = ref(false);
const justRefused = ref(false);
const saveError = ref<'saveRefused' | 'saveTooLarge' | 'saveFailed' | 'changedElsewhere' | null>(null);
watch(
  rows,
  () => {
    if (saveError.value !== 'changedElsewhere' || !dirty.value) saveError.value = null;
  },
  { deep: true },
);

function openPaste(event: MouseEvent): void {
  focusDialogOpener(event);
  pasteOpen.value = true;
}

async function addRow(): Promise<void> {
  const key = addBlankRow();
  await nextTick();
  document.getElementById(`code-${key}`)?.focus();
}

function appendPastedRows(pasted: readonly PastedRow[]): void {
  if (!appendPasted(pasted)) return;
  pasteOpen.value = false;
}

function replaceWithPastedRows(pasted: readonly PastedRow[]): void {
  if (!replaceWithPasted(pasted)) return;
  pasteOpen.value = false;
}

function cancelEdits(): void {
  cancel();
  saveError.value = null;
  void focusOnceRendered(full.value ? reviewTitle : addRowButton);
}

let removedAt = -Infinity;

async function removeRow(index: number, { detail: clicks, timeStamp }: MouseEvent): Promise<void> {
  const byPointer = clicks > 0;
  if (byPointer && timeStamp - removedAt < DOUBLE_CLICK_MS) return;
  removedAt = timeStamp;
  const name = normalizeCode(rows.value[index]!.courseCode);
  const [row] = remove(index);
  if (row) toast.show(m.value.removed(name), { label: m.value.undo, run: () => putBack(index, row) });
  const neighbour = rows.value[index] ?? rows.value.at(-1);
  if (!neighbour) return focusOnceRendered(addRowButton);
  await nextTick();
  document.getElementById(`${isEditing(neighbour, problems(neighbour)) ? 'remove' : 'line'}-${neighbour.key}`)?.focus();
}

function showRefusal(): void {
  saveError.value = 'changedElsewhere';
  justRefused.value = true;
  setTimeout(() => (justRefused.value = false), REFUSAL_REST_MS);
}

async function save(): Promise<void> {
  if (toFix.value > 0 || !dirty.value || saving.value || justRefused.value) return;
  saving.value = true;
  saveError.value = null;
  try {
    const saved = await send();
    if (!saved) showRefusal();
    else {
      const focusReview = document.activeElement === saveButton.value;
      adoptSaved(saved, true);
      void loadFailedCourses();
      editing.value.clear();
      toast.show(m.value.saved(saved.rows.length));
      if (focusReview) await focusOnceRendered(reviewTitle);
    }
  } catch (e) {
    const code = statusOf(e);
    if (code === 401 || !auth.signedIn) return;
    if (code === 400) saveError.value = 'saveRefused';
    else if (code === 413) saveError.value = 'saveTooLarge';
    else {
      console.error('Saving the transcript failed:', e);
      saveError.value = 'saveFailed';
    }
  } finally {
    saving.value = false;
    if (saveError.value) shake(strip.value);
  }
}

const answerLeaving = shallowRef<((leave: boolean) => void) | null>(null);
function settleLeaving(leave: boolean): void {
  answerLeaving.value?.(leave);
  answerLeaving.value = null;
}

onBeforeRouteLeave(() => {
  if (!dirty.value || !auth.signedIn) return true;
  settleLeaving(false);
  return new Promise<boolean>((resolve) => (answerLeaving.value = resolve));
});

function warnBeforeUnload(event: BeforeUnloadEvent): void {
  if (dirty.value && auth.signedIn) event.preventDefault();
}

onMounted(() => window.addEventListener('beforeunload', warnBeforeUnload));
onBeforeUnmount(() => window.removeEventListener('beforeunload', warnBeforeUnload));

usePageTitle(() => m.value.title);
</script>

<template>
  <div class="page transcript-page" @keydown.enter="ignoreHeldEnter">
    <header class="page-head">
      <h1 ref="heading" tabindex="-1">{{ m.title }}</h1>
      <RouterLink class="btn" :to="{ name: 'guides' }"><Icon name="book" size="sm" />{{ m.guides }}</RouterLink>
    </header>

    <LoadSwap :status="status" :failed-text="m.loadFailed" @retry="retry">
      <template #skeleton><div class="card flush"><Skeleton shape="row" :count="8" :columns="5" /></div></template>
      <div class="stack">
        <section class="card flush review-card" aria-labelledby="review-title">
          <div ref="strip" :class="['card-head', 'status-strip', { dirty }]">
            <div class="state">
              <h2 id="review-title" ref="reviewTitle" tabindex="-1">{{ m.review }}</h2>
              <div v-if="rows.length || dirty" class="t2" role="status" data-test="summary">
                <b>{{ m.rowsCount(rows.length) }}<span :class="{ 'sr-only': !dirty }"> · {{ toFix ? m.toFix(toFix) : dirty ? m.ready : m.unchanged }}</span></b>
                <span v-if="diff" class="what small"><span data-test="diff-summary">{{ m.diffSummary(diff.added, diff.changed, diff.removed) }}</span><span data-test="replaces">{{ m.replaceText }}</span></span>
              </div>
            </div>
            <div class="tools">
              <button v-if="rows.length" class="btn sm" type="button" data-test="open-paste" :disabled="saving" @click="openPaste"><Icon name="copy" size="sm" />{{ m.openPaste }}</button>
              <button id="add-row" ref="addRowButton" class="btn sm" type="button" :disabled="full || saving" @click="addRow"><Icon name="plus" size="sm" />{{ m.addRow }}</button>
            </div>
            <div v-if="dirty" class="head-actions">
              <button class="btn" type="button" data-test="cancel-edits" :disabled="saving" @click="cancelEdits">{{ m.cancelChanges }}</button>
              <button ref="saveButton" class="btn primary" type="button" :disabled="toFix > 0" :aria-disabled="saving || justRefused || undefined" @click="save">
                {{ saving ? m.saving : m.save }}
              </button>
            </div>
            <p v-if="saveError" class="callout bad" role="alert" data-test="save-error"><Icon name="alert" /><span>{{ m[saveError] }}</span></p>
          </div>
          <p v-if="full" class="full small t2">{{ m.full }}</p>
          <EmptyState v-if="rows.length === 0" icon="file" :title="m.empty">
            <button class="btn primary" type="button" data-test="open-paste" @click="openPaste"><Icon name="copy" size="sm" />{{ m.openPaste }}</button>
          </EmptyState>
        <fieldset v-else class="table-wrap rows-fieldset" :disabled="saving">
          <table class="table review" data-test="rows">
            <thead>
              <tr>
                <th scope="col">{{ m.columns.term }}</th>
                <th scope="col">{{ m.columns.courseCode }}</th>
                <th scope="col">{{ m.columns.courseName }}</th>
                <th scope="col">{{ m.columns.credits }}</th>
                <th scope="col">{{ m.columns.result }}</th>
                <th scope="col">{{ m.columns.grade }}</th>
                <th scope="col"><span class="sr-only">{{ m.columns.remove }}</span></th>
              </tr>
            </thead>
            <tbody>
              <template v-for="({ row, problems: rowProblems }, i) in checked" :key="row.key">
                <tr :class="{ err: rowProblems.length, editing: isEditing(row, rowProblems) }" :data-test="`row-${i}`" @focusin="rowProblems.length && editing.add(row.key)">
                  <td class="line">
                    <button :id="`line-${row.key}`" type="button" :data-test="`edit-${i}`" @click="edit(row)">
                      <span class="sr-only">{{ m.edit }}{{ ' ' }}</span>
                      <span class="line-name">{{ row.courseName }}<span v-if="notInCurriculum(row, rowProblems)" class="chip">{{ m.notInCurriculum }}</span></span>
                      <span class="line-facts t2">
                        <span class="line-code">{{ row.courseCode }}</span><span class="dot"> · </span>
                        <span>{{ m.term(row.year, row.number) }}</span><span class="dot"> · </span>
                        <span class="line-credits">{{ m.credits(row.credits) }}</span>
                      </span>
                      <span class="line-result">
                        <span v-if="isFailed(row)" class="chip bad"><Icon name="alert" size="sm" />{{ m.results.fail }}</span>
                        <span v-else>{{ shownResult(row) }}</span>
                        <b v-if="row.result === 'graded'">{{ ' ' }}{{ row.grade }}</b>
                      </span>
                    </button>
                  </td>
                  <td class="term" :data-label="m.columns.term">
                    <SelectMenu
                      size="sm"
                      :model-value="termKey(row)"
                      :options="termOptions"
                      :aria-label="m.fieldLabel(m.columns.term, label(i))"
                      :aria-invalid="rowProblems.includes('term') || undefined"
                      :aria-describedby="describedBy(row, rowProblems, 'term')"
                      @update:model-value="setTerm(row, $event)"
                    />
                  </td>
                  <td class="code-cell" :data-label="m.columns.courseCode">
                    <input
                      :id="`code-${row.key}`"
                      v-model="row.courseCode"
                      class="input sm mono code-input"
                      autocomplete="off"
                      spellcheck="false"
                      :aria-label="m.fieldLabel(m.columns.courseCode, label(i))"
                      :aria-invalid="rowProblems.includes('courseCode') || undefined"
                      :aria-describedby="describedBy(row, rowProblems, 'courseCode')"
                      @input="syncAutoFill(row)"
                      @blur="onCodeBlur(row)"
                    />
                  </td>
                  <td class="name-cell" :data-label="m.columns.courseName">
                    <input
                      v-model="row.courseName"
                      class="input sm"
                      :aria-label="m.fieldLabel(m.columns.courseName, label(i))"
                      :aria-invalid="rowProblems.includes('courseName') || undefined"
                      :aria-describedby="describedBy(row, rowProblems, 'courseName')"
                    />
                    <span v-if="notInCurriculum(row, rowProblems)" class="chip outside-chip" data-test="not-in-curriculum">
                      {{ m.notInCurriculum }}
                    </span>
                  </td>
                  <td :data-label="m.columns.credits">
                    <input
                      v-model="row.credits"
                      class="input sm num-input"
                      inputmode="numeric"
                      :aria-label="m.fieldLabel(m.columns.credits, label(i))"
                      :aria-invalid="rowProblems.includes('credits') || undefined"
                      :aria-describedby="describedBy(row, rowProblems, 'credits')"
                    />
                  </td>
                  <td :data-label="m.columns.result">
                    <SelectMenu
                      size="sm"
                      v-model="row.result"
                      :options="resultOptions"
                      :placeholder="m.pickResult"
                      :aria-label="m.fieldLabel(m.columns.result, label(i))"
                      :aria-invalid="rowProblems.includes('result') || undefined"
                      :aria-describedby="describedBy(row, rowProblems, 'result')"
                    />
                  </td>
                  <td :data-label="m.columns.grade">
                    <input
                      v-if="row.result === 'graded'"
                      v-model="row.grade"
                      class="input sm num-input"
                      inputmode="decimal"
                      :aria-label="m.fieldLabel(m.columns.grade, label(i))"
                      :aria-invalid="rowProblems.includes('grade') || undefined"
                      :aria-describedby="describedBy(row, rowProblems, 'grade')"
                    />
                    <span v-else class="t3">{{ m.noGrade }}</span>
                  </td>
                  <td class="r">
                    <button :id="`remove-${row.key}`" class="btn sm ghost icon-only" type="button" :aria-label="m.removeRow(label(i))" :title="m.removeRow(label(i))" @click="removeRow(i, $event)">
                      <Icon name="trash" size="sm" />
                    </button>
                  </td>
                </tr>
                <tr v-if="rowProblems.length" class="problems">
                  <td :id="`problems-${row.key}`" colspan="7" :data-test="`problems-${i}`">
                    {{ m.needsFix }} {{ rowProblems.map((p) => m.problems[p]).join(', ') }}
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </fieldset>
      </section>
      <PasteTranscriptDialog
        :open="pasteOpen"
        :current-count="rows.length"
        @close="pasteOpen = false"
        @append="appendPastedRows"
        @replace="replaceWithPastedRows"
      />
      </div>
    </LoadSwap>

    <ModalDialog :open="answerLeaving !== null" role="alertdialog" labelledby="leave-title" :title="m.leaveTitle" @close="settleLeaving(false)">
      <div class="acts">
        <button class="btn" type="button" autofocus data-test="leave-stay" @click="settleLeaving(false)">{{ m.leaveStay }}</button>
        <button class="btn danger" type="button" data-test="leave-discard" @click="settleLeaving(true)">{{ m.leaveDiscard }}</button>
      </div>
    </ModalDialog>
  </div>
</template>

<style scoped>
.rows-fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
.review-card { container-type: inline-size; }
.status-strip { gap: 12px 16px; min-height: 84px; padding-bottom: 12px; border-radius: var(--r) var(--r) 0 0; background: var(--surface); }
.status-strip.dirty { position: sticky; top: calc(var(--topbar-height, 0px) + 8px); z-index: 20; box-shadow: var(--shadow-lg); }
.state { flex: 1 1 200px; display: grid; gap: 4px; min-width: 0; font-variant-numeric: tabular-nums; }
.state b { font-size: var(--fs-md); font-weight: 600; }
.what { display: flex; flex-wrap: wrap; gap: 0 16px; }
.status-strip > .callout { flex: 1 0 100%; margin: 0; }
.tools, .head-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.full { padding: 0 22px 8px; }
.review thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.review, .review tbody { display: block; }
.review tr { display: block; border-top: 1px solid var(--line); }
.review tr:not(.editing, .problems) > td:not(.line), .review tr.editing > .line { display: none; }
.review tr:not(.editing) > .line { display: block; padding: 0; border: 0; }
.line button {
  width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; align-items: center; padding: 12px 16px; border: 0; background: none; color: inherit; font: inherit; font-size: var(--fs-md); text-align: left; cursor: pointer;
  transition: background-color var(--dur-small) var(--ease-out);
}
.line button:focus-visible { outline: 2px solid var(--info); outline-offset: -2px; }
.line-name { grid-column: 1; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; min-width: 0; font-weight: 600; overflow-wrap: anywhere; }
.line-name .chip { white-space: normal; }
.line-facts { grid-column: 1; font-size: var(--fs-sm); font-variant-numeric: tabular-nums; }
.dot { white-space: pre; }
.line-result { grid-column: 2; grid-row: 1 / span 2; display: inline-flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 4px 8px; font-variant-numeric: tabular-nums; }
.line-result b { min-width: 2.6ch; text-align: right; font-weight: 600; }
.review tr.editing { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; padding: 16px; background: var(--surface-2); }
.review tr.editing td, .review tr.problems td { padding: 0; border: 0; min-width: 0; }
.review tr.editing > td:not(.line) { display: grid; gap: 4px; align-content: start; }
.review td[data-label]::before { content: attr(data-label); font-size: var(--fs-sm); font-weight: 600; color: var(--ink-2); }
.review .term, .review .name-cell { grid-column: 1 / -1; }
.review .input { width: 100%; min-width: 0; }
.review .code-input { text-transform: uppercase; }
.review .num-input { text-align: right; font-variant-numeric: tabular-nums; }
.outside-chip { justify-self: start; white-space: normal; }
.review tr.editing td.r { grid-column: 1 / -1; justify-self: end; }
.review tr.err, .review tr.problems { background: color-mix(in oklab, var(--bad) 7%, var(--surface)); }
.review tr.problems { border-top: 0; padding: 0 16px 12px; }
.review tr.problems td { display: block; font-size: var(--fs-sm); font-weight: 600; color: color-mix(in oklab, var(--bad) 85%, var(--ink)); }
@container (min-width: 821px) {
  .line button { grid-template-columns: minmax(0, 1fr) 110px 170px 48px 150px; gap: 16px; padding: 12px 22px; }
  .line-facts { display: contents; }
  .line-facts > span { font-size: var(--fs-md); }
  .line-facts > .dot { display: none; }
  .line-credits { text-align: right; }
  .line-result { grid-column: auto; grid-row: auto; }
  .review tr.editing { grid-template-columns: 180px 112px minmax(0, 1fr) 72px 150px 112px 40px; gap: 12px; padding: 16px 22px; }
  .review .term, .review .name-cell, .review tr.editing td.r { grid-column: auto; }
  .review tr.editing td.r { align-self: start; padding-top: 24px; }
  .review td:is(:nth-child(5), :nth-child(7))::before { text-align: right; }
  .review tr.problems { padding-inline: 22px; }
}
@media (hover: hover) {
  .line button:hover { background: var(--surface-2); }
}
@media (max-width: 680px) {
  .status-strip .head-actions { flex: 1 0 100%; }
  .status-strip .head-actions .btn { flex: 1; }
  .full { padding-inline: 16px; }
}
</style>
