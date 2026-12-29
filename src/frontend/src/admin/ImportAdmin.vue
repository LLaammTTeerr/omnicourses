<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue';
import { useRoute } from 'vue-router';
import { newestOnly } from '../async-load.js';
import FileDrop from '../components/FileDrop.vue';
import LoadFailed from '../components/LoadFailed.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { vBusy } from '../components/busy.js';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { runThenFocus } from '../focus.js';
import { useToast } from '../shell/toast.js';
import {
  BYTES_PER_KIB,
  BYTES_PER_MIB,
  confirmCatalogImport,
  confirmLinkImport,
  IMPORT_FILE_TYPES,
  previewCatalogImport,
  previewLinkImport,
  type CatalogImportRow,
  type CohortRef,
  type ImportFileType,
  type ImportPreview,
  type ImportResult,
  type ImportRowError,
} from './api.js';
import { hasSampleRows, overLimit, readCsvFile, templateHref, templateName, type OverLimit } from './csv-file.js';
import { readFailure, type Failure } from './errors.js';
import { ADMIN_MESSAGES } from './messages.js';
import { describeProblem, wordedImportRowError } from './problem.js';
import ProblemNote from './ProblemNote.vue';
import SaveButton from './SaveButton.vue';
import { useAdminAccess } from './access.js';
import ScopeBar from './ScopeBar.vue';
import { askedScope, reloadProgramsOnGrantChange, useProgramPicker } from './store.js';
import { keepSelectionInCell } from './table.js';
import { stayWhileBusy, useWrites, type WriteOutcome } from './write.js';

const access = useAdminAccess();
const route = useRoute();
const toast = useToast();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.import);

const offered = computed(() => IMPORT_FILE_TYPES.filter((type) => access.holds(type === 'catalog_courses' ? 'catalog_maintainer' : 'program_admin')));
const asked = typeof route.query.type === 'string' ? route.query.type : null;
const type = ref<ImportFileType | null>(null);
watch(
  offered,
  (list) => {
    if (type.value && list.includes(type.value)) return;
    type.value = list.find((item) => item === asked) ?? list[0] ?? null;
  },
  { immediate: true },
);

const picker = useProgramPicker('the programs to import into', askedScope(route.query));
const { programList, programsStatus, loadPrograms, picked, program, cohort } = picker;
const heading = ref<HTMLHeadingElement | null>(null);
const retryPrograms = runThenFocus(loadPrograms, heading);
const retryPreview = runThenFocus(previewDraft, heading);
reloadProgramsOnGrantChange(picker);
watch(
  type,
  (now) => {
    if (now === 'group_links' && programsStatus.value === 'idle') void loadPrograms();
  },
  { immediate: true },
);


interface Target {
  type: ImportFileType;
  cohort: CohortRef | null;
}
const target = computed<Target | null>(() => {
  if (type.value === 'catalog_courses') return { type: 'catalog_courses', cohort: null };
  if (type.value === 'group_links' && program.value && cohort.value) return { type: 'group_links', cohort: { programId: program.value.id, curriculumId: cohort.value.id } };
  return null;
});
const targetKey = computed(() => (target.value ? `${target.value.type}:${target.value.cohort?.curriculumId ?? ''}` : ''));

const file = shallowRef<File | null>(null);
const FILE_INPUT_ID = 'import-file';
const draft = shallowRef<{ csv: string } | null>(null);
const wordFileProblem = shallowRef<(() => string) | null>(null);
const fileProblem = computed(() => wordFileProblem.value?.() ?? null);
const newestFile = newestOnly();

const size = (bytes: number) => (bytes < BYTES_PER_MIB ? `${Math.max(1, Math.round(bytes / BYTES_PER_KIB))} KB` : `${(bytes / BYTES_PER_MIB).toFixed(1)} MB`);

function overLimitText(over: OverLimit): string {
  switch (over.limit) {
    case 'bytes':
      return text.value.tooBig(size(over.bytes));
    case 'records':
      return text.value.tooMany(over.records);
    case 'allRecords':
      return text.value.tooManyInAll(over.records);
  }
}

async function choose(chosen: File | null): Promise<void> {
  const isNewestFile = newestFile.start();
  file.value = chosen;
  dropPreview();
  draft.value = null;
  wordFileProblem.value = null;
  notice.value = false;
  if (!chosen) return;
  const read = await readCsvFile(chosen);
  if (!isNewestFile()) return;
  if (!read.ok) {
    wordFileProblem.value = () => (read.reason === 'not_utf8' ? text.value.notUtf8 : text.value.unreadable);
    return;
  }
  const over = overLimit(read.text);
  if (over) {
    wordFileProblem.value = () => overLimitText(over);
    return;
  }
  if (hasSampleRows(read.text)) {
    wordFileProblem.value = () => text.value.sampleRows;
    return;
  }
  draft.value = { csv: read.text };
}

const preview = shallowRef<{ target: Target; csv: string; result: ImportPreview } | null>(null);
const previewing = ref(false);
const previewLost = ref(false);
const refusal = shallowRef<Exclude<Failure, { kind: 'no_answer' }> | null>(null);
const changed = ref(false);
const notice = ref(false);
const newest = newestOnly();

function dropPreview(): void {
  newest.drop();
  preview.value = null;
  previewing.value = false;
  previewLost.value = false;
  refusal.value = null;
  changed.value = false;
  writes.clear();
}
watch(targetKey, dropPreview);

const runPreview = (of: Target, csv: string): Promise<ImportPreview> =>
  of.cohort ? previewLinkImport(of.cohort, csv) : previewCatalogImport(csv);

async function show(of: Target, csv: string): Promise<'shown' | 'failed' | 'stale'> {
  const isNewest = newest.start();
  previewing.value = true;
  previewLost.value = false;
  refusal.value = null;
  try {
    const result = await runPreview(of, csv);
    if (!isNewest()) return 'stale';
    preview.value = { target: of, csv, result };
    return 'shown';
  } catch (e) {
    if (!isNewest()) return 'stale';
    preview.value = null;
    const failure = readFailure(e);
    if (failure.kind === 'signed_out') return 'failed';
    if (failure.kind === 'no_answer') {
      console.error('Previewing an import file failed:', e);
      previewLost.value = true;
    } else {
      refusal.value = failure;
      if (failure.kind === 'permission') void access.load({ fresh: true });
    }
    return 'failed';
  } finally {
    if (isNewest()) previewing.value = false;
  }
}

async function previewDraft(): Promise<void> {
  const [of, read] = [target.value, draft.value];
  if (!of || !read || previewing.value || writes.busy.value) return;
  dropPreview();
  notice.value = false;
  await show(of, read.csv);
}

const refusalView = computed(() => (refusal.value && refusal.value.kind !== 'file' ? describeProblem({ outcome: 'refused', failure: refusal.value }, m.value) : null));
const errors = computed<ImportRowError[]>(() => (refusal.value?.kind === 'file' ? refusal.value.errors : (preview.value?.result.errors ?? [])));
const errorTexts = computed(() => errors.value.map((error) => wordedImportRowError(error, m.value)));

const writes = useWrites();
let landedPreview: { target: Target; csv: string; result: ImportPreview } | null = null;

stayWhileBusy(() => writes.busy.value || previewing.value);

const changes = computed(() => (preview.value ? preview.value.result.summary.inserts + preview.value.result.summary.updates : 0));
const confirmable = computed(() => !!preview.value?.result.reviewVersion && preview.value.result.errors.length === 0 && changes.value > 0);

async function finishDraft(): Promise<void> {
  dropPreview();
  draft.value = null;
  file.value = null;
  await nextTick();
  document.getElementById(FILE_INPUT_ID)?.focus();
}

async function confirm(): Promise<void> {
  const shown = preview.value;
  const version = shown?.result.reviewVersion;
  if (!shown || !version || !confirmable.value || writes.busy.value) return;
  const { target: of, csv } = shown;
  notice.value = false;
  changed.value = false;
  landedPreview = null;
  const result = await writes.send(
    () => (of.cohort ? confirmLinkImport(of.cohort, csv, version) : confirmCatalogImport(csv, version)),
    async () => {
      const fresh = await runPreview(of, csv);
      landedPreview = { target: of, csv, result: fresh };
      return fresh.errors.length === 0 && fresh.summary.inserts + fresh.summary.updates === 0;
    },
  );
  if (result.outcome === 'refused' && result.failure.kind === 'review_changed') await previewAgain(of, csv);
  else await settle(result);
}

async function previewAgain(of: Target, csv: string): Promise<void> {
  const refused = writes.problem.value;
  writes.clear();
  const shown = await show(of, csv);
  if (shown === 'shown') changed.value = true;
  else if (shown === 'failed') writes.problem.value = refused;
}

async function settle(result: WriteOutcome<ImportResult>): Promise<void> {
  if (result.outcome === 'saved') {
    const { inserts, updates } = result.value.summary;
    toast.show(text.value.saved(inserts, updates));
    await finishDraft();
  } else if (result.outcome === 'confirmed') {
    await finishDraft();
    notice.value = true;
  } else if (result.outcome === 'not_applied' && landedPreview) preview.value = landedPreview;
}

async function recheck(): Promise<void> {
  const result = await writes.recheck();
  if (result) await settle(result);
}

async function cancel(): Promise<void> {
  if (writes.busy.value) return;
  const had = draft.value !== null;
  await finishDraft();
  wordFileProblem.value = null;
  notice.value = false;
  if (had) toast.show(text.value.cancelled);
}

const confirmProblem = computed(() => describeProblem(writes.problem.value, m.value));

const catalogRows = computed(() => (preview.value?.result.fileType === 'catalog_courses' ? preview.value.result.rows : []));
const linkRows = computed(() => (preview.value?.result.fileType === 'group_links' ? preview.value.result.rows : []));
const affected = computed(() => (preview.value?.result.fileType === 'catalog_courses' ? preview.value.result.affectedCurricula : []));
const blank = (value: unknown) => (value === null || value === undefined || value === '' ? m.value.catalog.blank : String(value));
const changesOf = (row: CatalogImportRow) =>
  row.changedFields.map((field) =>
    text.value.change((m.value.catalog.fields as Record<string, string>)[field] ?? field, blank(row.current?.[field]), blank(row[field])),
  );
const chip = { insert: 'soft', update: 'soft', no_op: '' } as const;

function pickProgram(programId: string): void {
  if (writes.busy.value) return;
  picked.value = { programId, curriculumId: null };
}
function pickCohort(curriculumId: string): void {
  if (writes.busy.value) return;
  if (program.value) picked.value = { programId: program.value.id, curriculumId };
}
</script>

<template>
  <section class="admin-section" aria-labelledby="import-admin-title">
    <div v-if="offered.length > 1 || type === 'group_links'" class="import-scope">
      <template v-if="type === 'group_links'">
        <Skeleton v-if="programsStatus === 'loading'" shape="block" height="64px" width="460px" />
        <LoadFailed v-else-if="programsStatus === 'failed'" :text="text.programsFailed" data-test="import-programs-failed" @retry="retryPrograms" />
        <p v-else-if="!program" class="callout" role="status" data-test="import-no-programs"><Icon name="info" /><span>{{ text.noPrograms }}</span></p>
        <template v-else>
          <ScopeBar role="group" :aria-label="text.target" :programs="programList ?? []" :program="program" :cohort="cohort" :with-cohort="program.curricula.length > 0" :disabled="writes.busy.value" test-prefix="import" @pick-program="pickProgram" @pick-cohort="pickCohort" />
          <p v-if="program.curricula.length === 0" class="callout" role="status" data-test="import-no-cohort"><Icon name="info" /><span>{{ text.noCohort }}</span></p>
        </template>
      </template>
      <fieldset v-if="offered.length > 1" class="field admin-choices import-types" :disabled="writes.busy.value">
        <legend>{{ text.typeLegend }}</legend>
        <div class="import-type-row">
          <label v-for="option in offered" :key="option" class="radio import-type">
            <input v-model="type" type="radio" name="import-type" :value="option" :data-test="`import-type-${option}`" />{{ text.types[option] }}
          </label>
        </div>
      </fieldset>
    </div>

    <div class="card flush">
      <div class="card-head">
        <h2 id="import-admin-title" ref="heading" tabindex="-1">{{ text.heading }}</h2>
        <a v-if="type" class="btn sm" :href="templateHref(type)" :download="templateName(type)" data-test="import-template"><Icon name="download" size="sm" />{{ text.downloadTemplate }}</a>
      </div>
      <div class="admin-tools import-tools">
        <form v-if="type" class="import-file" novalidate @submit.prevent="previewDraft">
          <FileDrop
            :id="FILE_INPUT_ID"
            :model-value="file"
            :label="text.file"
            accept=".csv,text/csv"
            :disabled="writes.busy.value"
            data-test="import-file"
            :aria-invalid="fileProblem ? 'true' : undefined"
            :aria-describedby="fileProblem ? 'import-file-problem' : undefined"
            @update:model-value="choose"
            @reject="wordFileProblem = () => text.notCsv"
          />
          <p v-if="fileProblem" id="import-file-problem" class="callout bad" role="alert" data-test="import-file-problem"><Icon name="alert" /><span>{{ fileProblem }}</span></p>
          <button class="btn primary" type="submit" :disabled="!draft || !target" v-busy="previewing || writes.busy.value" data-test="import-preview"><Icon :name="previewing ? 'refresh' : 'eye'" size="sm" :class="{ spin: previewing }" />{{ text.preview }}</button>
        </form>

        <StatusRegion>
          <p v-if="notice" class="callout ok" data-test="admin-notice"><Icon name="check" /><span>{{ m.problem.confirmed }}</span></p>
        </StatusRegion>
        <LoadFailed v-if="previewLost" :text="text.previewFailed" data-test="import-preview-failed" @retry="retryPreview" />
        <ProblemNote :problem="refusalView" />
        <ProblemNote v-if="!preview && !errors.length" :problem="confirmProblem" />
      </div>

      <section v-if="preview || errors.length" class="import-preview" aria-labelledby="import-preview-title" data-test="import-result">
        <h3 id="import-preview-title">{{ text.previewTitle }}</h3>
        <p v-if="changed" class="callout warn" role="alert" data-test="import-changed"><Icon name="alert" /><span>{{ text.reviewChanged }}</span></p>
        <p v-if="preview" class="import-summary" data-test="import-summary">{{ text.summary(preview.result.summary.inserts, preview.result.summary.updates, preview.result.summary.noOps) }}</p>

        <div v-if="errors.length" class="import-errors" data-test="import-errors">
          <p class="callout bad" role="alert"><Icon name="alert" /><span>{{ refusal?.kind === 'file' ? m.problem.file : text.errorsTitle(errors.length) }}</span></p>
          <div class="table-wrap long table-panel">
            <table class="panel-table admin-cards import-faults" @pointerdown="keepSelectionInCell">
              <thead>
                <tr>
                  <th scope="col" class="record">{{ text.errorColumns.record }}</th>
                  <th scope="col" class="fault-field">{{ text.errorColumns.field }}</th>
                  <th scope="col">{{ text.errorColumns.message }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(error, i) in errors" :key="i" data-test="import-error" :data-record="error.record" :data-field="error.field ?? ''">
                  <th scope="row">{{ text.errorColumns.record }} {{ error.record }}</th>
                  <td data-own-selection :data-label="text.errorColumns.field" :class="{ mono: error.field }">{{ error.field ?? text.wholeRecord }}</td>
                  <td class="wide" :lang="errorTexts[i] === null ? 'en' : undefined" :data-label="text.errorColumns.message" data-test="import-error-message">{{ errorTexts[i] ?? error.message }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <template v-if="preview && preview.result.rows.length">
          <h4>{{ text.rowsTitle(preview.result.rows.length) }}</h4>
          <div class="table-wrap long table-panel">
            <table v-if="catalogRows.length" class="panel-table admin-cards import-rows" @pointerdown="keepSelectionInCell">
              <thead>
                <tr>
                  <th scope="col" class="record">{{ text.columns.record }}</th>
                  <th scope="col" class="change">{{ text.columns.action }}</th>
                  <th scope="col" class="course">{{ text.columns.code }}</th>
                  <th scope="col">{{ text.columns.name }}</th>
                  <th scope="col" class="num num-cell">{{ text.columns.credits }}</th>
                  <th scope="col">{{ text.columns.changes }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in catalogRows" :key="row.record" data-test="import-row" :data-record="row.record" :data-action="row.action">
                  <th scope="row">{{ text.columns.record }} {{ row.record }}</th>
                  <td data-own-selection :data-label="text.columns.action"><span class="chip" :class="chip[row.action]">{{ text.actions[row.action] }}</span></td>
                  <td data-own-selection :data-label="text.columns.code"><span class="code">{{ row.code }}</span></td>
                  <td data-own-selection class="wide" :data-label="text.columns.name">{{ row.nameVi }}</td>
                  <td data-own-selection class="num" :data-label="text.columns.credits">{{ row.credits }}</td>
                  <td data-own-selection class="wide" :data-label="text.columns.changes">
                    <ul v-if="row.action === 'update'" class="import-changes">
                      <li v-for="item in changesOf(row)" :key="item">{{ item }}</li>
                    </ul>
                  </td>
                </tr>
              </tbody>
            </table>
            <table v-else class="panel-table admin-cards import-rows" @pointerdown="keepSelectionInCell">
              <thead>
                <tr>
                  <th scope="col" class="record">{{ text.columns.record }}</th>
                  <th scope="col" class="change">{{ text.columns.action }}</th>
                  <th scope="col">{{ text.columns.group }}</th>
                  <th scope="col" class="course">{{ text.columns.course }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in linkRows" :key="row.record" data-test="import-row" :data-record="row.record" :data-action="row.action">
                  <th scope="row">{{ text.columns.record }} {{ row.record }}</th>
                  <td data-own-selection :data-label="text.columns.action"><span class="chip" :class="chip[row.action]">{{ text.actions[row.action] }}</span></td>
                  <td data-own-selection class="wide" :data-label="text.columns.group">{{ row.requirementGroupName }}</td>
                  <td data-own-selection :data-label="text.columns.course"><span class="code">{{ row.courseCode }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <div v-if="affected.length" class="callout warn import-affected" data-test="import-affected">
          <Icon name="alert" />
          <div>
            <b id="import-affected-title">{{ text.affectedTitle(affected.length) }}</b>
            <ul aria-labelledby="import-affected-title">
              <li v-for="item in affected" :key="item.curriculumId" data-test="import-affected-curriculum" :data-curriculum="item.curriculumCode">
                {{ m.catalog.affected(item.programCode, item.cohortYear, item.curriculumCode) }}
              </li>
            </ul>
          </div>
        </div>

        <p v-if="preview && preview.result.errors.length === 0 && changes === 0" class="callout" role="status" data-test="import-nothing"><Icon name="info" /><span>{{ text.nothingToSave }}</span></p>
        <ProblemNote :problem="confirmProblem" @reload="recheck" />
        <div class="acts import-acts">
          <button class="btn" type="button" v-busy="writes.busy.value" data-test="import-cancel" @click="cancel">{{ text.cancel }}</button>
          <SaveButton type="button" :busy="writes.busy.value" :disabled="!confirmable || previewing || confirmProblem?.reload" :label="text.confirm" data-test="import-confirm" @click="confirm" />
        </div>
      </section>
    </div>
  </section>
</template>

<style scoped>
.import-tools { gap: 14px; }
.import-scope { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.import-types { order: -1; }
.import-types legend { font-weight: 600; font-size: var(--fs-md); }
.import-type-row { display: flex; flex-wrap: wrap; gap: 8px 22px; }
.import-file { display: grid; gap: 8px; justify-items: start; }
.import-file > :first-child, .import-file > .callout { justify-self: stretch; }
.import-preview { border-top: 1px solid var(--line); padding: 18px var(--inset) var(--inset); display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.import-preview h3 { font-size: var(--fs-lg); }
.import-preview h4 { font-size: var(--fs-md); font-weight: 600; margin: 0; }
.import-preview .record { width: 104px; }
.import-preview .change { width: 148px; }
.import-preview .course { width: 116px; }
.import-preview .fault-field { width: 160px; }
.import-summary { font-weight: 600; }
.import-errors { display: grid; gap: 8px; }
.import-changes { margin: 0; padding-left: 16px; font-size: var(--fs-sm); }
.import-affected > div { display: grid; gap: 4px; min-width: 0; }
.import-affected ul { margin: 0; padding-left: 18px; font-size: var(--fs-md); }
.import-rows .chip { max-width: 100%; white-space: normal; overflow-wrap: anywhere; }
.import-acts { display: flex; justify-content: flex-end; gap: 10px; flex-wrap: wrap; }
</style>
