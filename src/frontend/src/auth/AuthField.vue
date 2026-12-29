<script setup lang="ts">
import FieldMessage from './FieldMessage.vue';

defineOptions({ inheritAttrs: false });
defineProps<{ id: string; label: string; error: string | undefined; alert?: boolean }>();
defineSlots<{ default?(): unknown }>();
const text = defineModel<string>({ required: true });
</script>

<template>
  <div class="field">
    <label class="label" :for="id">{{ label }}</label>
    <input
      v-bind="$attrs"
      :id="id"
      v-model="text"
      class="input"
      required
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="error ? `${id}-error` : undefined"
    />
    <FieldMessage :id="`${id}-error`" :text="error" :alert="alert"><slot /></FieldMessage>
  </div>
</template>
