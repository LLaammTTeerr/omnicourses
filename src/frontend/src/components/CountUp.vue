<script setup lang="ts">
import { computed } from 'vue';
import { useCountUp } from '../motion.js';

const props = defineProps<{ value: number; format?: ((value: number) => string) | undefined; from?: number | undefined; rolls?: boolean }>();
const counting = useCountUp(() => props.value, { from: props.from, rolls: props.rolls });
const worded = (value: number): string => (props.format ? props.format(value) : String(Math.round(value)));
const settled = computed(() => worded(props.value));
</script>

<template>
  <span class="count-up"><span class="sr-only">{{ settled }}</span><span class="counting" aria-hidden="true" :data-shown="worded(counting)" :data-settled="settled"></span></span>
</template>

<style scoped>
.count-up { position: relative; }
.counting { display: inline-grid; justify-items: end; }
.counting::before, .counting::after { grid-area: 1 / 1; }
.counting::before { content: attr(data-shown); }
.counting::after { content: attr(data-settled); visibility: hidden; }
</style>
