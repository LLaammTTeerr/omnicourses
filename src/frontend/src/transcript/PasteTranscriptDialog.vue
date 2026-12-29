<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import CountUp from '../components/CountUp.vue';
import ModalDialog from '../components/ModalDialog.vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { TRANSCRIPT_MESSAGES } from './messages.js';
import { parseTranscriptPaste, type PastedRow } from './paste.js';
import { MAX_ROWS } from './rows.js';

const EMPTY_ROWS = 6;
const READ_ROWS = 4;

const props = defineProps<{ open: boolean; currentCount: number }>();
const emit = defineEmits<{ close: []; append: [rows: PastedRow[]]; replace: [rows: PastedRow[]] }>();

const m = useMessages(TRANSCRIPT_MESSAGES);
const raw = ref('');

watch(
  () => props.open,
  (open) => {
    if (open) raw.value = '';
  },
);

const hasInput = computed(() => raw.value.trim().length > 0);
const parsed = computed(() => parseTranscriptPaste(raw.value));
const clean = computed(() => parsed.value.rows.length > 0 && parsed.value.errors.length === 0);
const overReplaceLimit = computed(() => parsed.value.rows.length > MAX_ROWS);
const overAppendLimit = computed(() => props.currentCount + parsed.value.rows.length > MAX_ROWS);
const canReplace = computed(() => clean.value && !overReplaceLimit.value);
const canAppend = computed(() => clean.value && !overAppendLimit.value);
</script>

<template>
  <ModalDialog
    class="paste-dialog"
    :open="open"
    labelledby="paste-transcript-title"
    :title="m.pasteTitle"
    :dirty="hasInput"
    data-test="paste-dialog"
    @close="emit('close')"
  >
    <div class="field">
      <label for="paste-transcript-input">{{ m.pasteLabel }}</label>
      <textarea
        id="paste-transcript-input"
        v-model="raw"
        :class="['input', 'mono', 'paste-area', { read: clean }]"
        :rows="clean ? READ_ROWS : EMPTY_ROWS"
        :placeholder="m.pastePlaceholder"
        :aria-describedby="parsed.rows.length ? undefined : 'paste-transcript-hint'"
        spellcheck="false"
        autofocus
        data-test="paste-input"
      />
      <p v-if="parsed.rows.length === 0" id="paste-transcript-hint" class="hint">{{ m.pasteHint }}</p>
    </div>

    <div v-if="hasInput" class="preview-block">
      <div class="preview-summary" role="status" data-test="paste-summary">
        <b v-if="parsed.rows.length > 0">{{ `${m.pasteFound} ` }}<CountUp :value="parsed.rows.length" />{{ ` ${m.courses(parsed.rows.length)}` }}</b>
        <span v-if="parsed.errors.length > 0" class="chip bad">{{ m.pasteErrorCount(parsed.errors.length) }}</span>
      </div>

      <div
        v-if="parsed.errors.length > 0"
        class="callout bad small error-box"
        role="alert"
        tabindex="0"
        aria-labelledby="paste-errors-title"
        data-test="paste-errors"
      >
        <Icon name="alert" size="sm" />
        <div class="error-content">
          <b id="paste-errors-title">{{ m.pasteFixFirst }}</b>
          <ul class="error-list">
            <li v-for="err in parsed.errors" :key="err.line" data-test="paste-error">
              <b>{{ m.pasteLineError(err.line, m.pasteReasons[err.reason]) }}</b><br /><code class="mono">{{ err.text }}</code>
            </li>
          </ul>
        </div>
      </div>

      <p v-if="clean && (overReplaceLimit || overAppendLimit)" class="callout warn small" role="alert" data-test="paste-limit">
        <Icon name="alert" size="sm" /><span>{{ m.pasteOverLimit }}</span>
      </p>

      <div
        v-if="parsed.rows.length > 0"
        class="table-panel preview-table-wrap"
        role="region"
        tabindex="0"
        :aria-label="m.pastePreviewLabel"
        data-test="paste-preview"
      >
        <table class="panel-table">
          <thead>
            <tr>
              <th scope="col" class="code-cell">{{ m.columns.courseCode }}</th>
              <th scope="col">{{ m.columns.courseName }}</th>
              <th scope="col" class="num num-cell">{{ m.columns.credits }}</th>
              <th scope="col" class="result-cell">{{ m.columns.result }}</th>
              <th scope="col" class="num grade-cell">{{ m.gradeHead }}</th>
              <th scope="col" class="term-cell">{{ m.columns.term }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in parsed.rows" :key="i" data-test="paste-preview-row">
              <td class="code-cell">{{ row.courseCode }}</td>
              <td>{{ row.courseName }}</td>
              <td class="num">{{ row.credits }}</td>
              <td class="result-cell">{{ m.results[row.result] }}</td>
              <td class="num"><b v-if="row.result === 'graded'">{{ row.grade }}</b><span v-else class="t3"><span aria-hidden="true">–</span><span class="sr-only">{{ m.noGrade }}</span></span></td>
              <td class="term-cell">{{ m.term(row.year, row.number) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="acts">
      <button class="btn" type="button" data-test="paste-cancel" @click="emit('close')">{{ m.pasteCancel }}</button>
      <button v-if="currentCount > 0" class="btn" type="button" data-test="paste-replace" :disabled="!canReplace" @click="emit('replace', parsed.rows)">
        {{ m.pasteReplace }}
      </button>
      <button class="btn primary" type="button" data-main-action data-test="paste-append" :disabled="!canAppend" @click="emit('append', parsed.rows)">
        {{ m.pasteAppend(parsed.rows.length) }}
      </button>
    </div>
  </ModalDialog>
</template>

<style scoped>
dialog.modal.paste-dialog { width: min(720px, calc(100vw - 24px)); }
.paste-area { resize: vertical; min-height: 120px; line-height: 1.45; white-space: pre; overflow-x: auto; }
.paste-area:placeholder-shown { border-style: dashed; background: var(--surface-2); }
.paste-area.read { min-height: 96px; }
.preview-block { display: grid; gap: 12px; min-width: 0; }
.preview-summary { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.error-box { max-height: 160px; overflow-y: auto; }
.error-content { min-width: 0; }
.error-list { margin: 8px 0 0; padding-left: 16px; display: grid; gap: 4px; }
.error-list code { word-break: break-all; }
.preview-table-wrap { background: var(--surface); border-radius: var(--r); max-height: min(320px, 45dvh); overflow: auto; }
.error-box { border-color: transparent; }
.preview-table-wrap thead th { position: sticky; top: 0; z-index: 1; background: var(--surface); }
.panel-table .num-cell { width: 58px; }
.result-cell { width: 96px; }
.grade-cell { width: 62px; }
.term-cell { width: 160px; white-space: nowrap; color: var(--ink-2); }
@media (max-width: 620px) { .preview-table-wrap .panel-table { min-width: 600px; } }
</style>
