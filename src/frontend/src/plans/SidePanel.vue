<script setup lang="ts">
import ModalDialog from '../components/ModalDialog.vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { PLANNER_MESSAGES } from './messages.js';

defineOptions({ inheritAttrs: false });
defineProps<{ id: string; title: string; open: boolean; sheet: boolean; closeHook: string; prints?: boolean }>();
const emit = defineEmits<{ close: [] }>();
defineSlots<{ default(): unknown; count?(): unknown; load?(): unknown }>();
const m = useMessages(PLANNER_MESSAGES);
</script>

<template>
  <ModalDialog v-if="sheet" variant="drawer" :open="open" :labelledby="`${id}-title`" :title="title" @close="emit('close')">
    <template v-if="$slots.load" #subtitle><slot name="load" /></template>
    <div :id="id" class="sheet-body" v-bind="$attrs"><slot /></div>
  </ModalDialog>
  <Transition v-else name="panel">
    <section v-show="open" :id="id" class="card side-panel" :class="{ prints }" :aria-labelledby="`${id}-title`" v-bind="$attrs">
      <header class="side-head">
        <h2 :id="`${id}-title`">{{ title }}</h2>
        <slot name="count" />
        <button class="btn ghost sm icon-only" type="button" :aria-label="m.closePanel" :title="m.closePanel" :data-test="closeHook" @click="emit('close')"><Icon name="x" size="sm" /></button>
      </header>
      <div class="side-scroll"><slot /></div>
    </section>
  </Transition>
</template>

<style scoped>
.sheet-body { min-width: 0; }
.side-panel { position: sticky; top: 16px; display: flex; flex-direction: column; min-width: 0; max-height: calc(100dvh - 32px); padding: 0; overflow: hidden; }
.side-panel.can-drop { border-color: color-mix(in oklab, var(--ok) 50%, var(--edge)); }
.side-panel.over { border-color: var(--ok); box-shadow: 0 0 0 2px var(--ok); }
.side-head { display: flex; align-items: center; gap: 8px; padding: 16px 12px 8px 16px; }
.side-head h2 { min-width: 0; font-size: var(--fs-lg); }
.side-head .btn { margin-left: auto; }
.side-scroll { position: relative; min-height: 0; overflow-y: auto; padding: 4px 16px 16px; }
.panel-enter-active { transition: opacity var(--dur-medium) var(--ease-out), transform var(--dur-medium) var(--ease-spring); }
.panel-enter-from { opacity: 0; transform: translateX(16px); }
@media print {
  .side-panel { display: none; }
  .side-panel.prints { display: block !important; position: static; max-height: none; margin-top: 12px; overflow: visible; }
  .side-scroll { overflow: visible; }
}
</style>
