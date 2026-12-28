<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import { useMessages } from '../locale.js';
import LoadFailed from './LoadFailed.vue';
import { SKELETON_DELAY_MS, SKELETON_MIN_MS, skeletonHasOnlyNowLeft } from './load-swap.js';
import { COMPONENT_MESSAGES } from './messages.js';
import StatusRegion from './StatusRegion.vue';

type LoadStatus = 'loading' | 'loaded' | 'failed';

const props = defineProps<{ status: LoadStatus; failedText: string; loadingText?: string | undefined }>();
const emit = defineEmits<{ retry: [] }>();
defineSlots<{ default(): unknown; skeleton(): unknown }>();
const m = useMessages(COMPONENT_MESSAGES);

const shown = ref<LoadStatus>('loading');
const skeletonVisible = ref(false);
const root = ref<HTMLElement | null>(null);
let skeletonSince = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

function showSkeleton(): void {
  skeletonVisible.value = true;
  skeletonSince = Date.now();
}

function wait(): void {
  shown.value = 'loading';
  skeletonVisible.value = false;
  if (skeletonHasOnlyNowLeft()) showSkeleton();
  else timer = setTimeout(showSkeleton, SKELETON_DELAY_MS);
}

function settle(status: LoadStatus): void {
  const left = skeletonVisible.value ? SKELETON_MIN_MS - (Date.now() - skeletonSince) : 0;
  if (left > 0) timer = setTimeout(() => (shown.value = status), left);
  else shown.value = status;
}

function retry(): void {
  root.value?.focus({ preventScroll: true });
  emit('retry');
}

watch(
  () => props.status,
  (status) => {
    clearTimeout(timer);
    if (status === 'loading') wait();
    else settle(status);
  },
  { immediate: true },
);
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <div ref="root" class="load-swap" tabindex="-1" :aria-busy="shown === 'loading'">
    <StatusRegion class="sr-only">{{ shown === 'loading' && skeletonVisible ? (loadingText ?? m.loading) : '' }}</StatusRegion>
    <Transition name="swap">
      <div v-if="shown === 'loading'" key="skeleton" class="layer" :class="{ waiting: !skeletonVisible }" aria-hidden="true" data-test="skeleton"><slot name="skeleton" /></div>
      <LoadFailed v-else-if="shown === 'failed'" key="failed" class="layer" :text="failedText" @retry="retry" />
      <div v-else key="content" class="layer"><slot /></div>
    </Transition>
  </div>
</template>

<style scoped>
.load-swap { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; min-width: 0; }
.load-swap:focus { outline: none; }
.layer { grid-area: 1 / 1; min-width: 0; transition: opacity var(--dur-small) var(--ease-out); }
.layer.waiting { opacity: 0; }
</style>
