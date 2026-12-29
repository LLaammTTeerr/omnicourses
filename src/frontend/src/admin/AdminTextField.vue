<script setup lang="ts" generic="F extends string">
import { computed } from 'vue';
import { useMessages } from '../locale.js';
import FieldErrors from './FieldErrors.vue';
import { ADMIN_MESSAGES } from './messages.js';
import { fieldDescription, fieldInvalid, type ProblemView } from './problem.js';

defineOptions({ inheritAttrs: false });
const props = defineProps<{ prefix: string; field: F; label: string; problem: ProblemView<F> | null; optional?: boolean; hint?: string | undefined; hintId?: string | undefined }>();
const value = defineModel<string>({ required: true });
const m = useMessages(ADMIN_MESSAGES);
const id = computed(() => `${props.prefix}-${props.field}`);
const ownHintId = computed(() => `${id.value}-hint`);
const description = computed(() => fieldDescription(props.problem, props.prefix, props.field, props.hintId ?? (props.hint && ownHintId.value)));
</script>

<template>
  <div class="field">
    <label :for="id">{{ label }}<span v-if="optional" class="optional"> {{ m.optional }}</span></label>
    <input :id="id" v-model="value" class="input" v-bind="$attrs" :aria-invalid="fieldInvalid(problem, field)" :aria-describedby="description" />
    <p v-if="hint" :id="ownHintId" class="hint">{{ hint }}</p>
    <FieldErrors :id="`${id}-error`" :problem="problem" :field="field" />
  </div>
</template>
