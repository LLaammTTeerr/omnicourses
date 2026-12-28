<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { focusDialogOpener, focusOnceRendered, runThenFocus } from '../focus.js';
import { onBeforeRouteLeave, RouterLink } from 'vue-router';
import { statusOf } from '../api.js';
import { reportFailure, useAsyncLoad } from '../async-load.js';
import { useAudit } from '../audit/present.js';
import { useAuth } from '../auth/store.js';
import CountUp from '../components/CountUp.vue';
import GroupGlyph from '../components/GroupGlyph.vue';
import LoadSwap from '../components/LoadSwap.vue';
import ModalDialog from '../components/ModalDialog.vue';
import SelectMenu from '../components/SelectMenu.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { fetchCurriculum, fetchCurriculumStanding, type CurriculumCourse, type RequirementGroup } from '../curriculum/api.js';
import { groupColour, localGroupName, orderGroups } from '../curriculum/present.js';
import { useLocale, useMessages } from '../locale.js';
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
import TranscriptLine from './TranscriptLine.vue';
import TranscriptScores, { type ScoreTerm } from './TranscriptScores.vue';
import { creditsOf, groupedBy, MAX_ROWS, normalizeCode, parseGrade, problems, yearChoices, type DraftRow, type Problem } from './rows.js';

const DOUBLE_CLICK_MS = 500;
const REFUSAL_REST_MS = 1_000;

const auth = useAuth();
const onboarding = useOnboarding();
const toast = useToast();
const locale = useLocale();
const m = useMessages(TRANSCRIPT_MESSAGES);

const curriculumCourses = shallowRef<ReadonlyMap<string, CurriculumCourse> | null>(null);
const requirementGroups = shallowRef<readonly RequirementGroup[]>([]);
const failedCodes = shallowRef<ReadonlySet<string>>(new Set());
const { status: auditStatus, error: auditError, audit: loadedAudit, reload: reloadAudit } = useAudit();
const audit = computed(() => (auditError.value ? null : loadedAudit.value));
const { rows, dirty, changes, diff, adoptSaved, send, addBlankRow, remove, putBack, cancel, appendPasted, replaceWithPasted, syncAutoFill } = useTranscriptDraft(curriculumCourses);

async function loadCurriculumInBackground(): Promise<void> {
  try {
    const answers = onboarding.answers ?? (auth.signedIn ? await onboarding.load() : null);
    if (!answers?.finished || !answers.program || answers.cohort === null) {
      curriculumCourses.value = null;
      return;
    }
    const curriculum = await fetchCurriculum(answers.program, answers.cohort);
    requirementGroups.value = orderGroups(curriculum.requirementGroups);
    curriculumCourses.value = new Map(curriculum.requirementGroups.flatMap(({ courses }) => courses.map((course) => [normalizeCode(course.code), course])));
    await loadFailedCourses();
  } catch {
    curriculumCourses.value = null;
  }
}

const attemptKey = (term: string, code: string, grade: number | null): string => `${term} ${normalizeCode(code)} ${grade ?? ''}`;

const averages = computed(() => new Map((audit.value?.terms ?? []).map(({ term, average }) => [termKey(term), average])));
const failedAttempts = computed(
  () => new Set((audit.value?.terms ?? []).flatMap(({ term, attempts }) => attempts.filter(({ passed, inProgress }) => !passed && !inProgress).map(({ code, grade }) => attemptKey(termKey(term), code, grade)))),
);

const loadRecord = () => Promise.all([loadFailedCourses(), reloadAudit()]);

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
const strip = ref<HTMLElement | null>(null);
const saveButton = ref<HTMLButtonElement | null>(null);

const retry = runThenFocus(reload, heading);

const full = computed(() => rows.value.length >= MAX_ROWS);
const checked = computed(() => rows.value.map((row) => ({ row, problems: problems(row) })));
const toFix = computed(() => checked.value.filter((entry) => entry.problems.length > 0).length);
const years = computed(() => yearChoices(rows.value));
const termOptions = computed(() => years.value.flatMap((year) => TERM_NUMBERS.map((n) => ({ value: termKey({ year, number: n }), label: m.value.term(year, n) }))));
const resultOptions = computed(() => TRANSCRIPT_RESULTS.map((result) => ({ value: result, label: m.value.results[result] })));
const shownResult = (row: DraftRow): string => (row.result && row.result !== 'graded' ? m.value.results[row.result] : '');
const failedAsSaved = (row: DraftRow): boolean => failedAttempts.value.has(attemptKey(termKey(row), row.courseCode, parseGrade(row.grade))) || (!dirty.value && failedCodes.value.has(normalizeCode(row.courseCode)));
const isFailed = (row: DraftRow): boolean => row.result === 'fail' || (row.result === 'graded' && failedAsSaved(row));
const oneDecimal = computed(() => new Intl.NumberFormat(locale.lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const twoDecimals = computed(() => new Intl.NumberFormat(locale.lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
function shownGrade(row: DraftRow): string {
  const grade = row.result === 'graded' ? parseGrade(row.grade) : null;
  return grade === null ? '' : oneDecimal.value.format(grade);
}
function averageOf(row: DraftRow): string | undefined {
  const average = dirty.value ? null : averages.value.get(termKey(row));
  return average === null || average === undefined ? undefined : `${m.value.termAverage} ${twoDecimals.value.format(average)}`;
}

const diffChips = computed(() =>
  diff.value
    ? [
        { sign: '+', count: diff.value.added, word: m.value.added, tone: 'ok' },
        { sign: '~', count: diff.value.changed, word: m.value.changed, tone: 'warn' },
        { sign: '-', count: diff.value.removed, word: m.value.removedCount, tone: 'plain' },
      ]
    : [],
);

function changedFrom(row: DraftRow): string | null {
  const saved = changes.value?.changedFrom.get(row.key);
  if (!saved) return null;
  const term = m.value.term(saved.year, saved.number);
  const values = (of: DraftRow) => [shownGrade(of) || shownResult(of), normalizeCode(of.courseCode), termKey(of), of.credits.trim(), of.courseName.trim()];
  const shown = [shownGrade(saved) || shownResult(saved), normalizeCode(saved.courseCode), term, `${saved.credits} ${m.value.creditUnit}`, saved.courseName];
  const now = values(row);
  const at = values(saved).findIndex((value, i) => value !== now[i]);
  return shown[at] ?? null;
}

const placedIn = ref(new Map<number, string>());
const placeOf = (row: DraftRow): string => placedIn.value.get(row.key) ?? termKey(row);
const rowsByTerm = computed(() =>
  checked.value
    .map((entry, index) => ({ ...entry, index, place: placeOf(entry.row) }))
    .sort((a, b) => a.place.localeCompare(b.place) || a.index - b.index),
);

const NO_GROUP = '';
const wantsGroups = ref(false);
const byGroup = computed(() => wantsGroups.value && requirementGroups.value.length > 0);
const groupIdByCode = computed(() => new Map([...requirementGroups.value].reverse().flatMap(({ id, courses }) => courses.map(({ code }) => [normalizeCode(code), id] as const))));
const groupedIn = ref(new Map<number, string>());
const groupIdOf = (row: DraftRow): string => groupedIn.value.get(row.key) ?? groupIdByCode.value.get(normalizeCode(row.courseCode)) ?? NO_GROUP;
function holdInGroup(row: DraftRow): void {
  if (byGroup.value) groupedIn.value.set(row.key, groupIdOf(row));
}
function showGroups(wanted: boolean): void {
  groupedIn.value.clear();
  wantsGroups.value = wanted;
}
function letRowsMove(): void {
  placedIn.value.clear();
  groupedIn.value.clear();
}

const sections = computed(() => {
  if (!byGroup.value) return [{ id: 'terms', head: null, rows: rowsByTerm.value.map((entry, position) => ({ ...entry, position })) }];
  const rowsByGroup = groupedBy(rowsByTerm.value, ({ row }) => groupIdOf(row));
  const heads = [
    ...requirementGroups.value.map((group) => ({ id: group.id, name: localGroupName(group, locale.lang), colour: groupColour(group) })),
    { id: NO_GROUP, name: m.value.noGroup, colour: null },
  ];
  let position = 0;
  return heads.flatMap(({ id, name, colour }) => {
    const entries = rowsByGroup.get(id);
    if (!entries) return [];
    const head = { name, colour, count: entries.length, credits: creditsOf(entries.map(({ row }) => row)) };
    return [{ id: `group-${id}`, head, rows: entries.map((entry) => ({ ...entry, position: position++ })) }];
  });
});
const shownRows = computed(() => sections.value.flatMap(({ rows: entries }) => entries));

const editing = ref(false);
watch(dirty, (unsaved) => {
  if (unsaved) editing.value = true;
});
const reading = computed(() => status.value === 'loaded' && rows.value.length > 0 && !editing.value);
const canFinish = computed(() => editing.value && !dirty.value && rows.value.length > 0);
function edit(wanted: boolean): void {
  editing.value = wanted;
  if (!wanted) letRowsMove();
  void focusOnceRendered(heading);
}

const colourByCode = computed(() => new Map([...requirementGroups.value].reverse().flatMap((group) => group.courses.map(({ code }) => [normalizeCode(code), groupColour(group)] as const))));
const scoreTerms = computed<ScoreTerm[]>(() =>
  [...groupedBy(rowsByTerm.value, ({ row }) => termKey(row))].reverse().map(([key, entries]) => ({
    key,
    term: parseTermKey(key)!,
    rows: entries.map(({ row }) => ({
      key: row.key,
      code: normalizeCode(row.courseCode),
      name: row.courseName,
      credits: row.credits,
      result: row.result || 'graded',
      grade: row.result === 'graded' ? parseGrade(row.grade) : null,
      shownGrade: shownGrade(row),
      failed: isFailed(row),
      colour: colourByCode.value.get(normalizeCode(row.courseCode)) ?? null,
    })),
  })),
);
const empty = computed(() => status.value === 'loaded' && rows.value.length === 0);

const attemptsByCode = computed(() => groupedBy(rowsByTerm.value, ({ row }) => normalizeCode(row.courseCode)));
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

function onRowFocus(row: DraftRow): void {
  holdInGroup(row);
  pointAt(row);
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
  letRowsMove();
  saveError.value = null;
  editing.value = false;
  void focusOnceRendered(rows.value.length ? heading : addRowButton);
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
  document.getElementById(`remove-${neighbour.key}`)?.focus();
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
      letRowsMove();
      editing.value = false;
      toast.show(m.value.saved(saved.rows.length));
      if (focusReview) await focusOnceRendered(heading);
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
  <div :class="['page', 'transcript-page', { bringing: empty, reading }]" @keydown.enter="ignoreHeldEnter">
    <header class="page-head">
      <h1 id="review-title" ref="heading" tabindex="-1">{{ m.title }}</h1>
      <RouterLink v-if="empty" class="link" :to="{ name: 'guides' }">{{ m.guides }}</RouterLink>
      <button v-if="reading" class="btn" type="button" data-test="update-transcript" @click="edit(true)"><Icon name="upload" size="sm" />{{ m.updateTranscript }}</button>
      <div v-else-if="diff || canFinish || (rows.length > 0 && requirementGroups.length > 0)" class="head-side">
        <div v-if="diff" class="diff" data-test="diff-summary"><template v-for="(chip, i) in diffChips" :key="chip.sign"><span v-if="i" class="sr-only">{{ ' / ' }}</span><span :class="['chip', chip.tone]"><span><span :class="{ 'sr-only': chip.sign !== '+' }">{{ chip.sign }}</span><CountUp :value="chip.count" />{{ ` ${chip.word}` }}</span></span></template></div>
        <div v-if="rows.length > 0 && requirementGroups.length > 0" class="seg" role="group" :aria-label="m.order">
          <button type="button" :aria-pressed="!byGroup" data-test="tab-term" @click="showGroups(false)">{{ m.byTerm }}</button>
          <button type="button" :aria-pressed="byGroup" data-test="tab-group" @click="showGroups(true)">{{ m.byGroup }}</button>
        </div>
        <button v-if="canFinish" class="btn" type="button" data-test="done-editing" @click="edit(false)">{{ m.doneEditing }}</button>
      </div>
    </header>

    <LoadSwap :status="status" :failed-text="m.loadFailed" @retry="retry">
      <template #skeleton><div class="card flush"><Skeleton shape="row" :count="8" :columns="7" /></div></template>
      <div>
        <template v-if="reading">
          <TranscriptScores :terms="scoreTerms" :audit="audit" :audit-loading="auditStatus === 'loading'" />
          <p class="sr-only" role="status" data-test="summary"><b>{{ `${rows.length} ${m.courses(rows.length)} · ${m.unchanged}` }}</b></p>
        </template>
        <section v-else class="review-card" aria-labelledby="review-title">
          <template v-if="rows.length === 0">
            <button class="upload-drop" type="button" data-main-action data-test="open-paste" :disabled="saving" @click="openPaste">
              <Icon name="copy" size="lg" /><span class="upload-title">{{ m.openPaste }}</span>{{ ' ' }}<span class="upload-note">{{ m.empty }}</span>
            </button>
            <p class="callout"><Icon name="info" size="sm" /><span>{{ m.pasteHint }}</span></p>
          </template>
          <fieldset v-else class="table-wrap rows-fieldset" :disabled="saving">
            <table class="table review" data-test="rows">
              <thead>
                <tr>
                  <th scope="col">{{ m.columns.courseCode }}</th>
                  <th scope="col">{{ m.columns.courseName }}</th>
                  <th scope="col">{{ m.columns.credits }}</th>
                  <th scope="col">{{ m.columns.result }}</th>
                  <th scope="col">{{ m.gradeHead }}</th>
                  <th scope="col">{{ m.columns.term }}</th>
                  <th scope="col"><span class="sr-only">{{ m.columns.remove }}</span></th>
                </tr>
              </thead>
              <tbody v-for="section in sections" :key="section.id" :data-test="section.head ? 'group' : undefined">
                <tr v-if="section.head" class="group-head">
                  <th colspan="7" scope="rowgroup">
                    <span class="group-title"><GroupGlyph v-if="section.head.colour" :group="section.head.colour" /><span class="group-name">{{ section.head.name }}</span><span class="group-sum">{{ m.groupSum(section.head.count, section.head.credits) }}</span></span>
                  </th>
                </tr>
                <tr
                  v-for="{ row, problems: rowProblems, index, position: i } in section.rows"
                  :key="row.key"
                  :class="{ tied: isTied(row), changed: changes?.changedFrom.has(row.key), err: rowProblems.length }"
                  :data-test="`row-${i}`"
                  @focusin="onRowFocus(row)"
                  @focusout="pointAt(null)"
                  @pointerenter="pointAt(row)"
                  @pointerleave="pointAt(null)"
                >
                  <td class="code-cell">
                    <input
                      :id="`code-${row.key}`"
                      v-model="row.courseCode"
                      class="input sm quiet code-input"
                      autocomplete="off"
                      spellcheck="false"
                      :placeholder="m.columns.courseCode"
                      :aria-label="m.fieldLabel(m.columns.courseCode, label(row, i))"
                      :aria-invalid="rowProblems.includes('courseCode') || undefined"
                      :aria-describedby="describedBy(row, rowProblems, 'courseCode')"
                      @input="syncAutoFill(row)"
                      @blur="onCodeBlur(row)"
                    />
                  </td>
                  <td class="name-cell">
                    <input
                      v-model="row.courseName"
                      class="input sm quiet"
                      :title="row.courseName || undefined"
                      :placeholder="m.columns.courseName"
                      :aria-label="m.fieldLabel(m.columns.courseName, label(row, i))"
                      :aria-invalid="rowProblems.includes('courseName') || undefined"
                      :aria-describedby="describedBy(row, rowProblems, 'courseName')"
                    />
                    <TranscriptLine
                      :problems-id="`problems-${row.key}`"
                      :position="i"
                      :problems="rowProblems"
                      :outside="notInCurriculum(row, rowProblems)"
                      :in-progress="row.result === 'in_progress'"
                      :failed="isFailed(row)"
                      :added="changes?.added.has(row.key) ?? false"
                      :changed-from="changedFrom(row)"
                      :other="otherAttempt(row)"
                    />
                  </td>
                  <td class="credits-cell" :data-unit="m.creditUnit">
                    <input
                      v-model="row.credits"
                      class="input sm quiet"
                      inputmode="numeric"
                      placeholder="0"
                      :aria-label="m.fieldLabel(m.columns.credits, label(row, i))"
                      :aria-invalid="rowProblems.includes('credits') || undefined"
                      :aria-describedby="describedBy(row, rowProblems, 'credits')"
                    />
                  </td>
                  <td class="result-cell">
                    <SelectMenu
                      v-model="row.result"
                      size="sm"
                      :options="resultOptions"
                      :placeholder="m.pickResult"
                      :aria-label="m.fieldLabel(m.columns.result, label(row, i))"
                      :aria-invalid="rowProblems.includes('result') || undefined"
                      :aria-describedby="describedBy(row, rowProblems, 'result')"
                    />
                  </td>
                  <td class="grade-cell">
                    <input
                      v-if="row.result === 'graded'"
                      v-model="row.grade"
                      class="input sm"
                      inputmode="decimal"
                      :aria-label="m.fieldLabel(m.columns.grade, label(row, i))"
                      :aria-invalid="rowProblems.includes('grade') || undefined"
                      :aria-describedby="describedBy(row, rowProblems, 'grade')"
                    />
                    <span v-else class="t3"><span aria-hidden="true">–</span><span class="sr-only">{{ m.noGrade }}</span></span>
                  </td>
                  <td class="term-cell" :title="averageOf(row)" :data-test="averageOf(row) && 'term-average'">
                    <SelectMenu
                      class="quiet-select"
                      size="sm"
                      :model-value="termKey(row)"
                      :options="termOptions"
                      :aria-label="m.fieldLabel(m.columns.term, label(row, i))"
                      :aria-invalid="rowProblems.includes('term') || undefined"
                      :aria-describedby="describedBy(row, rowProblems, 'term')"
                      @update:model-value="setTerm(row, $event)"
                    />
                  </td>
                  <td class="remove-cell">
                    <button :id="`remove-${row.key}`" class="btn sm ghost icon-only" type="button" :aria-label="m.removeRow(label(row, i))" :title="m.removeRow(label(row, i))" @click="removeRow(index, i, $event)">
                      <Icon name="x" size="sm" />
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </fieldset>
          <p v-if="full" class="small t2">{{ m.full }}</p>
          <div class="tools">
            <button id="add-row" ref="addRowButton" :class="rows.length ? 'link' : 'btn'" type="button" :disabled="full || saving" @click="addRow">{{ m.addRow }}</button>
            <button v-if="rows.length" class="link" type="button" data-test="open-paste" :disabled="saving" @click="openPaste">{{ m.openPaste }}</button>
            <RouterLink v-else-if="!dirty" class="btn ghost" :to="{ name: 'dashboard' }">{{ m.cancel }}</RouterLink>
          </div>
          <div v-if="rows.length || dirty" ref="strip" :class="['status-strip', { dirty }]">
            <p :class="['counts', { incomplete: toFix }]" role="status" data-test="summary">
              <b><CountUp :value="rows.length" />{{ ` ${m.courses(rows.length)}` }}<span :class="{ 'sr-only': !dirty }"> · <template v-if="toFix"><CountUp :value="toFix" />{{ ` ${m.toFix}` }}</template><template v-else>{{ dirty ? m.ready : m.unchanged }}</template></span></b>
            </p>
            <div v-if="dirty" class="head-actions">
              <button class="btn ghost" type="button" data-test="cancel-edits" :aria-label="m.cancelChanges" :disabled="saving" @click="cancelEdits">{{ m.cancel }}</button>
              <button ref="saveButton" class="btn primary save" type="button" :disabled="toFix > 0" :aria-disabled="saving || justRefused || undefined" :aria-describedby="diff ? 'save-replaces' : undefined" @click="save">
                {{ m.save }}<Icon v-if="saving" name="refresh" size="sm" class="spin" />
              </button>
              <span v-if="diff" id="save-replaces" class="sr-only" data-test="replaces">{{ m.replaceText }}</span>
            </div>
            <StatusRegion class="sr-only" data-test="saving">{{ saving ? m.saving : '' }}</StatusRegion>
            <p v-if="saveError" class="callout bad" role="alert" data-test="save-error"><Icon name="alert" /><span>{{ m[saveError] }}</span></p>
          </div>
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
.transcript-page {
  --sheet-width: 1080px; --sheet-inset: 40px; --sheet-gap: 10px; --row-control: 36px; --main-inset: clamp(16px, 3.2vw, 44px); --main-top: 28px; --main-below: 80px; --strip-rest: max(10px, var(--tabbar-reserve, 0px));
  --ok-soft: #e1f5ea; --warn-soft: #fdf0d5; --bad-soft: #fde8e4; --info-soft: var(--hi);
  max-width: none; min-height: calc(100dvh - 2 * var(--sheet-gap)); padding: 40px max(var(--sheet-inset), calc((100% - var(--sheet-width)) / 2)) 24px; align-content: start; gap: 20px;
  border: 1px solid var(--line); border-radius: var(--r-lg); background: var(--surface);
}
.frame-app .transcript-page { margin: calc(var(--sheet-gap) - var(--main-top)) calc(var(--sheet-gap) - var(--main-inset)) calc(var(--sheet-gap) - var(--main-below)); }
.transcript-page.bringing { --sheet-width: 640px; gap: 32px; }
.transcript-page.reading { gap: 32px; }
.bringing .page-head { display: grid; justify-items: start; gap: 8px; }
.page-head .link, .tools > .link { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; }
.head-side { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; }
.diff { display: flex; flex-wrap: wrap; gap: 6px; font-variant-numeric: tabular-nums; }
.transcript-page :deep(.chip) { min-height: 24px; padding-inline: 9px; border-width: 0; background: var(--surface-2); }
.transcript-page :deep(.chip.ok) { background: var(--ok-soft); color: var(--ok); }
.transcript-page :deep(.chip.warn) { background: var(--warn-soft); color: var(--warn); }
.transcript-page :deep(.chip.bad) { background: var(--bad-soft); color: var(--bad); }
.transcript-page :deep(.chip.info) { background: var(--info-soft); color: var(--acc-text); }
.review-card { container-type: inline-size; display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; --review-columns: 104px minmax(0, 1fr) 62px 142px 78px 160px 36px; }
.bringing .review-card { gap: 32px; }
.upload-drop {
  display: grid; place-content: center; justify-items: center; gap: 10px; width: 100%; min-height: 260px; padding: 24px; border: 2px dashed var(--edge-strong); border-radius: var(--r-lg);
  background: var(--surface-2); color: var(--ink); line-height: 1.25; cursor: pointer; transition: border-color var(--dur-small) var(--ease-out), background-color var(--dur-small) var(--ease-out);
}
.upload-drop > .icon { width: 34px; height: 34px; color: var(--acc); }
.upload-title { font-size: var(--fs-xl); font-weight: 600; }
.upload-note { font-size: var(--fs-md); color: var(--ink-2); }
.upload-drop:focus-visible { border-radius: var(--r-lg); }
.review-card > .callout { padding: 12px 14px; border-color: transparent; font-size: var(--fs-md); }
.tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 20px; }
.tools > .link { min-height: 28px; font-size: var(--fs-md); }
.tools > .link:disabled { opacity: 0.5; cursor: not-allowed; }
.btn.ghost { color: var(--ink-2); }
.rows-fieldset { margin: 0; padding: 0; min-width: 0; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); }
.review { display: block; }
.review :is(thead, tbody) { display: block; }
.review thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.review :is(th, td) { min-width: 0; padding: 0; border: 0; }
.review tbody tr {
  display: grid; grid-template-columns: 92px 58px minmax(0, 1fr) 72px 36px; gap: 6px 8px; align-items: center; padding: 10px 14px;
  grid-template-areas: 'name name name name remove' 'code credits term term term' 'result result result grade grade';
}
.review tbody tr + tr, .review tbody + tbody { border-top: 1px solid var(--line); }
.review tbody:first-of-type tr:first-child { border-radius: var(--r) var(--r) 0 0; }
.review tbody:last-of-type tr:last-child { border-radius: 0 0 var(--r) var(--r); }
.review tbody:only-of-type tr:only-child { border-radius: var(--r); }
.review tbody tr.group-head { display: block; background: var(--surface-2); }
.group-head th { display: block; }
.group-title { display: flex; align-items: center; gap: 10px; min-height: 24px; white-space: normal; }
.group-name { min-width: 0; font-size: var(--fs-body); font-weight: 600; line-height: 1.3; color: var(--ink); overflow-wrap: anywhere; }
.group-sum { flex: none; margin-left: auto; font-size: var(--fs-sm); font-weight: 500; color: var(--ink-2); font-variant-numeric: tabular-nums; }
.review tr.tied { background: color-mix(in oklab, var(--info) 7%, transparent); }
.review tr.err { background: var(--bad-soft); }
.code-cell { grid-area: code; }
.name-cell { grid-area: name; }
.credits-cell { grid-area: credits; display: flex; align-items: center; color: var(--ink-2); font-size: var(--fs-md); }
.credits-cell::after { content: attr(data-unit); }
.credits-cell .input { width: 36px; color: var(--ink); }
.result-cell { grid-area: result; }
.grade-cell { grid-area: grade; }
.term-cell { grid-area: term; }
.remove-cell { grid-area: remove; }
.remove-cell .btn { color: var(--ink-2); }
.review .input, .result-cell :deep(.ui-select-trigger), .quiet-select :deep(.ui-select-trigger) { min-height: var(--row-control); }
.review .input { min-width: 0; font-size: var(--fs-md); font-variant-numeric: tabular-nums; text-overflow: ellipsis; scroll-margin-block: 96px; }
.review .name-cell:has(.chip) .input { min-height: 24px; padding-block: 0; }
.grade-cell .input:not(:focus, [aria-invalid='true']), .result-cell :deep(.ui-select-trigger:not(:hover, :focus-visible, [aria-invalid='true'], [aria-expanded='true'])) { border-color: var(--edge-strong); }
.review .input[aria-invalid='true']:not(:focus) { box-shadow: none; }
.result-cell :deep(.ui-select-value) { font-weight: 500; }
.review .code-input { font-weight: 600; }
.review .code-input:not(:placeholder-shown) { text-transform: uppercase; }
.quiet { width: calc(100% + 9px); margin-left: -9px; }
.quiet:not(:focus, [aria-invalid='true']) { border-color: transparent; background: transparent; }
.quiet-select { margin-left: -9px; }
.quiet-select :deep(.ui-select-trigger) { position: relative; font-size: var(--fs-sm); color: var(--ink-2); }
.quiet-select:not(.open) :deep(.ui-select-trigger:not(:hover, :focus, [aria-invalid='true'])) { border-color: transparent; background: transparent; }
.status-strip { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 10px; min-height: 72px; padding-block: 12px; border-top: 1px solid var(--line); background: var(--surface); }
.status-strip.dirty { position: sticky; bottom: var(--strip-rest); z-index: 20; }
.status-strip.dirty::after { content: ''; position: absolute; inset: 100% 0 auto; height: var(--strip-rest); background: var(--surface); }
.counts { flex: 1 1 0; min-width: 0; font-size: var(--fs-md); color: var(--ink-2); font-variant-numeric: tabular-nums; }
.counts b { font-weight: 400; }
.counts.incomplete { color: var(--bad); }
.counts.incomplete b { font-weight: 600; }
.head-actions { display: flex; gap: 8px; }
.save { position: relative; }
.save:disabled { border-color: var(--line); background: var(--surface-2); color: var(--ink-3); opacity: 1; }
.save .spin { position: absolute; right: 2px; }
.status-strip > .callout { flex-basis: 100%; margin-top: 12px; }
@container (min-width: 821px) {
  .review thead { position: static; width: auto; height: auto; overflow: visible; clip-path: none; }
  .review tr, .review tbody tr { display: grid; grid-template-columns: var(--review-columns); grid-template-areas: none; gap: 10px; align-items: center; padding: 8px 14px; }
  .review thead tr { border-bottom: 1px solid var(--line); }
  .review tbody:first-of-type tr:first-child { border-radius: 0; }
  .review tbody:only-of-type tr:only-child { border-radius: 0 0 var(--r) var(--r); }
  .review tbody td { grid-area: auto; align-self: center; }
  .credits-cell::after { content: none; }
  .credits-cell .input { width: calc(100% + 9px); }
}
@media (hover: hover) {
  .upload-drop:hover { border-color: var(--acc); background: color-mix(in oklab, var(--acc) 7%, var(--surface)); }
  .quiet:hover:not(:focus, :disabled, [aria-invalid='true']) { border-color: var(--edge-strong); background: var(--surface); }
  .quiet-select:not(.open) :deep(.ui-select-trigger:not(:hover, :focus) > .icon) { position: absolute; right: 8px; opacity: 0; }
}
@media (max-width: 960px) {
  .transcript-page.reading { gap: 24px; }
  .transcript-page { --sheet-inset: 28px; --main-top: 20px; --main-below: max(110px, var(--tabbar-reserve, 0px)); min-height: calc(100dvh - var(--topbar-height, 55px) - var(--sheet-gap)); padding-bottom: var(--main-below); }
}
@media (max-width: 680px) {
  .transcript-page {
    --sheet-inset: var(--main-inset); --sheet-gap: 0px; padding-top: 20px; border: 0; border-radius: 0;
  }
}
@media screen {
  .restored + .transcript-page.transcript-page { margin-top: 0; }
  :root[data-theme='dark'] .transcript-page { --ok-soft: #10301f; --warn-soft: #33260e; --bad-soft: #3a1712; }
}
</style>
