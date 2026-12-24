<script setup lang="ts">
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { SHELL_MESSAGES } from '../shell/messages.js';

defineProps<{ text: string }>();
defineEmits<{ retry: [] }>();
const shell = useMessages(SHELL_MESSAGES);
</script>

<template>
  <p class="callout bad" role="alert">
    <Icon name="alert" /><span>{{ text }} <button class="btn sm" type="button" @click="$emit('retry')">{{ shell.retry }}</button></span>
  </p>
</template>
