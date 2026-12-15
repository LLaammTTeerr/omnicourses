<script setup lang="ts">
import { ref, watch } from 'vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { ADMIN_MESSAGES } from './messages.js';
import type { ProblemView } from './problem.js';

const props = defineProps<{ problem: ProblemView | null }>();
const emit = defineEmits<{ reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);
const note = ref<HTMLElement | null>(null);
let reloading = false;

function reload(): void {
  reloading = true;
  emit('reload');
}

watch(
  () => props.problem,
  (problem) => {
    if (!reloading || problem?.reload) return;
    reloading = false;
    note.value?.focus();
  },
  { flush: 'post' },
);
</script>

<template>
  <div v-if="problem" ref="note" class="callout small admin-problem" tabindex="-1" :class="problem.tone" role="alert" data-test="admin-problem" :data-code="problem.code">
    <Icon name="alert" size="sm" />
    <div>
      <p>{{ problem.text }}</p>
      <template v-if="problem.items.length">
        <p v-if="problem.serverText" class="t2">{{ m.problem.serverAnswered }}</p>
        <ul>
          <li v-for="item in problem.items" :key="item" :lang="problem.serverText && (problem.english?.includes(item) ?? true) ? 'en' : undefined">{{ item }}</li>
        </ul>
      </template>
      <button v-if="problem.reload" class="btn sm" type="button" data-test="admin-reload" @click="reload">{{ m.reload }}</button>
    </div>
  </div>
</template>

<style scoped>
.admin-problem > div { display: grid; gap: 6px; min-width: 0; justify-items: start; }
.admin-problem ul { margin: 0; padding-left: 18px; display: grid; gap: 2px; }
.admin-problem li { overflow-wrap: anywhere; }
</style>
