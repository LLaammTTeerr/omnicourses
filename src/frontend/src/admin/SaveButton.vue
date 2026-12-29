<script setup lang="ts">
import { vBusy } from '../components/busy.js';
import Icon from '../shell/Icon.vue';

defineProps<{ busy: boolean; label: string }>();
</script>

<template>
  <button v-busy="busy" class="btn primary"><Icon :name="busy ? 'refresh' : 'check'" size="sm" :class="{ spin: busy }" />{{ label }}</button>
</template>
