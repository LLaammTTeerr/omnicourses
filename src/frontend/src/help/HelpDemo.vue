<script setup lang="ts">
import { computed } from 'vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { useBeats } from './beats.js';
import { HELP_MESSAGES } from './messages.js';

const props = defineProps<{ lengths: readonly number[] }>();
defineSlots<{ default(scene: { beat: number }): unknown }>();
const m = useMessages(HELP_MESSAGES);
const { beat, playing, ended, toggle } = useBeats(props.lengths);
const control = computed(() => {
  if (playing.value) return { icon: 'pause', label: m.value.pause } as const;
  return ended.value ? ({ icon: 'refresh', label: m.value.replay } as const) : ({ icon: 'play', label: m.value.play } as const);
});
</script>

<template>
  <figure class="demo" data-test="help-demo">
    <div class="scene" aria-hidden="true" inert :data-beat="beat"><slot :beat="beat" /></div>
    <button class="btn sm ghost icon-only control" type="button" :aria-label="control.label" :title="control.label" data-test="help-demo-control" @click="toggle"><Icon :name="control.icon" size="sm" /></button>
  </figure>
</template>

<style scoped>
.demo { position: relative; margin: 0; padding: 14px 14px 44px; overflow: hidden; border-radius: var(--r); background: var(--surface-2); }
.scene { display: grid; grid-template-columns: minmax(0, 1fr); pointer-events: none; user-select: none; }
.control { position: absolute; right: 6px; bottom: 6px; color: var(--ink-3); }
</style>
