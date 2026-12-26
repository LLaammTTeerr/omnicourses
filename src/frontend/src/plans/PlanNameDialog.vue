<script setup lang="ts">
import { ref, watch } from 'vue';
import { codePoints } from '../api.js';
import ModalDialog from '../components/ModalDialog.vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { PLAN_NAME_MAX_CODE_POINTS } from './actions.js';
import { PLANNER_MESSAGES } from './messages.js';


const props = defineProps<{ open: boolean; title: string; body?: string | undefined; submit: string; initial: string; busy: boolean; error: string | null }>();
const emit = defineEmits<{ close: []; save: [name: string] }>();
const m = useMessages(PLANNER_MESSAGES);
const VISIBLE_CHARACTER = /[^\s\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}]/u;

const name = ref(props.initial);
const invalid = ref(false);
const errorNotice = ref<HTMLElement | null>(null);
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

function save(): void {
  const trimmed = name.value.trim();
  invalid.value = !VISIBLE_CHARACTER.test(trimmed) || codePoints(trimmed) > PLAN_NAME_MAX_CODE_POINTS;
  if (!invalid.value) emit('save', trimmed);
}
</script>

<template>
  <ModalDialog :open="open" labelledby="plan-name-title" :describedby="body ? 'plan-name-body' : undefined" :busy="busy" @close="emit('close')">
    <h2 id="plan-name-title">{{ title }}</h2>
    <p v-if="body" id="plan-name-body" class="t2">{{ body }}</p>
    <form class="stack plan-name-form" novalidate @submit.prevent="save">
      <div class="field">
        <label for="plan-name">{{ m.nameLabel }}</label>
        <input
          id="plan-name"
          v-model="name"
          class="input"
          :placeholder="m.namePlaceholder"
          required
          autofocus
          :aria-invalid="invalid ? 'true' : undefined"
          :aria-describedby="invalid ? 'plan-name-error' : undefined"
        />
        <p v-if="invalid" id="plan-name-error" class="field-error">{{ m.nameRequired }}</p>
      </div>
      <p v-if="error" ref="errorNotice" class="callout bad small" role="alert" tabindex="-1"><Icon name="alert" size="sm" /><span>{{ error }}</span></p>
      <div class="acts">
        <button class="btn" type="button" :disabled="busy" @click="emit('close')">{{ m.cancel }}</button>
        <button class="btn primary" type="submit" :disabled="busy">{{ submit }}</button>
      </div>
    </form>
  </ModalDialog>
</template>

<style scoped>
.plan-name-form { gap: 14px; }
</style>
