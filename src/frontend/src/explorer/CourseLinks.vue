<script setup lang="ts">
import type { CurriculumCourse } from '../curriculum/api.js';
import { courseName } from '../curriculum/present.js';
import { useLocale } from '../locale.js';

defineProps<{ courses: readonly { code: string; course: CurriculumCourse | null }[] }>();
const emit = defineEmits<{ open: [code: string] }>();
const locale = useLocale();
</script>

<template>
  <ul class="course-links">
    <li v-for="{ code, course } in courses" :key="code">
      <button v-if="course" class="link" type="button" :data-test="`open-${code}`" @click="emit('open', code)">
        <span class="code">{{ code }}</span> {{ courseName(course, locale.lang) }}
      </button>
      <span v-else class="code">{{ code }}</span>
    </li>
  </ul>
</template>

<style scoped>
.course-links { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; justify-items: start; }
.course-links .link { min-height: 24px; text-align: left; overflow-wrap: anywhere; }
</style>
