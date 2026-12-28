<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { focusDialogOpener, focusOnceRendered, runThenFocus } from '../focus.js';
import { onBeforeRouteLeave, RouterLink } from 'vue-router';
import { statusOf } from '../api.js';
import { reportFailure, useAsyncLoad } from '../async-load.js';
import { useAuth } from '../auth/store.js';
import LoadSwap from '../components/LoadSwap.vue';
import ModalDialog from '../components/ModalDialog.vue';
import SelectMenu from '../components/SelectMenu.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { fetchCurriculum, fetchCurriculumStanding, type CurriculumCourse } from '../curriculum/api.js';
import { groupColour } from '../curriculum/present.js';
import type { GroupId } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import { shake } from '../motion.js';
import { useOnboarding } from '../onboarding/store.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import { useToast } from '../shell/toast.js';
import { parseTermKey, termKey } from '../terms.js';
import { fetchRecordedTerms, fetchTranscript, TERM_NUMBERS, TRANSCRIPT_RESULTS } from './api.js';
import { TRANSCRIPT_MESSAGES } from './messages.js';
import { useTranscriptDraft } from './draft.js';
import type { PastedRow } from './paste.js';
import PasteTranscriptDialog from './PasteTranscriptDialog.vue';
import TranscriptLine from './TranscriptLine.vue';
import { groupedBy, MAX_ROWS, normalizeCode, parseGrade, problems, yearChoices, type DraftRow, type Problem } from './rows.js';

const DOUBLE_CLICK_MS = 500;
const REFUSAL_REST_MS = 1_000;

const auth = useAuth();
const onboarding = useOnboarding();
const toast = useToast();
const locale = useLocale();
const m = useMessages(TRANSCRIPT_MESSAGES);

const curriculumCourses = shallowRef<ReadonlyMap<string, CurriculumCourse> | null>(null);
const colours = shallowRef<ReadonlyMap<string, GroupId>>(new Map());
const failedCodes = shallowRef<ReadonlySet<string>>(new Set());
const failedAttempts = shallowRef<ReadonlySet<string>>(new Set());
const averages = shallowRef<ReadonlyMap<string, number | null>>(new Map());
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
    const colourOf = new Map<string, GroupId>();
    for (const group of curriculum.requirementGroups) {
      for (const course of group.courses) {
        byCode.set(normalizeCode(course.code), course);
        colourOf.set(normalizeCode(course.code), groupColour(group));
      }
    }
    colours.value = colourOf;
    curriculumCourses.value = byCode;
    await loadRecord();
  } catch {
    curriculumCourses.value = null;
  }
}

const attemptKey = (term: string, code: string, grade: number | null): string => `${term} ${normalizeCode(code)} ${grade ?? ''}`;

async function loadRecordedTerms(): Promise<void> {
  try {
    const terms = await fetchRecordedTerms();
    averages.value = new Map(terms.map(({ term, average }) => [termKey(term), average]));
    failedAttempts.value = new Set(
      terms.flatMap(({ term, attempts }) => attempts.filter(({ passed, inProgress }) => !passed && !inProgress).map(({ code, grade }) => attemptKey(termKey(term), code, grade))),
    );
  } catch (e) {
    averages.value = new Map();
    failedAttempts.value = new Set();
    reportFailure('Loading the term averages for the transcript', e);
  }
}

const loadRecord = () => Promise.all([loadFailedCourses(), loadRecordedTerms()]);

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
const failedAsSaved = (row: DraftRow): boolean => failedAttempts.value.has(attemptKey(termKey(row), row.courseCode, parseGrade(row.grade))) || (!dirty.value && failedCodes.value.has(normalizeCode(row.courseCode)));
const isFailed = (row: DraftRow): boolean => row.result === 'fail' || (row.result === 'graded' && failedAsSaved(row));
const oneDecimal = computed(() => new Intl.NumberFormat(locale.lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const twoDecimals = computed(() => new Intl.NumberFormat(locale.lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
function shownGrade(row: DraftRow): string {
  const grade = row.result === 'graded' ? parseGrade(row.grade) : null;
  return grade === null ? '' : oneDecimal.value.format(grade);
}
function shownAverage(key: string): string | null {
  const average = dirty.value ? null : averages.value.get(key);
  return average === null || average === undefined ? null : twoDecimals.value.format(average);
}

const DIFF_TONES = ['ok', 'warn', 'plain'] as const;
const diffChips = computed(() => (diff.value ? [m.value.diffAdded(diff.value.added), m.value.diffChanged(diff.value.changed), m.value.diffRemoved(diff.value.removed)].map((text, i) => ({ text, tone: DIFF_TONES[i] })) : []));

const placedIn = ref(new Map<number, string>());
const placeOf = (row: DraftRow): string => placedIn.value.get(row.key) ?? termKey(row);
const termGroups = computed(() => {
  const byTerm = groupedBy(checked.value.map((entry, index) => ({ ...entry, index })), ({ row }) => placeOf(row));
  let shown = 0;
  return [...byTerm.keys()].sort().map((key) => {
    const { year, number } = parseTermKey(key)!;
    return { key, name: m.value.term(year, number), entries: byTerm.get(key)!.map((entry) => ({ ...entry, position: shown++ })) };
  });
});
const shownRows = computed(() => termGroups.value.flatMap(({ entries }) => entries));

const attemptsByCode = computed(() => groupedBy(shownRows.value, ({ row }) => normalizeCode(row.courseCode)));
function otherAttempt(row: DraftRow): { term: string; title: string } | null {
  const attempts = attemptsByCode.value.get(normalizeCode(row.courseCode)) ?? [];
  const at = attempts.findIndex((attempt) => attempt.row.key === row.key);
  const other = (attempts[at + 1] ?? attempts[at - 1])?.row;
  if (!other || normalizeCode(row.courseCode) === '') return null;
  const term = m.value.term(other.year, other.number);
  return { term, title: [m.value.otherAttempt(term), shownResult(other) || shownGrade(other)].filter(Boolean).join(' · ') };
}
const pointedCode = ref<string | null>(null);
const pointAt = (row: DraftRow | null) => (pointedCode.value = row && otherAttempt(row) ? normalizeCode(row.courseCode) : null);
const isTied = (row: DraftRow): boolean => pointedCode.value !== null && normalizeCode(row.courseCode) === pointedCode.value;

async function edit(row: DraftRow): Promise<void> {
  editing.value.add(row.key);
  await nextTick();
  document.getElementById(`code-${row.key}`)?.focus();
}
function setTerm(row: DraftRow, value: string): void {
  placedIn.value.set(row.key, placeOf(row));
  Object.assign(row, parseTermKey(value));
}
const describedBy = (row: DraftRow, rowProblems: Problem[], field: Problem) => (rowProblems.includes(field) ? `problems-${row.key}` : undefined);
const label = (row: DraftRow, position: number) => m.value.rowLabel(position + 1, normalizeCode(row.courseCode));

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
  placedIn.value.clear();
  saveError.value = null;
  void focusOnceRendered(full.value ? reviewTitle : addRowButton);
}

let removedAt = -Infinity;

async function removeRow(index: number, position: number, { detail: clicks, timeStamp }: MouseEvent): Promise<void> {
  const byPointer = clicks > 0;
  if (byPointer && timeStamp - removedAt < DOUBLE_CLICK_MS) return;
  removedAt = timeStamp;
  const name = normalizeCode(rows.value[index]!.courseCode);
  const [row] = remove(index);
  if (row) toast.show(m.value.removed(name), { label: m.value.undo, run: () => putBack(index, row) });
  const neighbour = (shownRows.value[position] ?? shownRows.value.at(-1))?.row;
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
      void loadRecord();
      editing.value.clear();
      placedIn.value.clear();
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
              <div v-if="rows.length || dirty" class="counts" role="status" data-test="summary">
                <b>{{ m.rowsCount(rows.length) }}<span :class="{ 'sr-only': !dirty }"> · {{ toFix ? m.toFix(toFix) : dirty ? m.ready : m.unchanged }}</span></b>
                <span v-if="diff" class="diff" data-test="diff-summary"><template v-for="(chip, i) in diffChips" :key="chip.tone"><span v-if="i" class="sr-only">{{ ' / ' }}</span><span :class="['chip', chip.tone]">{{ chip.text }}</span></template></span>
              </div>
            </div>
            <div class="tools">
              <button v-if="rows.length" class="btn sm" type="button" data-test="open-paste" :disabled="saving" @click="openPaste"><Icon name="copy" size="sm" /><span>{{ m.openPaste }}</span></button>
              <button id="add-row" ref="addRowButton" class="btn sm" type="button" :disabled="full || saving" @click="addRow"><Icon name="plus" size="sm" /><span>{{ m.addRow }}</span></button>
            </div>
            <div v-if="dirty" class="head-actions">
              <button class="btn" type="button" data-test="cancel-edits" :disabled="saving" @click="cancelEdits">{{ m.cancelChanges }}</button>
              <button ref="saveButton" class="btn primary save" type="button" :disabled="toFix > 0" :aria-disabled="saving || justRefused || undefined" :aria-describedby="diff ? 'save-replaces' : undefined" @click="save">
                {{ m.save }}<Icon v-if="saving" name="refresh" size="sm" class="spin" />
              </button>
              <span v-if="diff" id="save-replaces" class="sr-only" data-test="replaces">{{ m.replaceText }}</span>
            </div>
            <StatusRegion class="sr-only" data-test="saving">{{ saving ? m.saving : '' }}</StatusRegion>
            <p v-if="saveError" class="callout bad" role="alert" data-test="save-error"><Icon name="alert" /><span>{{ m[saveError] }}</span></p>
          </div>
          <p v-if="full" class="full small t2">{{ m.full }}</p>
          <div v-if="rows.length === 0" class="upload">
            <p class="upload-title">{{ m.empty }}</p>
            <button class="upload-drop" type="button" data-main-action data-test="open-paste" @click="openPaste"><Icon name="copy" size="lg" />{{ m.openPaste }}</button>
            <p class="callout"><Icon name="info" size="sm" /><span>{{ m.pasteHint }}</span></p>
          </div>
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
            <tbody v-for="group in termGroups" :key="group.key" class="term-block" data-test="term-block">
              <tr class="term-head">
                <th scope="rowgroup" colspan="6">{{ group.name }}</th>
                <td><span v-if="shownAverage(group.key)" class="term-average" data-test="term-average">{{ m.termAverage }}<b>{{ shownAverage(group.key) }}</b></span></td>
              </tr>
              <template v-for="{ row, problems: rowProblems, index, position: i } in group.entries" :key="row.key">
                <tr :class="{ err: rowProblems.length, editing: isEditing(row, rowProblems), tied: isTied(row) }" :data-test="`row-${i}`" @focusin="rowProblems.length && editing.add(row.key); pointAt(row)" @focusout="pointAt(null)" @pointerenter="pointAt(row)" @pointerleave="pointAt(null)">
                  <td class="line">
                    <TranscriptLine
                      :id="`line-${row.key}`"
                      :data-test="`edit-${i}`"
                      :code="row.courseCode"
                      :name="row.courseName"
                      :credits="row.credits"
                      :colour="colours.get(normalizeCode(row.courseCode)) ?? null"
                      :outside="notInCurriculum(row, rowProblems)"
                      :other="otherAttempt(row)"
                      :failed="isFailed(row)"
                      :word="shownResult(row)"
                      :grade="shownGrade(row)"
                      @click="edit(row)"
                    />
                  </td>
                  <td class="term" :data-label="m.columns.term">
                    <SelectMenu
                      size="sm"
                      :model-value="termKey(row)"
                      :options="termOptions"
                      :aria-label="m.fieldLabel(m.columns.term, label(row, i))"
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
                      :aria-label="m.fieldLabel(m.columns.courseCode, label(row, i))"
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
                      :aria-label="m.fieldLabel(m.columns.courseName, label(row, i))"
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
                      :aria-label="m.fieldLabel(m.columns.credits, label(row, i))"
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
                      :aria-label="m.fieldLabel(m.columns.result, label(row, i))"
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
                      :aria-label="m.fieldLabel(m.columns.grade, label(row, i))"
                      :aria-invalid="rowProblems.includes('grade') || undefined"
                      :aria-describedby="describedBy(row, rowProblems, 'grade')"
                    />
                    <span v-else class="t3">{{ m.noGrade }}</span>
                  </td>
                  <td class="r">
                    <button :id="`remove-${row.key}`" class="btn sm ghost icon-only" type="button" :aria-label="m.removeRow(label(row, i))" :title="m.removeRow(label(row, i))" @click="removeRow(index, i, $event)">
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
.transcript-page { max-width: 1160px; }
.rows-fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
.review-card { container-type: inline-size; --review-columns: 104px minmax(0, 1fr) 56px 150px 116px 36px; }
.status-strip { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; grid-template-areas: 'state actions tools'; gap: 0 8px; min-height: 84px; padding-block: 12px; border-radius: var(--r) var(--r) 0 0; background: var(--surface); }
.status-strip.dirty { position: sticky; top: calc(var(--topbar-height, 0px) + 8px); z-index: 20; box-shadow: var(--shadow-raised); }
.state { grid-area: state; display: grid; gap: 4px; min-width: 0; font-variant-numeric: tabular-nums; }
.counts { display: flex; flex-wrap: wrap; align-items: center; gap: 0 12px; font-size: var(--fs-md); }
.counts b { font-weight: 600; }
.diff { display: inline-flex; flex-wrap: wrap; gap: 6px; }
.diff .chip { min-height: 22px; padding: 0 8px; border-width: 0; }
.status-strip > .callout { grid-column: 1 / -1; margin: 12px 0 0; }
.tools, .head-actions { display: flex; gap: 8px; }
.tools { grid-area: tools; }
.head-actions { grid-area: actions; }
.save { position: relative; }
.save .spin { position: absolute; right: 2px; }
.full { padding: 0 var(--inset) 8px; }
.upload { display: grid; gap: 16px; max-width: 720px; margin-inline: auto; padding: 12px var(--inset) 32px; }
.upload-title { color: var(--ink-2); text-align: center; }
.upload-drop {
  display: grid; place-content: center; justify-items: center; gap: 12px; width: 100%; min-height: 240px; padding: 24px; border: 2px dashed var(--edge-strong); border-radius: var(--r-lg);
  background: var(--surface-2); color: var(--ink); font-size: var(--fs-xl); font-weight: 600; line-height: 1.25; cursor: pointer; transition: border-color var(--dur-small) var(--ease-out), background-color var(--dur-small) var(--ease-out);
}
.upload-drop > .icon { width: 34px; height: 34px; color: var(--info); }
.upload-drop:focus-visible { border-radius: var(--r-lg); }
.upload > .callout { padding: 12px 14px; border-color: transparent; border-radius: var(--r-sm); font-size: var(--fs-md); }
.review { display: grid; }
.review thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.term-block { display: block; }
.review tr { display: block; border-top: 1px solid var(--line); }
.term-block:last-child > tr:last-child { border-radius: 0 0 var(--r) var(--r); }
.review .term-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 44px; padding: 4px 16px; background: var(--surface-2); }
.term-head :is(th, td) { padding: 0; border: 0; background: none; color: var(--ink); font-size: var(--fs-md); font-weight: 600; letter-spacing: 0; text-transform: none; }
.term-average { display: flex; align-items: baseline; gap: 8px; font-size: var(--fs-sm); font-weight: 400; color: var(--ink-2); white-space: nowrap; font-variant-numeric: tabular-nums; }
.term-average b { font-size: var(--fs-lg); font-weight: 600; color: var(--ink); }
.review tr:not(.editing, .problems, .term-head) > td:not(.line), .review tr.editing > .line { display: none; }
.review tr:not(.editing) > .line { display: block; flex: 1; min-width: 0; padding: 0; border: 0; border-radius: inherit; }
.review tr.tied:not(.editing) { background: color-mix(in oklab, var(--info) 7%, transparent); }
.review tr.editing { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; padding: 16px; background: color-mix(in oklab, var(--info) 5%, var(--surface)); }
.review tr.editing td, .review tr.problems td { padding: 0; border: 0; min-width: 0; }
.review tr.editing > td:not(.line) { display: grid; gap: 4px; align-content: start; }
.review td[data-label]::before { content: attr(data-label); font-size: var(--fs-sm); font-weight: 600; color: var(--ink-2); white-space: nowrap; }
.review .term, .review .name-cell { grid-column: 1 / -1; }
.review .input { width: 100%; min-width: 0; }
.review .code-input { text-transform: uppercase; }
.review .num-input { text-align: right; font-variant-numeric: tabular-nums; }
.outside-chip { justify-self: start; white-space: normal; }
.review tr.editing td.r { grid-column: 1 / -1; justify-self: end; }
.review tr.err, .review tr.problems { background: color-mix(in oklab, var(--bad) 9%, var(--surface)); }
.review tr.problems { border-top: 0; padding: 0 16px 12px; }
.review tr.problems td { display: block; font-size: var(--fs-sm); font-weight: 600; color: color-mix(in oklab, var(--bad) 85%, var(--ink)); }
@container (min-width: 821px) {
  .review thead { position: static; width: auto; height: auto; overflow: visible; clip-path: none; }
  .review thead tr { display: grid; grid-template-columns: var(--review-columns); gap: 12px; padding: 10px 16px; }
  .review thead th { padding: 0; border: 0; }
  .review thead th:first-child { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .review thead th:nth-child(4) { text-align: right; }
  .review tr:not(.editing, .problems, .term-head) { display: flex; align-items: center; }
  .review thead tr:not(.editing, .problems, .term-head) { display: grid; }
  .review tr:not(.editing, .problems, .term-head) > td.r { display: block; padding: 0 16px 0 0; border: 0; }
  .review td.r > .btn { width: 36px; }
  .review tr.editing { grid-template-columns: var(--review-columns); gap: 12px; padding: 12px 16px; }
  .review .name-cell, .review tr.editing td.r { grid-column: auto; }
  .review tr.editing > td.term { grid-template-columns: auto 200px; gap: 12px; align-items: center; justify-content: start; }
  .review td[data-label]:not(.term)::before { display: none; }
  .review td > .t3 { align-self: center; min-height: var(--control-row); line-height: var(--control-row); }
}
@media (hover: hover) { .upload-drop:hover { border-color: var(--info); background: color-mix(in oklab, var(--info) 7%, var(--surface)); } }
@media (max-width: 680px) {
  .status-strip { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: 'state state' 'tools tools'; grid-template-rows: minmax(76px, auto) minmax(44px, auto); align-items: center; gap: 8px; }
  .status-strip.dirty { grid-template-areas: 'state tools' 'actions actions'; }
  .status-strip:not(.dirty) .tools > .btn, .head-actions > .btn { flex: 1; }
  .status-strip.dirty .tools > .btn > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .diff { gap: 4px; }
  .diff .chip { min-height: 20px; padding: 0 6px; }
  .upload-drop { min-height: 200px; }
}
</style>
