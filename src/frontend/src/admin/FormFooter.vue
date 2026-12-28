<script setup lang="ts">
import type { ProblemView } from './problem.js';
import ProblemNote from './ProblemNote.vue';

defineProps<{ problem: ProblemView | null }>();
const emit = defineEmits<{ reload: [] }>();
</script>

<template>
  <footer class="form-footer">
    <div class="footer-problem"><ProblemNote :problem="problem" @reload="emit('reload')" /></div>
    <div class="acts"><slot /></div>
  </footer>
</template>

<style scoped>
.form-footer { position: sticky; bottom: 0; z-index: 1; margin: auto calc(-1 * var(--inset)) 0; padding: 12px var(--inset); border-top: 1px solid var(--line); background: var(--surface); }
.footer-problem { max-height: 40dvh; overflow-y: auto; }
.footer-problem > * { margin-bottom: 12px; }
</style>
