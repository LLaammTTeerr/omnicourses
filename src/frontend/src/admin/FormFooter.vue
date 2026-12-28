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
.form-footer { position: sticky; bottom: 0; z-index: 1; margin: auto -22px 0; padding: 12px 22px; border-top: 1px solid var(--line); background: var(--surface); }
.footer-problem { max-height: 40dvh; overflow-y: auto; }
.footer-problem > * { margin-bottom: 12px; }
@media (max-width: 620px) { .form-footer { margin-inline: -16px; padding-inline: 16px; } }
</style>
