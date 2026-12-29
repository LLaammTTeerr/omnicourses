<script setup lang="ts">
import { TOAST_MS, useToast } from './toast.js';

const TIME_LEFT = { animationDuration: `${TOAST_MS}ms`, animationTimingFunction: 'linear' };
const toast = useToast();
</script>

<template>
  <div class="toast-host" role="status" aria-live="polite" data-test="toast">
    <Transition name="toast">
      <div v-if="toast.message" class="toast" @pointerenter="toast.hold" @pointerleave="toast.letGo" @focusin="toast.hold" @focusout="toast.letGo">
        <span>{{ toast.message }}</span>
        <button v-if="toast.action" class="btn sm" type="button" data-test="toast-action" @click="toast.act">{{ toast.action.label }}</button>
        <span v-if="toast.action" :key="toast.timesShown" class="toast-time" :style="TIME_LEFT" aria-hidden="true" data-test="toast-time"></span>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.toast-host { grid-template-columns: minmax(0, 1fr); }
.toast { position: relative; overflow: hidden; }
.toast-time { position: absolute; bottom: 0; left: 0; width: 100%; height: 3px; transform-origin: left; animation-name: toast-time; animation-fill-mode: forwards; background: color-mix(in oklab, var(--on-ink) 55%, transparent); }
.toast:is(:hover, :focus-within) > .toast-time { animation-name: none; }
@media (prefers-reduced-motion: reduce) { .toast-time { display: none; } }
</style>
