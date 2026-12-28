<script setup lang="ts" generic="F extends string">
import { computed } from 'vue';
import type { ProblemView } from './problem.js';

const props = defineProps<{ id: string; problem: Pick<ProblemView<F>, 'fields' | 'english'> | null; field: NoInfer<F> }>();
const errors = computed(() => props.problem?.fields[props.field]);
const english = computed(() => props.problem?.english);
</script>

<template>
  <div class="field-msg">
    <p v-if="errors?.length" :id="id" class="errors" :lang="english ? undefined : 'en'" data-test="field-error" :data-field="id">
      <span v-for="error in errors" :key="error" :lang="english?.includes(error) ? 'en' : undefined">{{ error }}</span>
    </p>
  </div>
</template>

<style scoped>
.errors { display: grid; gap: 2px; }
</style>
