<script lang="ts">
import type { CourseState } from '../components/course-state.js';
import type { GroupId } from '../groups.js';
import type { PlanIssue } from './api.js';
import type { CapState, Meter } from './issue-view.js';

type ShownIssue = Pick<PlanIssue, 'code' | 'kind'>;

export interface BoardTile {
  hook: string;
  code: string;
  name: string | null;
  credits: number | null;
  group: GroupId | null;
  vacant: boolean;
  state: CourseState;
  why?: string;
  note?: string | null;
}

export interface BoardTerm {
  key: string;
  hook: string;
  name: string;
  when: string;
  summer: boolean;
  load: { atLeast: boolean; caps: string; credits: number; max: number | null } | null;
  meter: Meter | null;
  cap: CapState;
  issues: readonly ShownIssue[];
  tiles: readonly BoardTile[];
}
</script>

<script setup lang="ts">
import CourseTile from '../components/CourseTile.vue';
import { useMessages } from '../locale.js';
import { PLANNER_MESSAGES } from './messages.js';
import TermHead from './TermHead.vue';

defineProps<{ terms: readonly BoardTerm[]; idPrefix: string }>();
const m = useMessages(PLANNER_MESSAGES);
</script>

<template>
  <div class="plan-board" role="list" :aria-label="m.termsLabel">
    <div v-for="term in terms" :key="term.key" class="term" role="listitem" :aria-labelledby="`${idPrefix}-${term.key}`" :data-test="term.hook">
      <TermHead :heading-id="`${idPrefix}-${term.key}`" :name="term.name" :when="term.when" :summer="term.summer" :load="term.load" :meter="term.meter" :cap="term.cap" :issues="term.issues" load-hook="term-load">
        <ul v-if="term.issues.length" class="sr-only">
          <li v-for="(issue, i) in term.issues" :key="i" :data-test="`row-issue-${issue.kind}`">{{ m.issueTitle[issue.code] }}</li>
        </ul>
      </TermHead>
      <p v-if="term.tiles.length === 0" class="empty" data-test="empty-term">{{ m.emptyTerm }}</p>
      <ul v-else class="tiles">
        <li v-for="(tile, i) in term.tiles" :key="i" :title="tile.why" :data-test="tile.hook">
          <CourseTile context="board" :code="tile.code" :name="tile.name ?? undefined" :credits="tile.credits" :group="tile.group" :vacant="tile.vacant" :state="tile.state">
            <span v-if="tile.note" class="sr-only">{{ tile.note }}</span>
          </CourseTile>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.plan-board { container: board / inline-size; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.term { display: flex; flex-direction: column; gap: 12px; min-width: 0; padding: 12px; background: var(--surface-2); border: 1px solid var(--edge); border-radius: var(--r); }
.tiles { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 188px), 1fr)); gap: 8px; align-content: start; }
.tiles li { position: relative; min-width: 0; break-inside: avoid; }
.empty { margin: 0; padding: 16px 8px; text-align: center; font-size: var(--fs-sm); color: var(--ink-2); }
@media print {
  .plan-board { display: block; }
  .term { margin-bottom: 12px; break-inside: avoid; background: var(--bg); border-color: var(--edge); }
  .tiles { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .term > :first-child { break-after: avoid; }
}
</style>
