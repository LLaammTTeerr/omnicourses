<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { codePoints } from '../api.js';
import ModalDialog from '../components/ModalDialog.vue';
import { vBusy } from '../components/busy.js';
import { useMessages } from '../locale.js';
import { shake } from '../motion.js';
import Icon from '../shell/Icon.vue';
import { PLAN_NAME_MAX_CODE_POINTS } from './actions.js';
import { PLANNER_MESSAGES } from './messages.js';

const props = defineProps<{ open: boolean; title: string; body?: string | undefined; submit: string; initial: string; busy: boolean; error: string | null; canGenerate?: boolean }>();
const emit = defineEmits<{ close: []; save: [name: string]; generate: [name: string] }>();
const m = useMessages(PLANNER_MESSAGES);
const VISIBLE_CHARACTER = /[^\s\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}]/u;

const name = ref(props.initial);
const invalid = ref(false);
const errorNotice = ref<HTMLElement | null>(null);
const nameInput = ref<HTMLInputElement | null>(null);
const dirty = computed(() => name.value !== props.initial);
watch(() => props.error, (error) => {
  if (props.open && error) errorNotice.value?.focus();
}, { flush: 'post' });
watch(
  () => props.open,
  (open) => {
    if (!open) return;
    name.value = props.initial;
    invalid.value = false;
  },
);
watch(name, () => (invalid.value = false));

function save(): void {
  const trimmed = name.value.trim();
  invalid.value = !VISIBLE_CHARACTER.test(trimmed) || codePoints(trimmed) > PLAN_NAME_MAX_CODE_POINTS;
  if (!invalid.value) {
    emit('save', trimmed);
    return;
  }
  shake(nameInput.value);
  nameInput.value?.focus();
}
</script>

<template>
  <ModalDialog :open="open" labelledby="plan-name-title" :title="title" :describedby="body ? 'plan-name-body' : undefined" :busy="busy" :dirty="dirty" @close="emit('close')">
    <template v-if="body" #subtitle><span id="plan-name-body">{{ body }}</span></template>
    <form class="plan-name-form" novalidate @submit.prevent="save">
      <div class="field">
        <label class="label" for="plan-name">{{ m.nameLabel }}</label>
        <input
          id="plan-name"
          ref="nameInput"
          v-model="name"
          class="input"
          :placeholder="m.namePlaceholder"
          required
          autofocus
          autocomplete="off"
          :aria-invalid="invalid ? 'true' : undefined"
          aria-describedby="plan-name-error"
        />
        <p id="plan-name-error" class="field-msg">{{ invalid ? m.nameRequired : '' }}</p>
      </div>
      <p v-if="error" ref="errorNotice" class="callout bad" role="alert" tabindex="-1"><Icon name="alert" size="sm" /><span>{{ error }}</span></p>
      <div class="acts">
        <button class="btn" type="button" v-busy="busy" @click="emit('close')">{{ m.cancel }}</button>
        <button v-if="canGenerate" class="btn action" type="button" v-busy="busy" data-test="generate-plan" @click="emit('generate', name.trim())"><Icon name="flag" size="sm" />{{ m.generate }}</button>
        <button class="btn primary" type="submit" data-main-action v-busy="busy">{{ submit }}</button>
      </div>
    </form>
  </ModalDialog>
</template>

<style scoped>
.plan-name-form { display: grid; gap: 12px; }
@media (max-width: 480px) { .acts > .btn { flex: 1 1 auto; } .acts > .primary { flex-basis: 100%; } }
</style>
