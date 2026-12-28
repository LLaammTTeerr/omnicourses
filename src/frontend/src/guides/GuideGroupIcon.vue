<script setup lang="ts">
import { groupClass } from '../groups.js';
import Icon from '../shell/Icon.vue';
import type { IconName } from '../shell/icons.js';
import type { GuideGroup } from './api.js';
import { GUIDE_GROUP_COLOURS, GUIDE_GROUP_ICONS } from './present.js';

defineProps<{ group: GuideGroup; icon?: IconName | undefined; large?: boolean }>();
</script>

<template>
  <span :class="['group-icon', groupClass(GUIDE_GROUP_COLOURS[group]), { large }]"><Icon :name="icon ?? GUIDE_GROUP_ICONS[group]" :size="large ? 'lg' : undefined" /></span>
</template>

<style scoped>
.group-icon { flex: none; display: inline-grid; place-items: center; width: 40px; height: 40px; border-radius: var(--r-sm); background: var(--c-soft); color: var(--c-ink); }
.group-icon.large { width: 56px; height: 56px; border-radius: var(--r); }
</style>
