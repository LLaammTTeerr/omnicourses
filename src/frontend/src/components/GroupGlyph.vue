<script setup lang="ts">
import { groupClass, groupIcon, type GroupId } from '../groups.js';
import Icon from '../shell/Icon.vue';

defineProps<{ group: GroupId; size?: 'xs' | 'sm' }>();
</script>

<template>
  <span :class="['glyph', size, groupClass(group)]" aria-hidden="true"><Icon :name="groupIcon(group)" /></span>
</template>
