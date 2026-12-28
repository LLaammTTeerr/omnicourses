<script setup lang="ts">
import { useToast } from './toast.js';

const toast = useToast();
</script>

<template>
  <div class="toast-host" role="status" aria-live="polite" data-test="toast">
    <Transition name="toast">
      <div v-if="toast.message" class="toast" @pointerenter="toast.hold" @pointerleave="toast.letGo" @focusin="toast.hold" @focusout="toast.letGo">
        <span>{{ toast.message }}</span>
        <button v-if="toast.action" class="btn sm" type="button" data-test="toast-action" @click="toast.act">{{ toast.action.label }}</button>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.toast-host { grid-template-columns: minmax(0, 1fr); }
</style>
