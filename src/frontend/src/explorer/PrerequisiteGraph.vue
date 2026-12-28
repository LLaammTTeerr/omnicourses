<script setup lang="ts">
import { computed, ref, useId, useTemplateRef, watch } from 'vue';
import type { CourseState } from '../components/course-state.js';
import CourseTile from '../components/CourseTile.vue';
import EmptyState from '../components/EmptyState.vue';
import type { CurriculumCourse, RequirementGroup } from '../curriculum/api.js';
import { courseName, groupColour } from '../curriculum/present.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { EXPLORER_MESSAGES } from './messages.js';
import { dependencyChain, dependencyColumns, prerequisiteGraph } from './prerequisite-graph.js';

const props = defineProps<{ groups: readonly RequirementGroup[]; draw?: boolean; stateOf?: (course: CurriculumCourse) => CourseState | null }>();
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
const NODE_HEIGHT = 122;
const COLUMN_GAP = 68;
const ROW_GAP = 26;
const INSET = 16;
const STACK_BELOW_WIDTH = 600;
const STACK_GAP = 48;
const GUTTER = 28;
const ARROW_ROOM = 3;

const scrollArea = useTemplateRef<HTMLDivElement>('scrollArea');
const areaWidth = ref(Infinity);
const stacked = computed(() => areaWidth.value < STACK_BELOW_WIDTH);
const stack = computed(() => columns.value.flat());
const followsInStack = ({ from, to }: { from: string; to: string }) => stack.value.indexOf(to) === stack.value.indexOf(from) + 1;
const gutter = computed(() => (graph.value.edges.every(followsInStack) ? 0 : GUTTER));
const nodeWidth = computed(() => (stacked.value ? areaWidth.value - INSET * 2 - gutter.value : NODE_WIDTH));
const place = (column: number, row: number, code: string) =>
  stacked.value
    ? { x: INSET + gutter.value, y: INSET + stack.value.indexOf(code) * (NODE_HEIGHT + STACK_GAP) }
    : { x: INSET + column * (NODE_WIDTH + COLUMN_GAP), y: INSET + row * (NODE_HEIGHT + ROW_GAP) };

const nodes = computed(() => columns.value.flatMap((codes, column) => codes.map((code, row) => ({
  code,
  entry: graph.value.courses.get(code),
  ...place(column, row, code),
}))));
const width = computed(() => (stacked.value ? areaWidth.value : columns.value.length * (NODE_WIDTH + COLUMN_GAP) - COLUMN_GAP + INSET * 2));
const height = computed(() =>
  stacked.value
    ? stack.value.length * (NODE_HEIGHT + STACK_GAP) - STACK_GAP + INSET * 2
    : Math.max(1, ...columns.value.map((column) => column.length)) * (NODE_HEIGHT + ROW_GAP) - ROW_GAP + INSET * 2,
);
const scrollable = ref(false);

watch([scrollArea, width, height], ([element], _previous, cleanup) => {
  if (!element) return;
  const measure = () => {
    if (element.clientWidth) areaWidth.value = element.clientWidth;
    scrollable.value = element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight;
  };
  measure();
  if (typeof ResizeObserver === 'undefined') return;
  const observer = new ResizeObserver(measure);
  observer.observe(element);
  cleanup(() => observer.disconnect());
}, { flush: 'post' });

const positions = computed(() => new Map(nodes.value.map((node) => [node.code, node])));
type Point = { x: number; y: number };

function stackedPath(from: Point, to: Point, adjacent: boolean): string {
  if (adjacent) {
    const x = from.x + nodeWidth.value / 2;
    return `M ${x} ${from.y + NODE_HEIGHT} L ${x} ${to.y - ARROW_ROOM}`;
  }
  const startY = from.y + NODE_HEIGHT / 2;
  const endY = to.y + NODE_HEIGHT / 2;
  return `M ${from.x} ${startY} C ${from.x - gutter.value} ${startY} ${to.x - gutter.value} ${endY} ${to.x - ARROW_ROOM} ${endY}`;
}

function sidewaysPath(from: Point, to: Point): string {
  const startX = from.x + NODE_WIDTH;
  const startY = from.y + NODE_HEIGHT / 2;
  const endY = to.y + NODE_HEIGHT / 2;
  const bend = COLUMN_GAP / 2;
  return from.x === to.x
    ? `M ${startX} ${startY} C ${startX + bend} ${startY + ROW_GAP} ${startX + bend} ${endY - ROW_GAP} ${startX + ARROW_ROOM} ${endY}`
    : `M ${startX} ${startY} C ${startX + bend} ${startY} ${to.x - bend} ${endY} ${to.x - ARROW_ROOM} ${endY}`;
}

const lines = computed(() => graph.value.edges.map((edge) => {
  const from = positions.value.get(edge.from)!;
  const to = positions.value.get(edge.to)!;
  return { edge, path: stacked.value ? stackedPath(from, to, followsInStack(edge)) : sidewaysPath(from, to) };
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
            :style="{ left: x + 'px', top: y + 'px', width: nodeWidth + 'px', height: NODE_HEIGHT + 'px' }"
          >
            <CourseTile
              v-if="entry"
              as="button"
              :code="code"
              :name="nameOf(entry.course)"
              :credits="entry.course.credits"
              :group="groupColour(entry.group)"
              :state="stateOf?.(entry.course) ?? null"
              :aria-pressed="selected === code"
              :data-test="`graph-node-${code}`"
              @click="select(code)"
            />
            <CourseTile v-else vacant :code="code" :name="m.graphExternal" :data-test="`graph-node-${code}`" />
          </div>
        </div>
      </div>
      <div class="graph-chain" :data-test="chain ? 'graph-chain' : undefined">
        <div class="graph-chain-text" aria-live="polite" aria-atomic="true">
          <template v-if="selected && chain">
            <h2>{{ selected }}</h2>
            <p v-if="chain.upstream.size" class="sr-only">{{ m.graphUpstream([...chain.upstream].sort().join(', ')) }}</p>
            <p v-else :class="selectedCourse?.course.prerequisites === null ? 'small t2' : 'sr-only'">{{ m.prerequisites }}: {{ selectedCourse?.course.prerequisites === null ? m.notRecorded : m.noPrerequisite }}</p>
            <p v-if="chain.downstream.size" class="sr-only">{{ m.graphDownstream([...chain.downstream].sort().join(', ')) }}</p>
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
.graph-node.related .course-tile { border-color: var(--info); }
.graph-scroll:focus-visible { outline: 2px solid var(--info); outline-offset: 2px; }
.graph-chain { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; min-height: var(--control); }
.graph-chain-text:empty { display: none; }
.graph-chain h2 { font-size: var(--fs-body); }
@media (forced-colors: active) {
  .graph-edge, .graph-edge.highlighted { stroke: CanvasText; }
  .arrow, .arrow.active { fill: CanvasText; }
  .graph-node.related .course-tile { border-color: Highlight; }
}
</style>
