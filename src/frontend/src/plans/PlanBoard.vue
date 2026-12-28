<script lang="ts">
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
  issues: readonly ShownIssue[];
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
import { groupShort } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { BAR_CODES, KIND_STYLE, onlyBarCodes } from './issue-view.js';
import { PLANNER_MESSAGES } from './messages.js';
import TermLoad from './TermLoad.vue';
import TileStatus from './TileStatus.vue';

defineProps<{ terms: readonly BoardTerm[]; idPrefix: string }>();
const locale = useLocale();
const m = useMessages(PLANNER_MESSAGES);
</script>

<template>
  <div class="plan-board" role="list" :aria-label="m.termsLabel">
    <section v-for="term in terms" :key="term.key" class="term" role="listitem" :aria-labelledby="`${idPrefix}-${term.key}`" :data-test="term.hook">
      <header class="term-header">
        <div class="tname">
          <h3 :id="`${idPrefix}-${term.key}`">{{ term.name }}</h3>
          <span v-if="term.summer" class="chip">{{ m.summerShort }}</span>
        </div>
        <small class="when">{{ term.when }}</small>
        <TermLoad v-if="term.load" :load="term.load" :meter="term.meter" :cap="term.cap" :label="term.name" hook="term-load" />
        <ul v-if="term.issues.length" :class="['term-issues', { 'sr-only': onlyBarCodes(term.issues) }]">
          <li v-for="(issue, i) in term.issues" :key="i" :class="[issue.kind, { 'sr-only': BAR_CODES.has(issue.code) }]" :data-test="`row-issue-${issue.kind}`">
            <Icon :name="KIND_STYLE[issue.kind].icon" size="sm" />{{ m.issueTitle[issue.code] }}
          </li>
        </ul>
      </header>
      <p v-if="term.tiles.length === 0" class="empty" data-test="empty-term">{{ m.emptyTerm }}</p>
      <ul v-else class="tiles">
        <li v-for="(tile, i) in term.tiles" :key="i" :title="tile.why" :data-test="tile.hook">
          <CourseTile :code="tile.code" :name="tile.name ?? undefined" :credits="tile.credits" :group="tile.group" :vacant="tile.vacant" density="compact">
            <template v-if="tile.issues.length || tile.vacant || tile.group" #status>
              <TileStatus :issues="tile.issues">{{ tile.vacant ? m.slotNotChosen : tile.group ? groupShort(tile.group, locale.lang) : '' }}</TileStatus>
            </template>
            <span v-if="tile.note" class="note">{{ tile.note }}</span>
          </CourseTile>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.plan-board { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 244px), 1fr)); gap: 12px; }
.term { display: flex; flex-direction: column; gap: 12px; min-width: 0; padding: 12px; background: var(--surface-2); border: 1px solid var(--edge); border-radius: var(--r); }
.term-header { display: grid; gap: 8px; padding: 0 4px; }
.tname { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 26px; }
.tname h3 { min-width: 0; font-size: var(--fs-body); font-weight: 600; }
.when { margin-top: -8px; font-size: var(--fs-sm); color: var(--ink-3); font-variant-numeric: tabular-nums; }
.term-issues { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; font-size: var(--fs-sm); color: var(--ink-2); }
.term-issues li { display: flex; align-items: flex-start; gap: 4px; }
.term-issues .icon { flex: none; margin-top: 2px; }
.term-issues .violation .icon { color: var(--bad); }
.term-issues .flag .icon { color: color-mix(in oklab, var(--warn) 72%, var(--ink)); }
.tiles { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; align-content: start; }
.tiles li { min-width: 0; break-inside: avoid; }
.note { font-size: var(--fs-sm); line-height: 1.4; color: var(--ink-2); overflow-wrap: anywhere; }
.empty { margin: 0; padding: 16px 8px; text-align: center; font-size: var(--fs-sm); color: var(--ink-3); }
@media print {
  .plan-board { display: block; }
  .term { margin-bottom: 12px; background: #fff; border-color: #999; }
  .tiles { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .term-header { break-after: avoid; }
}
</style>
