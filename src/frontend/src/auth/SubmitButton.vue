<script setup lang="ts">
import { vBusy } from '../components/busy.js';
import Icon from '../shell/Icon.vue';

defineProps<{ busy: boolean }>();
</script>

<template>
  <button class="btn primary block submit" type="submit" data-main-action v-busy="busy">
    <slot />
    <Icon v-if="busy" name="refresh" size="sm" class="spin" />
  </button>
</template>

<style scoped>
.submit { position: relative; margin-top: 8px; }
.submit .spin { position: absolute; right: 16px; }
</style>
