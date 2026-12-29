<script setup lang="ts">
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';

const m = useMessages({ vi: { print: 'In / Lưu PDF' }, en: { print: 'Print / Save as PDF' } });
const print = () => window.print();
</script>

<template>
  <button class="btn icon-on-phone" type="button" data-test="print-pdf" @click="print"><Icon name="download" size="sm" /><span>{{ m.print }}</span></button>
</template>
