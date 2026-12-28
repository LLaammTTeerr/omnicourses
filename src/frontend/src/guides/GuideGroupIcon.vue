<script setup lang="ts">
import { computed } from 'vue';
import { groupClass } from '../groups.js';
import Icon from '../shell/Icon.vue';
import type { IconName } from '../shell/icons.js';
import type { GuideGroup } from './api.js';
import { GUIDE_GROUP_COLOURS, GUIDE_GROUP_ICONS } from './present.js';

const props = defineProps<{ group: GuideGroup; icon?: IconName | undefined; large?: boolean }>();
const colour = computed(() => GUIDE_GROUP_COLOURS[props.group]);
</script>

<template>
  <span :class="['group-icon', colour ? groupClass(colour) : 'neutral', { large }]"><Icon :name="icon ?? GUIDE_GROUP_ICONS[group]" :size="large ? 'lg' : undefined" /></span>
</template>

<style scoped>
.group-icon { flex: none; display: inline-grid; place-items: center; width: 40px; height: 40px; border-radius: var(--r-sm); background: color-mix(in oklab, var(--c) 14%, var(--surface)); color: color-mix(in oklab, var(--c) 82%, var(--ink)); }
.group-icon.neutral { --c: var(--ink-2); }
.group-icon.large { width: 56px; height: 56px; border-radius: var(--r); }
</style>
