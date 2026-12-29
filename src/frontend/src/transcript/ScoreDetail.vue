<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { statusOf } from '../api.js';
import type { ShownGroup } from '../audit/present.js';
import { useAuth } from '../auth/store.js';
import GroupGlyph from '../components/GroupGlyph.vue';
import { vBusy } from '../components/busy.js';
import { localGroupName } from '../curriculum/present.js';
import type { GroupId } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import { shake } from '../motion.js';
import Icon from '../shell/Icon.vue';
import type { Term } from '../terms.js';
import type { ScoreComponent } from './api.js';
import ComponentNameField from './ComponentNameField.vue';
import { TRANSCRIPT_MESSAGES } from './messages.js';
import { MAX_GRADE } from './rows.js';
import { canSend, MAX_COMPONENTS, parseScore, parseWeight, pointsOf, sumOfPoints, toComponent, WHOLE_WEIGHT, weightSum, wrongFields, type ComponentDraft, type SaveComponents } from './score-components.js';
import ScoreBar from './ScoreBar.vue';
import type { TipContent } from './ScoreTip.vue';

const NONE = '–';

const props = defineProps<{ code: string; term: Term; finalGrade: string; colour: GroupId | null; place: ShownGroup | null; components: readonly ScoreComponent[] | null; save: SaveComponents }>();
const emit = defineEmits<{ tip: [content: TipContent | null, event: PointerEvent] }>();
const auth = useAuth();
const locale = useLocale();
const m = useMessages(TRANSCRIPT_MESSAGES);

const panel = ref<HTMLElement | null>(null);
const drafts = ref<ComponentDraft[] | null>(null);
const saving = ref(false);
const error = ref<'componentsRefused' | 'componentsGone' | 'componentsFailed' | null>(null);

const twoDecimals = computed(() => new Intl.NumberFormat(locale.lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const upToTwoDecimals = computed(() => new Intl.NumberFormat(locale.lang, { minimumFractionDigits: 1, maximumFractionDigits: 2 }));
const shownPoints = (points: number | null): string => (points === null ? NONE : twoDecimals.value.format(points));
const shownScore = (score: number | null): string => (score === null ? NONE : upToTwoDecimals.value.format(score));

const lines = computed(() =>
  drafts.value
    ? drafts.value.map((draft) => ({ ...toComponent(draft), key: draft.key, draft, wrong: wrongFields(draft, drafts.value!) }))
    : (props.components ?? []).map((component, key) => ({ ...component, key, draft: null, wrong: [] })),
);
const empty = computed(() => props.components?.length === 0 && drafts.value === null);
const sendable = computed(() => drafts.value !== null && canSend(drafts.value) && (drafts.value.length > 0 || (props.components?.length ?? 0) > 0));
const suggestionsFor = (draft: ComponentDraft): string[] => m.value.componentNames.filter((name) => !drafts.value!.some((other) => other.key !== draft.key && other.name.trim() === name));
const invalid = (text: string, wrong: boolean): true | undefined => (text.trim() !== '' && wrong) || undefined;

const tipOf = ({ name, weight, score }: ScoreComponent): TipContent => ({
  title: name,
  colour: props.colour,
  lines: [
    { label: m.value.score, value: `${shownScore(score)} / ${MAX_GRADE}` },
    { label: m.value.weight, value: `${weight}%` },
  ],
});

let nextKey = 0;
const blank = (): ComponentDraft => ({ key: nextKey++, name: '', weight: '', score: '' });
async function focusIn(selector: string): Promise<void> {
  await nextTick();
  panel.value?.querySelector<HTMLElement>(selector)?.focus();
}
function edit(): void {
  const saved = (props.components ?? []).map(({ name, weight, score }) => ({ key: nextKey++, name, weight: String(weight), score: score === null ? '' : shownScore(score) }));
  drafts.value = saved.length ? saved : [blank()];
  void focusIn('input');
}
function addLine(): void {
  drafts.value!.push(blank());
  void focusIn('tbody tr:last-child input');
}
function removeLine(key: number): void {
  drafts.value = drafts.value!.filter((draft) => draft.key !== key);
  void focusIn('[data-test="add-component"]');
}
function close(): void {
  drafts.value = null;
  error.value = null;
  void focusIn('[data-test="edit-components"]');
}

async function send(): Promise<void> {
  if (!sendable.value || saving.value) return;
  saving.value = true;
  error.value = null;
  try {
    await props.save(props.code, props.term, drafts.value!.map(toComponent));
    close();
  } catch (e) {
    const status = statusOf(e);
    if (status === 401 || !auth.signedIn) return;
    error.value = status === 400 ? 'componentsRefused' : status === 404 ? 'componentsGone' : 'componentsFailed';
    if (error.value === 'componentsFailed') console.error('Saving the component scores failed:', e);
    shake(panel.value);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <form ref="panel" class="table-panel detail" novalidate data-test="components" @submit.prevent="send">
    <div v-if="empty" class="start"><button class="btn sm" type="button" data-test="edit-components" @click="edit">{{ m.addComponentScores }}</button></div>
    <table v-else class="panel-table" :aria-label="m.componentsOf(code)">
      <thead>
        <tr>
          <th scope="col">{{ m.component }}</th>
          <th scope="col" class="weight">{{ m.weight }}<span v-if="drafts" :class="['sum', { whole: weightSum(drafts) === WHOLE_WEIGHT }]" data-test="weight-sum">{{ weightSum(drafts) }} / {{ WHOLE_WEIGHT }}</span></th>
          <th scope="col" class="bar-cell"><span class="sr-only">{{ m.scoreBar }}</span></th>
          <th scope="col" class="num num-cell">{{ m.score }}</th>
          <th scope="col" class="num num-cell points">{{ m.points }}</th>
          <th v-if="drafts" scope="col" class="remove"><span class="sr-only">{{ m.columns.remove }}</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(line, i) in lines" :key="line.key" data-test="component">
          <template v-if="line.draft">
            <td><ComponentNameField v-model="line.draft.name" :suggestions="suggestionsFor(line.draft)" :label="m.fieldLabel(m.component, String(i + 1))" :invalid="!!invalid(line.draft.name, line.wrong.includes('name'))" :disabled="saving" /></td>
            <td><input v-model="line.draft.weight" class="input sm" inputmode="numeric" :aria-label="m.fieldLabel(m.weight, String(i + 1))" :aria-invalid="invalid(line.draft.weight, parseWeight(line.draft.weight) === null)" :disabled="saving" data-test="weight" /></td>
          </template>
          <template v-else>
            <th scope="row">{{ line.name }}</th>
            <td class="amount">{{ line.weight }}%</td>
          </template>
          <td class="bar-cell"><ScoreBar class="component-bar" :label="line.name" :grade="line.score ?? 0" :studying="false" :colour="colour" @pointermove="emit('tip', tipOf(line), $event)" @pointerleave="emit('tip', null, $event)" /></td>
          <td class="num"><input v-if="line.draft" v-model="line.draft.score" class="input sm" inputmode="decimal" :aria-label="m.fieldLabel(m.score, String(i + 1))" :aria-invalid="invalid(line.draft.score, parseScore(line.draft.score) === null)" :disabled="saving" data-test="score" /><template v-else>{{ shownScore(line.score) }}</template></td>
          <td class="num">{{ shownPoints(pointsOf(line)) }}</td>
          <td v-if="line.draft" class="remove"><button class="btn sm ghost icon-only" type="button" :aria-label="m.removeRow(line.name || String(i + 1))" :title="m.removeRow(line.name || String(i + 1))" v-busy="saving" data-test="remove-component" @click="removeLine(line.key)"><Icon name="x" size="sm" /></button></td>
        </tr>
      </tbody>
      <tfoot>
        <tr data-test="final-grade">
          <th scope="row"><b>{{ m.finalGrade }}</b></th>
          <td class="amount"><b>{{ WHOLE_WEIGHT }}%</b></td>
          <td class="bar-cell"></td>
          <td class="num"><b>{{ finalGrade || NONE }}</b></td>
          <td class="num"><b>{{ shownPoints(sumOfPoints(lines)) }}</b></td>
          <td v-if="drafts" class="remove"></td>
        </tr>
      </tfoot>
    </table>
    <p v-if="error" class="callout bad" role="alert" data-test="components-error"><Icon name="alert" /><span>{{ m[error] }}</span></p>
    <div v-if="drafts" class="panel-foot">
      <button class="link" type="button" :disabled="drafts.length >= MAX_COMPONENTS" v-busy="saving" data-test="add-component" @click="addLine">{{ m.addComponent }}</button>
      <div class="head-actions">
        <button class="btn sm ghost" type="button" v-busy="saving" data-test="cancel-components" @click="close">{{ m.cancel }}</button>
        <button class="btn sm primary" type="submit" :disabled="!sendable" v-busy="saving" data-test="save-components">{{ m.saveComponents }}</button>
      </div>
    </div>
    <div v-else-if="place || (components && !empty)" class="panel-foot">
      <span v-if="place" class="icon-label" data-test="score-group"><GroupGlyph :group="place.colour" size="xs" />{{ localGroupName(place.group, locale.lang) }}</span>
      <div class="head-actions">
        <RouterLink v-if="place" class="link" :to="{ name: 'explorer', query: { course: code } }" data-test="score-curriculum">{{ m.openInCurriculum }}</RouterLink>
        <button v-if="components && !empty" class="btn sm" type="button" data-test="edit-components" @click="edit">{{ m.editComponentScores }}</button>
      </div>
    </div>
  </form>
</template>

<style scoped>
.detail { margin: 0 0 4px; }
.weight { width: 128px; }
.sum { margin-left: 8px; color: var(--bad); font-variant-numeric: tabular-nums; }
.sum.whole { color: var(--ok); }
.bar-cell { width: 34%; }
.remove { width: 56px; }
.amount { font-variant-numeric: tabular-nums; }
.component-bar { padding-block: 8px; }
.num .input { text-align: right; }
.detail b { font-weight: 600; }
.start { padding: 12px; }
.detail > .callout { margin: 0 12px 12px; }
.head-actions { align-items: center; }
.panel-foot .link:is(:disabled, [aria-disabled='true']) { opacity: 0.5; cursor: not-allowed; }
@media (max-width: 760px) {
  .bar-cell { display: none; }
  .weight { width: 78px; }
  .weight .sum { display: block; margin-left: 0; }
  .remove { width: 48px; }
  .detail:has(tbody .input) .points, .detail:has(tbody .input) td:nth-child(5) { display: none; }
}
</style>
