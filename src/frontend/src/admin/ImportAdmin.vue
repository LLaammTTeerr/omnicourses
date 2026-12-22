<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue';
import { useRoute } from 'vue-router';
import { newestOnly } from '../async-load.js';
import SelectMenu from '../components/SelectMenu.vue';
import StatusRegion from '../components/StatusRegion.vue';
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
  type ImportRowError,
} from './api.js';
import { hasSampleRows, headerLine, overLimit, readCsvFile, templateHref, templateName, utf8Bytes, type OverLimit } from './csv-file.js';
import { readFailure, type Failure } from './errors.js';
import { ADMIN_MESSAGES } from './messages.js';
import { describeProblem, wordedImportRowError } from './problem.js';
import ProblemNote from './ProblemNote.vue';
import { useAdminAccess } from './access.js';
import { reloadProgramsOnGrantChange, useProgramPicker } from './store.js';
import { stayWhileBusy, useWrites } from './write.js';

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

const picker = useProgramPicker('the programs to import into', {
  programId: typeof route.query.program === 'string' ? route.query.program : null,
  curriculumId: typeof route.query.cohort === 'string' ? route.query.cohort : null,
});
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

const fileInput = ref<HTMLInputElement | null>(null);
const draft = shallowRef<{ name: string; bytes: number; csv: string } | null>(null);
const wordFileProblem = shallowRef<(() => string) | null>(null);
const fileProblem = computed(() => wordFileProblem.value?.() ?? null);
const newestFile = newestOnly();

const size = (bytes: number) => (bytes < BYTES_PER_MIB ? `${Math.max(1, Math.round(bytes / BYTES_PER_KIB))} KiB` : `${(bytes / BYTES_PER_MIB).toFixed(1)} MiB`);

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

async function choose(): Promise<void> {
  const isNewestFile = newestFile.start();
  const file = fileInput.value?.files?.[0];
  dropPreview();
  draft.value = null;
  wordFileProblem.value = null;
  notice.value = false;
  if (!file) return;
  const read = await readCsvFile(file);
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
  draft.value = { name: file.name, bytes: utf8Bytes(read.text), csv: read.text };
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
  const [of, file] = [target.value, draft.value];
  if (!of || !file || previewing.value || writes.busy.value) return;
  dropPreview();
  notice.value = false;
  await show(of, file.csv);
}

const refusalView = computed(() => (refusal.value && refusal.value.kind !== 'file' ? describeProblem({ outcome: 'refused', failure: refusal.value }, m.value) : null));
const errors = computed<ImportRowError[]>(() => (refusal.value?.kind === 'file' ? refusal.value.errors : (preview.value?.result.errors ?? [])));
const errorTexts = computed(() => errors.value.map((error) => wordedImportRowError(error, m.value)));

const writes = useWrites();
let landedPreview: { target: Target; csv: string; result: ImportPreview } | null = null;
let sent: { target: Target; csv: string } | null = null;

stayWhileBusy(() => writes.busy.value || previewing.value);

const changes = computed(() => (preview.value ? preview.value.result.summary.inserts + preview.value.result.summary.updates : 0));
const confirmable = computed(() => !!preview.value?.result.reviewVersion && preview.value.result.errors.length === 0 && changes.value > 0);

async function finishDraft(): Promise<void> {
  dropPreview();
  draft.value = null;
  if (fileInput.value) fileInput.value.value = '';
  await nextTick();
  fileInput.value?.focus();
}

async function confirm(): Promise<void> {
  const shown = preview.value;
  const version = shown?.result.reviewVersion;
  if (!shown || !version || !confirmable.value || writes.busy.value) return;
  const { target: of, csv } = shown;
  notice.value = false;
  changed.value = false;
  landedPreview = null;
  sent = { target: of, csv };
  const result = await writes.send(
    () => (of.cohort ? confirmLinkImport(of.cohort, csv, version) : confirmCatalogImport(csv, version)),
    async () => {
      const fresh = await runPreview(of, csv);
      landedPreview = { target: of, csv, result: fresh };
      return fresh.errors.length === 0 && fresh.summary.inserts + fresh.summary.updates === 0;
    },
  );
  await settle(result.outcome, result.outcome === 'saved' ? result.value.summary : null, result.outcome === 'refused' ? result.failure : null);
}

async function settle(outcome: string, summary: { inserts: number; updates: number } | null, failure: Failure | null): Promise<void> {
  if (outcome === 'saved' && summary) {
    toast.show(text.value.saved(summary.inserts, summary.updates));
    await finishDraft();
    return;
  }
  if (outcome === 'confirmed') {
    await finishDraft();
    notice.value = true;
    return;
  }
  if (outcome === 'not_applied' && landedPreview) preview.value = landedPreview;
  if (failure?.kind === 'review_changed' && sent) {
    const { target: of, csv } = sent;
    const refused = writes.problem.value;
    writes.clear();
    const shown = await show(of, csv);
    if (shown === 'shown') changed.value = true;
    else if (shown === 'failed') writes.problem.value = refused;
  }
}

async function recheck(): Promise<void> {
  const result = await writes.recheck();
  if (result) await settle(result.outcome, null, result.outcome === 'refused' ? result.failure : null);
}

async function cancel(): Promise<void> {
  if (writes.busy.value) return;
  const had = draft.value !== null;
  await finishDraft();
  wordFileProblem.value = null;
  notice.value = false;
  if (had) toast.show(text.value.cancelled);
}

const confirmProblem = computed(() => (writes.problem.value ? describeProblem(writes.problem.value, m.value) : null));

const header = computed(() => (type.value ? headerLine(type.value) : ''));
const headerBox = ref<HTMLInputElement | null>(null);
async function copyHeader(): Promise<void> {
  try {
    await navigator.clipboard.writeText(header.value);
    toast.show(text.value.headerCopied);
  } catch (e) {
    console.error('Copying the header failed:', e);
    headerBox.value?.select();
    toast.show(text.value.headerNotCopied);
  }
}

const catalogRows = computed(() => (preview.value?.result.fileType === 'catalog_courses' ? preview.value.result.rows : []));
const linkRows = computed(() => (preview.value?.result.fileType === 'group_links' ? preview.value.result.rows : []));
const affected = computed(() => (preview.value?.result.fileType === 'catalog_courses' ? preview.value.result.affectedCurricula : []));
const blank = (value: unknown) => (value === null || value === undefined || value === '' ? m.value.catalog.blank : String(value));
const changesOf = (row: CatalogImportRow) =>
  row.changedFields.map((field) =>
    text.value.change((m.value.catalog.fields as Record<string, string>)[field] ?? field, blank(row.current?.[field]), blank(row[field])),
  );
const chip = { insert: 'ok', update: 'warn', no_op: '' } as const;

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
    <div class="card flush">
      <div class="card-head">
        <h2 id="import-admin-title" ref="heading" tabindex="-1">{{ text.heading }}</h2>
      </div>
      <div class="admin-tools import-tools">
        <p class="small t2">{{ text.lead }}</p>

        <fieldset class="field admin-choices" :disabled="writes.busy.value">
          <legend>{{ text.typeLegend }}</legend>
          <label v-for="option in offered" :key="option" class="check import-type">
            <input v-model="type" type="radio" name="import-type" :value="option" :data-test="`import-type-${option}`" :aria-describedby="`import-type-${option}-hint`" />
            <span>
              {{ text.types[option] }}
              <span :id="`import-type-${option}-hint`" class="small t2 import-type-hint">{{ text.typeHints[option] }}</span>
            </span>
          </label>
        </fieldset>

        <template v-if="type === 'group_links'">
          <p v-if="programsStatus === 'loading'" class="t3" role="status">{{ m.loading }}</p>
          <p v-else-if="programsStatus === 'failed'" class="callout bad" role="alert" data-test="import-programs-failed">
            <Icon name="alert" /><span>{{ text.programsFailed }} <button class="btn sm" type="button" @click="retryPrograms">{{ m.retry }}</button></span>
          </p>
          <p v-else-if="!program" class="callout" role="status" data-test="import-no-programs"><Icon name="info" /><span>{{ text.noPrograms }}</span></p>
          <div v-else class="import-target" role="group" :aria-label="text.target">
            <div class="field">
              <span class="label">{{ m.curriculum.program }}</span>
              <SelectMenu :model-value="program.id" :aria-label="m.curriculum.program" :options="(programList ?? []).map((item) => ({ value: item.id, label: `${item.code} · ${item.nameVi}` }))" :disabled="writes.busy.value" data-test="import-program" @update:model-value="pickProgram" />
            </div>
            <div v-if="program.curricula.length" class="field">
              <span class="label">{{ m.curriculum.cohort }}</span>
              <SelectMenu :model-value="cohort?.id" :aria-label="m.curriculum.cohort" :options="program.curricula.map((item) => ({ value: item.id, label: m.curriculum.cohortOption(item.cohortYear) }))" :disabled="writes.busy.value" data-test="import-cohort" @update:model-value="pickCohort" />
            </div>
            <p v-else class="callout" role="status" data-test="import-no-cohort"><Icon name="info" /><span>{{ text.noCohort }}</span></p>
          </div>
        </template>

        <div v-if="type" class="field">
          <a class="btn primary import-template" :href="templateHref(type)" :download="templateName(type)" data-test="import-template">{{ text.downloadTemplate }}</a>
          <label for="import-header">{{ text.template }}</label>
          <div class="import-header">
            <input id="import-header" ref="headerBox" class="input mono" readonly :value="header" aria-describedby="import-header-hint" data-test="import-header" />
            <button class="btn sm" type="button" data-test="import-copy-header" @click="copyHeader"><Icon name="copy" size="sm" />{{ text.copyHeader }}</button>
          </div>
          <p id="import-header-hint" class="hint">{{ text.templateHint }}</p>
        </div>

        <form v-if="type" class="link-form import-file" novalidate @submit.prevent="previewDraft">
          <div class="field">
            <label for="import-file">{{ text.file }}</label>
            <input
              id="import-file"
              ref="fileInput"
              class="input"
              type="file"
              accept=".csv,text/csv"
              :disabled="writes.busy.value"
              data-test="import-file"
              :aria-invalid="fileProblem ? 'true' : undefined"
              :aria-describedby="fileProblem ? 'import-file-hint import-file-problem' : 'import-file-hint'"
              @change="choose"
            />
          </div>
          <button class="btn primary" type="submit" :disabled="!draft || !target || previewing || writes.busy.value" data-test="import-preview">
            <Icon name="search" size="sm" />{{ previewing ? text.previewing : text.preview }}
          </button>
        </form>
        <p v-if="type" id="import-file-hint" class="hint">{{ text.fileHint }}</p>
        <StatusRegion>
          <p v-if="draft" class="small t2" data-test="import-file-read">{{ text.fileChosen(draft.name, size(draft.bytes)) }}</p>
        </StatusRegion>
        <p v-if="fileProblem" id="import-file-problem" class="callout bad" role="alert" data-test="import-file-problem"><Icon name="alert" /><span>{{ fileProblem }}</span></p>

        <StatusRegion>
          <p v-if="notice" class="callout ok" data-test="admin-notice"><Icon name="check" /><span>{{ m.problem.confirmed }}</span></p>
        </StatusRegion>
        <p v-if="previewLost" class="callout bad" role="alert" data-test="import-preview-failed">
          <Icon name="alert" /><span>{{ text.previewFailed }} <button class="btn sm" type="button" @click="retryPreview">{{ m.retry }}</button></span>
        </p>
        <ProblemNote :problem="refusalView" />
        <ProblemNote v-if="!preview && !errors.length" :problem="confirmProblem" />
      </div>

      <section v-if="preview || errors.length" class="import-preview" aria-labelledby="import-preview-title" data-test="import-result">
        <h3 id="import-preview-title">{{ text.previewTitle }}</h3>
        <p v-if="changed" class="callout warn" role="alert" data-test="import-changed"><Icon name="alert" /><span>{{ text.reviewChanged }}</span></p>
        <p v-if="preview" class="import-summary" data-test="import-summary">{{ text.summary(preview.result.summary.inserts, preview.result.summary.updates, preview.result.summary.noOps) }}</p>

        <div v-if="errors.length" class="import-errors" data-test="import-errors">
          <p class="callout bad" role="alert"><Icon name="alert" /><span>{{ refusal?.kind === 'file' ? m.problem.file : text.errorsTitle(errors.length) }}</span></p>
          <p class="small t3">{{ text.errorsNote }}</p>
          <div class="table-wrap">
            <table class="table admin-cards">
              <thead>
                <tr>
                  <th scope="col">{{ text.errorColumns.record }}</th>
                  <th scope="col">{{ text.errorColumns.field }}</th>
                  <th scope="col">{{ text.errorColumns.message }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(error, i) in errors" :key="i" data-test="import-error" :data-record="error.record" :data-field="error.field ?? ''">
                  <th scope="row">{{ text.errorColumns.record }} {{ error.record }}</th>
                  <td :data-label="text.errorColumns.field" :class="{ mono: error.field }">{{ error.field ?? text.wholeRecord }}</td>
                  <td class="wide" :lang="errorTexts[i] === null ? 'en' : undefined" :data-label="text.errorColumns.message" data-test="import-error-message">{{ errorTexts[i] ?? error.message }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <template v-if="preview && preview.result.rows.length">
          <h4>{{ text.rowsTitle(preview.result.rows.length) }}</h4>
          <div class="table-wrap">
            <table v-if="catalogRows.length" class="table admin-cards import-rows">
              <thead>
                <tr>
                  <th scope="col">{{ text.columns.record }}</th>
                  <th scope="col">{{ text.columns.action }}</th>
                  <th scope="col">{{ text.columns.code }}</th>
                  <th scope="col">{{ text.columns.name }}</th>
                  <th scope="col" class="r">{{ text.columns.credits }}</th>
                  <th scope="col">{{ text.columns.changes }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in catalogRows" :key="row.record" data-test="import-row" :data-record="row.record" :data-action="row.action">
                  <th scope="row">{{ text.columns.record }} {{ row.record }}</th>
                  <td :data-label="text.columns.action"><span class="chip" :class="chip[row.action]">{{ text.actions[row.action] }}</span></td>
                  <td :data-label="text.columns.code"><span class="code">{{ row.code }}</span></td>
                  <td class="wide" :data-label="text.columns.name">{{ row.nameVi }}</td>
                  <td class="r" :data-label="text.columns.credits">{{ row.credits }}</td>
                  <td class="wide" :data-label="text.columns.changes">
                    <ul v-if="row.action === 'update'" class="import-changes">
                      <li v-for="item in changesOf(row)" :key="item">{{ item }}</li>
                    </ul>
                  </td>
                </tr>
              </tbody>
            </table>
            <table v-else class="table admin-cards import-rows">
              <thead>
                <tr>
                  <th scope="col">{{ text.columns.record }}</th>
                  <th scope="col">{{ text.columns.action }}</th>
                  <th scope="col">{{ text.columns.group }}</th>
                  <th scope="col">{{ text.columns.course }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in linkRows" :key="row.record" data-test="import-row" :data-record="row.record" :data-action="row.action">
                  <th scope="row">{{ text.columns.record }} {{ row.record }}</th>
                  <td :data-label="text.columns.action"><span class="chip" :class="chip[row.action]">{{ text.actions[row.action] }}</span></td>
                  <td class="wide" :data-label="text.columns.group">{{ row.requirementGroupName }}</td>
                  <td :data-label="text.columns.course"><span class="code">{{ row.courseCode }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <div v-if="affected.length" class="callout warn import-affected" data-test="import-affected">
          <Icon name="alert" />
          <div>
            <b id="import-affected-title">{{ text.affectedTitle(affected.length) }}</b>
            <p class="small">{{ text.affectedLead }}</p>
            <ul aria-labelledby="import-affected-title">
              <li v-for="item in affected" :key="item.curriculumId" data-test="import-affected-curriculum" :data-curriculum="item.curriculumCode">
                {{ m.catalog.affected(item.programCode, item.cohortYear, item.curriculumCode) }}
              </li>
            </ul>
          </div>
        </div>

        <p v-if="preview && preview.result.errors.length === 0 && changes === 0" class="callout" role="status" data-test="import-nothing"><Icon name="info" /><span>{{ text.nothingToSave }}</span></p>
        <p v-if="confirmable" class="small t2">{{ text.confirmLead }}</p>
        <ProblemNote :problem="confirmProblem" @reload="recheck" />
        <div class="acts import-acts">
          <button class="btn" type="button" :disabled="writes.busy.value" data-test="import-cancel" @click="cancel">{{ text.cancel }}</button>
          <button class="btn primary" type="button" :disabled="!confirmable || writes.busy.value || previewing || confirmProblem?.reload" data-test="import-confirm" @click="confirm">
            {{ writes.busy.value ? m.saving : text.confirm }}
          </button>
        </div>
      </section>
    </div>
  </section>
</template>

<style scoped>
.import-tools { gap: 14px; }
.import-type { display: flex; gap: 10px; align-items: flex-start; }
.import-type input { margin-top: 4px; }
.import-type-hint { display: block; max-width: 70ch; }
.import-target { display: flex; flex-wrap: wrap; gap: 14px; }
.import-target .field { min-width: 180px; }
.import-template { justify-self: start; }
.import-header { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.import-header .input { flex: 1 1 320px; min-width: 0; }
.link-form.import-file .field { flex: 1 1 320px; }
.import-preview { border-top: 1px solid var(--edge); padding: 18px 22px 22px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.import-preview h3 { font-size: 17px; }
.import-preview h4 { font-size: 14px; font-weight: 650; margin: 0; }
.import-preview .table-wrap { border: 1px solid var(--edge); border-radius: 12px; }
.import-summary { font-weight: 650; }
.import-errors { display: grid; gap: 8px; }
.import-rows td.wide, .import-errors td.wide { overflow-wrap: anywhere; min-width: 140px; }
.import-changes { margin: 0; padding-left: 16px; font-size: 13px; }
.import-affected > div { display: grid; gap: 4px; min-width: 0; }
.import-affected ul { margin: 0; padding-left: 18px; font-size: 14px; }
.import-rows .chip { max-width: 100%; white-space: normal; overflow-wrap: anywhere; }
.import-acts { display: flex; justify-content: flex-end; gap: 10px; flex-wrap: wrap; }
@media (max-width: 620px) {
  .import-preview { padding: 16px; }
}
</style>
