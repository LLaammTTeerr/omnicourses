<script setup lang="ts">
import { computed, ref, useId, useTemplateRef, watch } from 'vue';
import type { CurriculumCourse, RequirementGroup } from '../curriculum/api.js';
import { courseName, groupColour } from '../curriculum/present.js';
import { groupClass } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import { EXPLORER_MESSAGES } from './messages.js';
import { dependencyChain, dependencyColumns, prerequisiteGraph } from './prerequisite-graph.js';

const props = defineProps<{ groups: readonly RequirementGroup[] }>();
const emit = defineEmits<{ open: [course: CurriculumCourse, group: RequirementGroup, trigger: HTMLElement] }>();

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
const NODE_HEIGHT = 104;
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

function select(code: string): void {
  selected.value = selected.value === code ? null : code;
}

function openDetails(trigger: HTMLElement): void {
  if (selectedCourse.value) emit('open', selectedCourse.value.course, selectedCourse.value.group, trigger);
}
</script>

<template>
  <div class="card prerequisite-graph">
    <p v-if="graph.unknown" class="small t2" data-test="graph-coverage">{{ m.graphCoverage(graph.unknown, graph.courses.size) }}</p>
    <p v-if="nodes.length === 0" class="t2" role="status" data-test="graph-empty">
      {{ graph.unknown || !graph.courses.size ? m.graphNoRecords : m.graphNoPrerequisites }}
    </p>
    <template v-else>
      <p :id="hintId" class="small t2">{{ m.graphHint }}<template v-if="scrollable"> {{ m.graphScrollHint }}</template></p>
      <div ref="scrollArea" class="graph-scroll" role="region" :aria-label="m.graphTab" :aria-describedby="hintId" tabindex="0">
        <div class="graph-canvas" :style="{ width: width + 'px', height: height + 'px' }">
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
            <button
              v-if="entry"
              type="button"
              :class="groupClass(groupColour(entry.group))"
              :aria-pressed="selected === code"
              :title="nameOf(entry.course)"
              :data-test="`graph-node-${code}`"
              @click="select(code)"
            >
              <b>{{ code }}</b>
              <span class="graph-name">{{ nameOf(entry.course) }}</span>
            </button>
            <div v-else class="external" :data-test="`graph-node-${code}`">
              <b>{{ code }}</b>
              <span class="small">{{ m.graphExternal }}</span>
            </div>
          </div>
        </div>
      </div>
      <div class="graph-chain" :class="{ 'graph-chain-empty': !chain }" :data-test="chain ? 'graph-chain' : undefined">
        <div aria-live="polite" aria-atomic="true">
          <template v-if="selected && chain">
            <h2>{{ m.graphChain(selected) }}</h2>
            <p v-if="chain.upstream.size" class="small t2">{{ m.graphUpstream([...chain.upstream].sort().join(', ')) }}</p>
            <p v-else class="small t2">{{ selectedCourse?.course.prerequisites === null ? m.noPrerequisites : m.prerequisitesNone }}</p>
            <p v-if="chain.downstream.size" class="small t2">{{ m.graphDownstream([...chain.downstream].sort().join(', ')) }}</p>
          </template>
        </div>
        <button v-if="chain" class="btn sm" type="button" @click="openDetails($event.currentTarget as HTMLElement)">{{ m.graphDetails }}</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.prerequisite-graph { display: grid; gap: 12px; min-width: 0; padding: clamp(12px, 3vw, 20px); }
.graph-scroll {
  max-height: min(58vh, 560px); overflow: auto; overscroll-behavior-inline: contain;
  border: 1px solid var(--edge); border-radius: var(--r-sm); background: var(--surface-2);
}
.graph-canvas { position: relative; }
.graph-lines { position: absolute; inset: 0; pointer-events: none; }
.graph-edge { fill: none; stroke: var(--ink-3); stroke-width: 1.5; }
.graph-edge.highlighted { stroke: var(--ink); stroke-width: 3; }
.graph-edge.muted { opacity: .28; }
.arrow { fill: var(--ink-3); }
.arrow.active { fill: var(--ink); }
.graph-node { position: absolute; }
.graph-node button, .graph-node .external {
  width: 100%; height: 100%; display: grid; align-content: center; gap: 4px; text-align: left;
  padding: 10px 12px; border: 1px solid var(--edge-strong); border-radius: var(--r-sm);
  background: var(--surface); color: var(--ink); font: inherit; overflow-wrap: anywhere;
}
.graph-node button { cursor: pointer; border-inline-start: 4px solid var(--c); }
.graph-node .external { color: var(--ink-2); border-style: dashed; }
.graph-node b { font: 700 var(--fs-xs) var(--mono); }
.graph-name { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; font-size: var(--fs-md); line-height: 1.3; }
.graph-node.related > * { border-color: var(--ink); }
.graph-node button[aria-pressed='true'] { box-shadow: inset 0 0 0 2px currentColor; }
.graph-scroll:focus-visible, .graph-node button:focus-visible { outline: 2px solid var(--info); outline-offset: 3px; }
.graph-chain { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 8px 16px; }
.graph-chain-empty { position: absolute; }
.graph-chain h2 { font-size: var(--fs-body); }
@media (forced-colors: active) {
  .graph-edge, .graph-edge.highlighted { stroke: CanvasText; }
  .arrow, .arrow.active { fill: CanvasText; }
  .graph-node.related > * { border-color: Highlight; }
  .graph-node button[aria-pressed='true'] { outline: 3px double Highlight; outline-offset: -5px; }
}
</style>
