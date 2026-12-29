<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import { copyText } from '../clipboard.js';
import StatusRegion from '../components/StatusRegion.vue';
import type { RequirementGroup } from '../curriculum/api.js';
import { courseName, localGroupName } from '../curriculum/present.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { Placement } from './api.js';
import { courseMap } from './present.js';
import { TERM_CODES_MESSAGES } from './term-codes-messages.js';

const CODE_SEPARATOR = ', ';

const props = defineProps<{ placements: readonly Placement[]; groups: readonly RequirementGroup[]; planLink?: RouteLocationRaw }>();
const locale = useLocale();
const m = useMessages(TERM_CODES_MESSAGES);

const rows = computed(() => {
  const courses = courseMap(props.groups);
  return props.placements.map((placement) => {
    if (placement.kind === 'course') {
      const code = placement.courseCode!;
      const course = courses.get(code)?.course;
      return { code, name: course ? courseName(course, locale.lang) : null, credits: course?.credits ?? null };
    }
    const group = props.groups.find((candidate) => candidate.id === placement.requirementGroupId);
    return { code: null, name: group ? localGroupName(group, locale.lang) : null, credits: placement.credits ?? null };
  });
});
const codes = computed(() => rows.value.flatMap((row) => (row.code ? [row.code] : [])));
const allCodes = computed(() => codes.value.join(CODE_SEPARATOR));

const copied = ref<string | null>(null);
const manual = ref<string | null>(null);
const manualField = ref<HTMLInputElement | null>(null);

async function copy(text: string, event: Event): Promise<void> {
  const button = event.currentTarget as HTMLButtonElement;
  copied.value = null;
  manual.value = null;
  const done = await copyText(text, async () => {
    manual.value = text;
    await nextTick();
    const field = manualField.value;
    if (!field) return;
    field.focus();
    field.select();
    field.scrollLeft = 0;
  });
  if (!done) return;
  if (manual.value !== null) button.focus();
  manual.value = null;
  copied.value = text;
}
</script>

<template>
  <div class="codes-list">
    <ul class="code-rows">
      <li v-for="(row, i) in rows" :key="i" data-test="term-course">
        <div class="what">
          <code v-if="row.code">{{ row.code }}</code>
          <RouterLink v-else-if="planLink" class="link" :to="planLink" data-test="choose-slot">{{ m.notChosen }}</RouterLink>
          <span v-else class="t3">{{ m.notChosen }}</span>
          <span v-if="row.name">{{ row.name }}</span>
        </div>
        <span v-if="row.credits !== null" class="credits">{{ m.credits(row.credits) }}</span>
        <button
          v-if="row.code"
          class="btn action sm icon-only"
          type="button"
          :aria-label="m.copy(row.code)"
          :title="m.copy(row.code)"
          data-test="copy-code"
          @click="copy(row.code, $event)"
        >
          <Icon :name="copied === row.code ? 'check' : 'copy'" size="sm" />
        </button>
      </li>
    </ul>
    <button v-if="codes.length > 1" class="btn action" type="button" data-test="copy-all" @click="copy(allCodes, $event)">
      <Icon :name="copied === allCodes ? 'check' : 'copy'" size="sm" />{{ m.copyAll }}
    </button>
    <input
      v-if="manual !== null"
      ref="manualField"
      class="input mono"
      type="text"
      readonly
      :value="manual"
      :aria-label="m.copySelected"
      data-test="manual-copy"
    />
    <StatusRegion :class="{ 'sr-only': manual === null }">
      <span v-if="copied" class="sr-only" data-test="copied">{{ m.copied(copied) }}</span>
      <p v-else-if="manual !== null" class="hint">{{ m.copySelected }}</p>
    </StatusRegion>
  </div>
</template>

<style scoped>
.codes-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  justify-items: start;
  width: 100%;
}
p {
  margin: 0;
}
.code-rows,
.codes-list > .input {
  width: 100%;
}
ul.code-rows {
  list-style: none;
  margin: 0;
  padding: 0;
}
.code-rows li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto 32px;
  align-items: center;
  gap: 12px;
  padding: 8px 0;
}
.code-rows li + li {
  border-top: 1px solid var(--line);
}
.what {
  display: grid;
  gap: 4px;
  justify-items: start;
}
.what code {
  font: 700 var(--fs-md) var(--mono);
}
.credits {
  font-size: var(--fs-sm);
  font-variant-numeric: tabular-nums;
  color: var(--ink-2);
}
.code-rows button {
  grid-column: 3;
}
</style>
