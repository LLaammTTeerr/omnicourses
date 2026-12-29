<script setup lang="ts">
import { computed, nextTick, ref, useAttrs, useId } from 'vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { COMPONENT_MESSAGES } from './messages.js';

defineOptions({ inheritAttrs: false });
const props = defineProps<{ label: string; autocomplete: 'current-password' | 'new-password'; id?: string }>();
const password = defineModel<string>({ required: true });
defineSlots<{ default?(): unknown }>();

const attrs = useAttrs();
const inputAttrs = computed(() => {
  const { class: _class, style: _style, ...rest } = attrs;
  return rest;
});
const m = useMessages(COMPONENT_MESSAGES);
const ownId = useId();
const inputId = computed(() => props.id ?? ownId);
const input = ref<HTMLInputElement | null>(null);
const visible = ref(false);

async function toggle(): Promise<void> {
  const el = input.value!;
  const { selectionStart, selectionEnd } = el;
  visible.value = !visible.value;
  await nextTick();
  el.setSelectionRange(selectionStart, selectionEnd);
}

defineExpose({ focus: () => input.value?.focus() });
</script>

<template>
  <div class="field password-field" :class="attrs.class" :style="attrs.style as never">
    <label class="label" :for="inputId">{{ label }}</label>
    <div class="password-box">
      <input
        :id="inputId"
        ref="input"
        v-model="password"
        class="input"
        autocapitalize="none"
        spellcheck="false"
        v-bind="inputAttrs"
        :type="visible ? 'text' : 'password'"
        :autocomplete="autocomplete"
      />
      <button class="password-toggle" type="button" :aria-label="m.showPassword" :aria-pressed="visible" :aria-controls="inputId" @mousedown.prevent @click="toggle">
        <Icon :name="visible ? 'eyeOff' : 'eye'" size="sm" />
      </button>
    </div>
    <slot />
  </div>
</template>

<style scoped>
.password-box { position: relative; }
.password-box .input { padding-right: 48px; }
.password-box .input::-ms-reveal { display: none; }
.password-toggle {
  position: absolute; inset: 1px 1px 1px auto; width: 44px; display: grid; place-items: center; padding: 0;
  border: 0; border-radius: var(--r-sm); background: none; color: var(--ink-3); cursor: pointer;
  transition: color var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-spring);
}
.password-toggle[aria-pressed='true'] { color: var(--ink); }
.password-toggle:active { transform: scale(var(--press-scale)); transition-duration: var(--dur-press); }
.password-toggle:focus-visible { outline: 2px solid var(--info); outline-offset: -4px; }
@media (hover: hover) {
  .password-toggle:hover { color: var(--ink); }
}
</style>
