<script setup lang="ts">
import Icon from '../shell/Icon.vue';

defineProps<{ id: string; text: string | undefined; alert?: boolean }>();
defineSlots<{ default?(): unknown }>();
</script>

<template>
  <p class="field-msg"><span v-if="text" :id="id" class="told" :role="alert ? 'alert' : undefined"><Icon name="alert" size="sm" /><span>{{ text }} <slot /></span></span></p>
</template>

<style scoped>
.told { display: flex; align-items: flex-start; gap: 6px; }
.told .icon { flex: none; margin-top: 1px; }
</style>
