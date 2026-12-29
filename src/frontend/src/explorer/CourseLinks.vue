<script setup lang="ts">
import type { CurriculumCourse } from '../curriculum/api.js';
import { courseName } from '../curriculum/present.js';
import { groupClass, type GroupId } from '../groups.js';
import { useLocale } from '../locale.js';

defineProps<{ courses: readonly { code: string; course: CurriculumCourse | null; group: GroupId | null }[] }>();
const emit = defineEmits<{ open: [code: string] }>();
const locale = useLocale();
</script>

<template>
  <ul class="course-links">
    <li v-for="{ code, course, group } in courses" :key="code">
      <button v-if="course" :class="['code', 'c', 'marker', group ? groupClass(group) : '']" type="button" :title="courseName(course, locale.lang)" :data-test="`open-${code}`" @click="emit('open', code)">
        <span>{{ code }}</span> <span class="sr-only">{{ courseName(course, locale.lang) }}</span>
      </button>
      <span v-else :class="['code', 'c', 'marker', group ? groupClass(group) : '']">{{ code }}</span>
    </li>
  </ul>
</template>

<style scoped>
.course-links { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.code.marker { position: relative; min-height: 28px; padding: 0 8px; border: 1px solid var(--edge); border-radius: var(--r-sm); background: var(--surface); }
.code.marker::before { background: var(--c, var(--ink-3)); }
button.marker { color: var(--ink); transition: background-color var(--dur-small) var(--ease-out); }
@media (hover: hover) { button.marker:hover { background: var(--surface-2); border-color: var(--edge-strong); } }
</style>
