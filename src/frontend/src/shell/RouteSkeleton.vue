<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { SKELETON_DELAY_MS, skeletonLeftTheScreen } from '../components/load-swap.js';
import Skeleton from '../components/Skeleton.vue';

const visible = ref(false);
const timer = setTimeout(() => (visible.value = true), SKELETON_DELAY_MS);

onBeforeUnmount(() => {
  clearTimeout(timer);
  if (visible.value) skeletonLeftTheScreen();
});
</script>

<template>
  <div :class="['page', 'route-skeleton', { waiting: !visible }]" aria-hidden="true" data-test="route-skeleton">
    <div class="page-head"><Skeleton shape="block" width="220px" height="30px" /></div>
    <Skeleton shape="block" height="220px" />
    <Skeleton shape="block" height="320px" />
  </div>
</template>

<style scoped>
.route-skeleton { transition: opacity var(--dur-small) var(--ease-out); }
.route-skeleton.waiting { opacity: 0; }
</style>
