<script setup lang="ts">
import { computed } from 'vue';
import { useLocale, useMessages } from '../locale.js';
import { termName } from '../terms.js';
import type { PlanIssue } from './api.js';
import { groupUnknowns } from './issue-view.js';
import { PLANNER_MESSAGES } from './messages.js';

const props = defineProps<{ issues: readonly Pick<PlanIssue, 'code' | 'term' | 'courseCode'>[] }>();
const locale = useLocale();
const m = useMessages(PLANNER_MESSAGES);
const groups = computed(() => groupUnknowns(props.issues));
</script>

<template>
  <div class="unknown-list">
    <p class="note">{{ m.unknownNote }}</p>
    <section v-for="group in groups" :key="group.code">
      <b>{{ m.issueTitle[group.code] }}</b>
      <ul>
        <li v-for="(place, i) in group.places" :key="i" data-test="issue-unknown">
          <span v-if="place.term" class="place">{{ termName(place.term, locale.lang) }}</span>
          <span>{{ place.courses.join(', ') }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.unknown-list { display: grid; gap: 12px; font-size: var(--fs-sm); color: var(--ink-2); }
.note { margin: 0; }
b { font-weight: 600; color: var(--ink); }
ul { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 4px; }
li { display: flex; flex-wrap: wrap; gap: 0 8px; }
.place { flex: 0 0 auto; color: var(--ink-3); }
li > :last-child { min-width: 0; overflow-wrap: anywhere; }
</style>
