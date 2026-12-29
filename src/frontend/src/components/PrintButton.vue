<script setup lang="ts">
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';

const m = useMessages({ vi: { print: 'In / Lưu PDF' }, en: { print: 'Print / Save as PDF' } });
const print = () => window.print();
</script>

<template>
  <button class="btn" type="button" data-test="print-pdf" @click="print"><Icon name="download" size="sm" /><span class="print-label">{{ m.print }}</span></button>
</template>

<style scoped>
@media (max-width: 620px) {
  .btn { width: var(--control); padding: 0; }
  .print-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
}
</style>
