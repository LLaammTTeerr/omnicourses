<script setup lang="ts">
import { computed, ref, useId, useTemplateRef, watch } from 'vue';
import CourseTile from '../components/CourseTile.vue';
import EmptyState from '../components/EmptyState.vue';
import type { CurriculumCourse, RequirementGroup } from '../curriculum/api.js';
import { courseName, groupColour } from '../curriculum/present.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { EXPLORER_MESSAGES } from './messages.js';
import { dependencyChain, dependencyColumns, prerequisiteGraph } from './prerequisite-graph.js';

const props = defineProps<{ groups: readonly RequirementGroup[]; draw?: boolean }>();
const emit = defineEmits<{ open: [course: CurriculumCourse, group: RequirementGroup, trigger: HTMLElement]; drawn: [] }>();

const locale = useLocale();
const m = useMessages(EXPLORER_MESSAGES);
const hintId = useId();
const arrowId = useId();
const activeArrowId = useId();
const selected = ref<string | null>(null);
const graph = computed(() => prerequisiteGraph(props.groups));
const columns = computed(() => dependencyColumns(graph.value.codes, graph.value.edges));
const chain = computed(() => selected.value ? dependencyChain(selected.value, graph.value.edges) : null);
const selectedCourse = computed(() => selected.value ? graph.value.courses.get(selected.value) : undefined);
const nameOf = (course: CurriculumCourse) => courseName(course, locale.lang);

watch(graph, ({ codes, courses }) => {
  const code = selected.value;
  if (code && (!codes.includes(code) || !courses.has(code))) selected.value = null;
});

const NODE_WIDTH = 214;
const NODE_HEIGHT = 100;
const COLUMN_GAP = 68;
const ROW_GAP = 26;
const INSET = 16;

const nodes = computed(() => columns.value.flatMap((column, x) => column.map((code, y) => ({
  code,
  entry: graph.value.courses.get(code),
  x: INSET + x * (NODE_WIDTH + COLUMN_GAP),
  y: INSET + y * (NODE_HEIGHT + ROW_GAP),
}))));
const width = computed(() => columns.value.length * (NODE_WIDTH + COLUMN_GAP) + INSET * 2);
const height = computed(() => Math.max(1, ...columns.value.map((column) => column.length)) * (NODE_HEIGHT + ROW_GAP) - ROW_GAP + INSET * 2);
const scrollArea = useTemplateRef<HTMLDivElement>('scrollArea');
const scrollable = ref(false);

watch([scrollArea, width, height], ([element], _previous, cleanup) => {
  if (!element) return;
  const measure = () => {
    scrollable.value = element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight;
  };
  measure();
  if (typeof ResizeObserver === 'undefined') return;
  const observer = new ResizeObserver(measure);
  observer.observe(element);
  cleanup(() => observer.disconnect());
}, { flush: 'post' });

const positions = computed(() => new Map(nodes.value.map((node) => [node.code, node])));
const lines = computed(() => graph.value.edges.map((edge) => {
  const from = positions.value.get(edge.from)!;
  const to = positions.value.get(edge.to)!;
  const startX = from.x + NODE_WIDTH;
  const startY = from.y + NODE_HEIGHT / 2;
  const endY = to.y + NODE_HEIGHT / 2;
  const bend = COLUMN_GAP / 2;
  const path = from.x === to.x
    ? `M ${startX} ${startY} C ${startX + bend} ${startY + ROW_GAP} ${startX + bend} ${endY - ROW_GAP} ${startX + 3} ${endY}`
    : `M ${startX} ${startY} C ${startX + bend} ${startY} ${to.x - bend} ${endY} ${to.x - 3} ${endY}`;
  return { edge, path };
}));

const drawing = ref(props.draw === true);
function endDrawing(): void {
  drawing.value = false;
  emit('drawn');
}

function select(code: string): void {
  selected.value = selected.value === code ? null : code;
}

function openDetails(trigger: HTMLElement): void {
  if (selectedCourse.value) emit('open', selectedCourse.value.course, selectedCourse.value.group, trigger);
}
</script>

<template>
  <div class="card prerequisite-graph">
    <p v-if="graph.unknown" class="small t2 graph-coverage" data-test="graph-coverage"><Icon name="info" size="sm" />{{ m.graphCoverage(graph.unknown, graph.courses.size) }}</p>
    <EmptyState v-if="nodes.length === 0" icon="graph" :title="graph.unknown || !graph.courses.size ? m.graphNoRecords : m.graphNoPrerequisites" role="status" data-test="graph-empty" />
    <template v-else>
      <p :id="hintId" class="sr-only">{{ m.graphHint }}<template v-if="scrollable"> {{ m.graphScrollHint }}</template></p>
      <div ref="scrollArea" class="graph-scroll" role="region" :aria-label="m.graphTab" :aria-describedby="hintId" tabindex="0">
        <div class="graph-canvas" :class="{ drawing }" @animationend="endDrawing" :style="{ width: width + 'px', height: height + 'px' }">
          <svg aria-hidden="true" :width="width" :height="height" class="graph-lines">
            <defs>
              <marker :id="arrowId" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto" markerUnits="userSpaceOnUse">
                <path d="M 0 0 L 7 3.5 L 0 7 Z" class="arrow" />
              </marker>
              <marker :id="activeArrowId" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto" markerUnits="userSpaceOnUse">
                <path d="M 0 0 L 9 4.5 L 0 9 Z" class="arrow active" />
              </marker>
            </defs>
            <path
              v-for="{ edge, path } in lines"
              :key="JSON.stringify([edge.from, edge.to])"
              :d="path"
              :marker-end="`url(#${chain?.edges.has(edge) ? activeArrowId : arrowId})`"
              :class="{ highlighted: chain?.edges.has(edge), muted: chain && !chain.edges.has(edge) }"
              class="graph-edge"
              :path-length="1"
              data-test="graph-edge"
              :data-from="edge.from"
              :data-to="edge.to"
            />
          </svg>
          <div
            v-for="{ code, entry, x, y } in nodes"
            :key="code"
            class="graph-node"
            :class="{ related: chain?.nodes.has(code) }"
            :style="{ left: x + 'px', top: y + 'px', width: NODE_WIDTH + 'px', height: NODE_HEIGHT + 'px' }"
          >
            <CourseTile
              v-if="entry"
              as="button"
              :code="code"
              :name="nameOf(entry.course)"
              :credits="entry.course.credits"
              :group="groupColour(entry.group)"
              :aria-pressed="selected === code"
              :data-test="`graph-node-${code}`"
              @click="select(code)"
            />
            <CourseTile v-else vacant :code="code" :name="m.graphExternal" :data-test="`graph-node-${code}`" />
          </div>
        </div>
      </div>
      <div class="graph-chain" :data-test="chain ? 'graph-chain' : undefined">
        <p v-if="!chain" class="small t2">{{ m.graphPrompt }}</p>
        <div class="graph-chain-text" aria-live="polite" aria-atomic="true">
          <template v-if="selected && chain">
            <h2>{{ selected }}</h2>
            <p v-if="chain.upstream.size" class="small t2">{{ m.graphUpstream([...chain.upstream].sort().join(', ')) }}</p>
            <p v-else class="small t2">{{ m.prerequisites }}: {{ selectedCourse?.course.prerequisites === null ? m.notRecorded : m.noPrerequisite }}</p>
            <p v-if="chain.downstream.size" class="small t2">{{ m.graphDownstream([...chain.downstream].sort().join(', ')) }}</p>
          </template>
        </div>
        <button v-if="selectedCourse" class="btn sm" type="button" @click="openDetails($event.currentTarget as HTMLElement)">{{ m.graphDetails }}</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.prerequisite-graph { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; min-width: 0; }
.graph-coverage { display: flex; align-items: center; gap: 8px; }
.graph-scroll { max-height: min(58vh, 560px); overflow: auto; overscroll-behavior-inline: contain; border-radius: var(--r-sm); background: var(--surface-2); }
.graph-canvas { position: relative; margin: 0 auto; }
.graph-lines { position: absolute; inset: 0; pointer-events: none; }
.graph-edge { fill: none; stroke: var(--ink-3); stroke-width: 1.5; transition: opacity var(--dur-small) var(--ease-out); }
.graph-edge.highlighted { stroke: var(--info); stroke-width: 2.5; }
.graph-edge.muted { opacity: .28; }
.drawing .graph-edge { animation: draw-edge var(--dur-large) var(--ease-out); }
@keyframes draw-edge {
  from { opacity: 0; stroke-dasharray: 1; stroke-dashoffset: 1; }
  to { opacity: 1; stroke-dasharray: 1; stroke-dashoffset: 0; }
}
.arrow { fill: var(--ink-3); }
.arrow.active { fill: var(--info); }
.graph-node { position: absolute; }
.graph-node.related :deep(.course-tile) { border-color: var(--info); }
.graph-scroll:focus-visible { outline: 2px solid var(--info); outline-offset: 2px; }
.graph-chain { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; min-height: 72px; }
.graph-chain-text:empty { display: none; }
.graph-chain h2 { font-size: var(--fs-body); }
@media (forced-colors: active) {
  .graph-edge, .graph-edge.highlighted { stroke: CanvasText; }
  .arrow, .arrow.active { fill: CanvasText; }
  .graph-node.related :deep(.course-tile) { border-color: Highlight; }
}
</style>
