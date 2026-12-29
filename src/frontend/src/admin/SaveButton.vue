<script setup lang="ts">
import Icon from '../shell/Icon.vue';

defineProps<{ busy: boolean; label: string }>();
</script>

<template>
  <button class="btn primary"><Icon :name="busy ? 'refresh' : 'check'" size="sm" :class="{ spin: busy }" />{{ label }}</button>
</template>
