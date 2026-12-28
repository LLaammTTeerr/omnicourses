<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { focusDialogOpener, focusOnceRendered, runThenFocus } from '../focus.js';
import { onBeforeRouteLeave, RouterLink } from 'vue-router';
import { statusOf } from '../api.js';
import { useAsyncLoad } from '../async-load.js';
import { useAuth } from '../auth/store.js';
import LoadFailed from '../components/LoadFailed.vue';
import SelectMenu from '../components/SelectMenu.vue';
import { fetchCurriculum, type CurriculumCourse } from '../curriculum/api.js';
import { useMessages } from '../locale.js';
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
const { rows, dirty, diff, adoptSaved, send, addBlankRow, remove, cancel, appendPasted, replaceWithPasted, syncAutoFill } = useTranscriptDraft(curriculumCourses);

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
  } catch {
    curriculumCourses.value = null;
  }
}

void loadCurriculumInBackground();

const { status, reload } = useAsyncLoad('the transcript', async () => adoptSaved(await fetchTranscript()));
const heading = ref<HTMLHeadingElement | null>(null);
const addRowButton = ref<HTMLButtonElement | null>(null);
const reviewTitle = ref<HTMLHeadingElement | null>(null);
const saveButton = ref<HTMLButtonElement | null>(null);

const retry = runThenFocus(reload, heading);

const full = computed(() => rows.value.length >= MAX_ROWS);
const checked = computed(() => rows.value.map((row) => ({ row, problems: problems(row) })));
const toFix = computed(() => checked.value.filter((entry) => entry.problems.length > 0).length);
const years = computed(() => yearChoices(rows.value));
const counts = computed(() => TRANSCRIPT_RESULTS.map((result) => ({ result, n: rows.value.filter((row) => row.result === result).length })));
const termOptions = computed(() => years.value.flatMap((year) => TERM_NUMBERS.map((n) => ({ value: termKey({ year, number: n }), label: m.value.term(year, n) }))));
const resultOptions = computed(() => TRANSCRIPT_RESULTS.map((result) => ({ value: result, label: m.value.results[result] })));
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
  toast.show(m.value.pastedAdded(pasted.length));
}

function replaceWithPastedRows(pasted: readonly PastedRow[]): void {
  if (!replaceWithPasted(pasted)) return;
  pasteOpen.value = false;
  toast.show(m.value.pastedReplaced(pasted.length));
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
  const name = label(index);
  remove(index);
  toast.show(m.value.removed(name));
  const neighbour = rows.value[index] ?? rows.value.at(-1);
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
  }
}

onBeforeRouteLeave(() => !dirty.value || !auth.signedIn || window.confirm(m.value.leave));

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
      <div>
        <h1 ref="heading" tabindex="-1">{{ m.title }}</h1>
        <p>{{ m.lead }}</p>
      </div>
      <RouterLink class="btn" :to="{ name: 'guides' }"><Icon name="book" size="sm" />{{ m.guides }}</RouterLink>
    </header>

    <div class="notes">
      <div class="callout info"><Icon name="file" /><div><b>{{ m.pdfTitle }}</b><p>{{ m.pdfText }}</p></div></div>
      <div class="callout"><Icon name="shield" /><div><b>{{ m.replaceTitle }}</b><p>{{ m.replaceText }}</p></div></div>
    </div>

    <LoadFailed v-if="status === 'failed'" :text="m.loadFailed" @retry="retry" />
    <p v-else-if="status === 'loading'" class="t3">{{ m.loading }}</p>

    <template v-else>
      <div class="card status-strip" :class="{ bad: toFix > 0 }">
        <div class="est">
          <span class="cap" aria-hidden="true"><Icon :name="toFix ? 'alert' : 'check'" /></span>
          <div role="status" data-test="summary">
            <b>{{ m.rowsCount(rows.length) }} · {{ toFix ? m.toFix(toFix) : dirty ? m.ready : m.unchanged }}</b>
            <small v-if="toFix">{{ m.blockedNote }}</small>
            <span v-if="diff" class="diff-summary" data-test="diff-summary">{{ m.diffSummary(diff.added, diff.changed, diff.removed) }}</span>
          </div>
        </div>
        <ul class="counts" :aria-label="m.resultKinds">
          <li v-for="{ result, n } in counts" :key="result"><b class="chip">{{ n }}</b>{{ m.results[result] }}</li>
        </ul>
        <div class="head-actions">
          <button class="btn" type="button" data-test="open-paste" :disabled="saving" @click="openPaste">
            <Icon name="copy" size="sm" />{{ m.openPaste }}
          </button>
          <button id="add-row" ref="addRowButton" class="btn" type="button" :disabled="full || saving" @click="addRow">
            <Icon name="plus" size="sm" />{{ m.addRow }}
          </button>
          <button v-if="dirty" class="btn" type="button" data-test="cancel-edits" :disabled="saving" @click="cancelEdits">
            <Icon name="undo" size="sm" />{{ m.cancelChanges }}
          </button>
          <button ref="saveButton" class="btn primary" type="button" :disabled="toFix > 0 || !dirty" :aria-disabled="saving || justRefused || undefined" @click="save">
            <Icon name="check" size="sm" />{{ saving ? m.saving : m.save }}
          </button>
        </div>
      </div>
      <p v-if="full" class="small t2">{{ m.full }}</p>
      <p v-if="saveError" class="callout bad" role="alert" data-test="save-error"><Icon name="alert" /><span>{{ m[saveError] }}</span></p>

      <section class="card flush review-card" aria-labelledby="review-title">
        <div class="card-head"><h2 id="review-title" ref="reviewTitle" tabindex="-1">{{ m.review }}</h2><span class="meta">{{ m.resultKinds }}</span></div>
        <p v-if="rows.length === 0" class="empty t2">{{ m.empty }}</p>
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
                <th scope="col">{{ m.columns.check }}</th>
                <th scope="col"><span class="sr-only">{{ m.columns.remove }}</span></th>
              </tr>
            </thead>
            <tbody>
              <template v-for="({ row, problems: rowProblems }, i) in checked" :key="row.key">
                <tr :class="{ err: rowProblems.length }" :data-test="`row-${i}`">
                  <td class="term" :data-label="m.columns.term">
                    <SelectMenu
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
                      class="input mono code-input"
                      autocomplete="off"
                      spellcheck="false"
                      :aria-label="m.fieldLabel(m.columns.courseCode, label(i))"
                      :aria-invalid="rowProblems.includes('courseCode') || undefined"
                      :aria-describedby="describedBy(row, rowProblems, 'courseCode')"
                      @input="syncAutoFill(row)"
                      @blur="onCodeBlur(row)"
                    />
                    <span v-if="notInCurriculum(row, rowProblems)" class="chip warn outside-chip" data-test="not-in-curriculum">
                      {{ m.notInCurriculum }}
                    </span>
                  </td>
                  <td :data-label="m.columns.courseName">
                    <input
                      v-model="row.courseName"
                      class="input"
                      :aria-label="m.fieldLabel(m.columns.courseName, label(i))"
                      :aria-invalid="rowProblems.includes('courseName') || undefined"
                      :aria-describedby="describedBy(row, rowProblems, 'courseName')"
                    />
                  </td>
                  <td :data-label="m.columns.credits">
                    <input
                      v-model="row.credits"
                      class="input num-input"
                      inputmode="numeric"
                      :aria-label="m.fieldLabel(m.columns.credits, label(i))"
                      :aria-invalid="rowProblems.includes('credits') || undefined"
                      :aria-describedby="describedBy(row, rowProblems, 'credits')"
                    />
                  </td>
                  <td :data-label="m.columns.result">
                    <SelectMenu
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
                      class="input num-input"
                      inputmode="decimal"
                      :aria-label="m.fieldLabel(m.columns.grade, label(i))"
                      :aria-invalid="rowProblems.includes('grade') || undefined"
                      :aria-describedby="describedBy(row, rowProblems, 'grade')"
                    />
                    <span v-else class="t3">{{ m.noGrade }}</span>
                  </td>
                  <td class="check-cell" :data-label="m.columns.check" data-test="check">
                    <span v-if="rowProblems.length" class="st bad"><Icon name="alert" size="sm" />{{ m.needsFixShort }}</span>
                    <span v-else class="st ok"><Icon name="check" size="sm" />{{ m.ok }}</span>
                  </td>
                  <td class="r">
                    <button :id="`remove-${row.key}`" class="btn sm ghost icon-only" type="button" :aria-label="m.removeRow(label(i))" :title="m.removeRow(label(i))" @click="removeRow(i, $event)">
                      <Icon name="trash" size="sm" />
                    </button>
                  </td>
                </tr>
                <tr v-if="rowProblems.length" class="problems">
                  <td :id="`problems-${row.key}`" colspan="8" :data-test="`problems-${i}`">
                    {{ m.needsFix }} {{ rowProblems.map((p) => m.problems[p]).join(', ') }}
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </fieldset>
      </section>
      <p class="small t3">{{ m.engineNote }}</p>

      <PasteTranscriptDialog
        :open="pasteOpen"
        :current-count="rows.length"
        @close="pasteOpen = false"
        @append="appendPastedRows"
        @replace="replaceWithPastedRows"
      />
    </template>
  </div>
</template>

<style scoped>
.transcript-page .notes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.rows-fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
.status-strip { display: flex; flex-wrap: wrap; gap: 14px 20px; align-items: center; }
.status-strip .est { display: flex; gap: 12px; align-items: center; flex: 0 1 auto; min-width: 0; }
.status-strip .cap { width: 40px; height: 40px; border-radius: var(--r-sm); display: grid; place-items: center; background: color-mix(in oklab, var(--ok) 15%, var(--surface)); color: var(--ok); flex: none; }
.status-strip.bad .cap { background: color-mix(in oklab, var(--bad) 14%, var(--surface)); color: var(--bad); }
.status-strip .est b { display: block; }
.status-strip .est small { display: block; color: var(--ink-3); font-size: var(--fs-sm); }
.diff-summary { display: inline-block; margin-top: 2px; font-family: var(--mono); font-size: var(--fs-sm); font-weight: 600; color: var(--info); }
.counts { flex: 1 1 260px; list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: var(--fs-sm); color: var(--ink-2); }
.counts li { display: inline-flex; align-items: center; gap: 6px; }
.status-strip .head-actions { margin-left: auto; }
.review-card { container-type: inline-size; }
.review td { padding: 8px 6px; }
.review th { padding: 10px 6px; }
.review th:first-child, .review td:first-child { padding-left: 16px; }
.review th:last-child, .review td:last-child { padding-right: 12px; }
.review :deep(.select), .review .input { min-height: 36px; padding: 4px 8px; border-radius: var(--r-sm); }
.review .term :deep(.select) { width: auto; }
.review .code-input { width: 104px; text-transform: uppercase; }
.code-cell { vertical-align: middle; }
.outside-chip { display: inline-flex; margin-top: 4px; min-height: 22px; padding: 0 8px; font-size: var(--fs-xs); }
.review .num-input { width: 64px; }
.review td:nth-child(3) .input { min-width: 140px; }
.review tr.err td, .review tr.problems td { background: color-mix(in oklab, var(--bad) 7%, var(--surface)); }
.review tr.err td { border-bottom: 0; }
.review tr.problems td { padding-top: 0; font-size: var(--fs-sm); font-weight: 600; color: color-mix(in oklab, var(--bad) 85%, var(--ink)); }
.st { display: inline-flex; align-items: center; gap: 6px; font-size: var(--fs-sm); font-weight: 600; white-space: nowrap; }
.st.ok { color: color-mix(in oklab, var(--ok) 80%, var(--ink)); }
.st.bad { color: color-mix(in oklab, var(--bad) 85%, var(--ink)); }
.empty { padding: 32px 22px; text-align: center; }
@media (max-width: 900px) {
  .transcript-page .notes { grid-template-columns: 1fr; }
}
@container (max-width: 860px) {
  .review thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .review, .review tbody { display: block; }
  .review tr { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 12px; padding: 14px 16px; border-top: 1px solid var(--line); }
  .review tr.err, .review tr.problems { background: color-mix(in oklab, var(--bad) 7%, var(--surface)); }
  .review tr.problems { border-top: 0; padding-top: 0; display: block; }
  .review td { display: grid; gap: 4px; padding: 0 !important; border: 0; min-width: 0; background: none !important; }
  .review td[data-label]::before { content: attr(data-label); font-size: var(--fs-xs); font-weight: 600; color: var(--ink-3); }
  .review .term, .review td:nth-child(3) { grid-column: 1 / -1; }
  .review .term :deep(.select), .review .code-input, .review .num-input, .review td:nth-child(3) .input { width: 100%; min-width: 0; }
  .outside-chip { justify-self: start; }
  .review td.r { justify-self: end; align-self: end; }
}
</style>
