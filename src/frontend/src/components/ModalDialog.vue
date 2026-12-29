<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { SHELL_MESSAGES } from '../shell/messages.js';
import { vBusy } from './busy.js';
import { leavingCopy } from './leaving-copy.js';
import { useSheetDrag } from './sheet-drag.js';

const props = withDefaults(
  defineProps<{
    open: boolean;
    labelledby: string;
    title?: string | undefined;
    describedby?: string | undefined;
    role?: 'dialog' | 'alertdialog';
    variant?: 'dialog' | 'drawer';
    busy?: boolean | undefined;
    busyText?: string;
    dirty?: boolean | undefined;
  }>(),
  { busy: undefined, variant: 'dialog' },
);
const emit = defineEmits<{ close: [] }>();
defineSlots<{ default?(): unknown; lead?(): unknown; subtitle?(): unknown }>();
const shell = useMessages(SHELL_MESSAGES);
const busyLabel = computed(() => props.busyText ?? shell.value.working);
const dialog = ref<HTMLDialogElement>();
const leaving = shallowRef<Node[] | null>(null);

function sync(open: boolean): void {
  const el = dialog.value;
  if (!el || open === el.open) return;
  if (!open) delete el.dataset.reopened;
  if (open) (typeof el.showModal === 'function' ? el.showModal() : el.setAttribute('open', ''));
  else if (typeof el.close === 'function') el.close();
  else el.removeAttribute('open');
}

function keepPictureOfContent(open: boolean): void {
  const el = dialog.value;
  leaving.value = open || typeof el?.getAnimations !== 'function' ? null : leavingCopy(el);
}

async function dropPictureOnceGone(): Promise<void> {
  const picture = leaving.value;
  if (!picture) return;
  await Promise.allSettled(dialog.value!.getAnimations().map((animation) => animation.finished));
  if (leaving.value === picture) leaving.value = null;
}

function showPicture(holder: unknown): void {
  if (holder instanceof HTMLElement && leaving.value && !holder.hasChildNodes()) holder.append(...leaving.value);
}

watch(() => props.open, keepPictureOfContent, { flush: 'pre' });
watch(
  () => props.open,
  (open) => {
    sync(open);
    void dropPictureOnceGone();
  },
  { flush: 'post' },
);
onMounted(() => sync(props.open));

function cancel(event: Event): void {
  event.preventDefault();
  if (event.cancelable && !props.busy) emit('close');
}

function reopen(): void {
  const el = dialog.value;
  if (el && props.open && !el.open) el.dataset.reopened = '';
  sync(props.open);
}

function closed(): void {
  const el = dialog.value;
  if (!props.open || !el || el.open) return;
  if (!props.busy) {
    emit('close');
    void nextTick(reopen);
    return;
  }
  try {
    reopen();
  } catch (e) {
    emit('close');
    throw e;
  }
}

function isOnBackdrop(event: MouseEvent): boolean {
  const el = dialog.value;
  if (!el || event.target !== el) return false;
  const { left, right, top, bottom } = el.getBoundingClientRect();
  return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
}

const drag = useSheetDrag({ sheet: () => (props.variant === 'drawer' ? dialog.value : undefined), canClose: () => !props.busy && !props.dirty, close: () => emit('close') });

let pressedOnBackdrop = false;
function press(event: PointerEvent): void {
  pressedOnBackdrop = isOnBackdrop(event);
}
function release(event: MouseEvent): void {
  const clickedOutside = pressedOnBackdrop && isOnBackdrop(event);
  pressedOnBackdrop = false;
  if (clickedOutside && props.open && props.role !== 'alertdialog' && !props.busy && !props.dirty) emit('close');
}
</script>

<template>
  <dialog
    ref="dialog"
    class="modal"
    :class="[variant === 'drawer' ? 'as-drawer' : 'as-dialog', { titled: title !== undefined }]"
    :role="role"
    :aria-labelledby="labelledby"
    :aria-describedby="describedby"
    :closedby="busy ? 'none' : undefined"
    :inert="leaving !== null"
    @close="closed"
    @cancel="cancel"
    @pointerdown="press"
    @click="release"
  >
    <template v-if="open">
      <header v-if="title !== undefined" class="dialog-head" @pointerdown="drag.start" @pointermove="drag.move" @pointerup="drag.end" @pointercancel="drag.cancel">
        <slot name="lead" />
        <div class="dialog-heading">
          <h2 :id="labelledby" class="dialog-title">{{ title }}</h2>
          <div v-if="$slots.subtitle" class="dialog-subtitle"><slot name="subtitle" /></div>
        </div>
        <button v-if="role !== 'alertdialog'" class="btn ghost sm icon-only dialog-close" type="button" :aria-label="shell.close" v-busy="busy" @click="emit('close')">
          <Icon name="x" size="sm" />
        </button>
      </header>
      <div :class="[title === undefined ? 'dialog-plain' : 'dialog-body', { 'can-wait': busy !== undefined }]">
        <slot />
        <p v-if="busy !== undefined" class="busy-line" role="status">{{ busy ? busyLabel : '' }}</p>
      </div>
    </template>
    <div v-else-if="leaving" :ref="showPicture" class="leaving-picture" aria-hidden="true"></div>
  </dialog>
</template>

<style scoped>
.modal {
  position: fixed; inset: 0; z-index: 200; margin: auto; max-width: calc(100vw - 24px);
  grid-template-columns: minmax(0, 1fr); align-content: start; gap: 16px; overflow-x: hidden; overscroll-behavior: contain;
  border-radius: var(--r-lg);
}
.modal:focus { outline: none; }
.modal:not([open]) { pointer-events: none; }
.modal[data-reopened], .modal[data-reopened]::backdrop { transition: none; }
.modal.titled { padding: 0; gap: 0; }
.dialog-plain, .leaving-picture { display: contents; }

.dialog-head {
  position: sticky; top: 0; z-index: 2; display: flex; align-items: flex-start; gap: 12px; padding: 16px 16px 12px 22px;
  background: var(--surface);
}
.dialog-heading { flex: 1; min-width: 0; display: grid; gap: 4px; padding-top: 4px; }
.dialog-title { font-size: var(--fs-xl); line-height: 1.25; text-wrap: balance; overflow-wrap: anywhere; }
.dialog-subtitle { font-size: var(--fs-sm); color: var(--ink-3); overflow-wrap: anywhere; }
.dialog-close { flex: none; }
.dialog-body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-content: start; padding: 4px 22px 22px; }
.dialog-body.can-wait { position: relative; padding-bottom: 32px; }
.busy-line { font-size: var(--fs-sm); line-height: 20px; color: var(--ink-2); text-align: right; }
.can-wait > .busy-line { position: absolute; inset: auto 22px 6px; }
.dialog-plain > .busy-line { position: static; min-height: 20px; }
.as-drawer .dialog-head { border-bottom: 1px solid var(--line); }
.as-drawer .dialog-body { padding-top: 16px; }

.modal {
  opacity: 0; transform: scale(0.96);
  transition:
    opacity var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-spring),
    display var(--dur-small) allow-discrete, overlay var(--dur-small) allow-discrete;
}
.modal[open] { opacity: 1; transform: none; transition-duration: var(--dur-medium); }
.modal::backdrop {
  opacity: 0;
  transition: opacity var(--dur-small) var(--ease-out), display var(--dur-small) allow-discrete, overlay var(--dur-small) allow-discrete;
}
.modal[open]::backdrop { opacity: 1; transition-duration: var(--dur-medium); }
@starting-style {
  .modal[open] { opacity: 0; transform: scale(0.96) translateY(8px); }
  .modal[open]::backdrop { opacity: 0; }
}

.modal.as-drawer {
  margin: 0 0 0 auto; width: min(512px, 100vw); max-width: none; height: 100dvh; max-height: none;
  border-width: 0 0 0 1px; border-radius: var(--r-lg) 0 0 var(--r-lg);
  opacity: 1; transform: translateX(100%); transition-duration: var(--dur-large); transition-timing-function: var(--ease-sheet);
}
.modal.as-drawer[open] { transform: none; }
.modal.as-drawer::backdrop { transition-duration: var(--dur-large); transition-timing-function: var(--ease-sheet); }
@starting-style {
  .modal.as-drawer[open] { opacity: 1; transform: translateX(100%); }
}

@media (max-width: 620px) {
  .dialog-head { padding: 12px 12px 12px 16px; }
  .dialog-body { padding: 4px 16px 16px; }
  .can-wait > .busy-line { inset-inline: 16px; }
  .modal.as-drawer {
    margin: auto 0 0; width: 100%; height: fit-content; max-height: 88dvh; padding-bottom: var(--safe-bottom);
    border-width: 1px 0 0; border-radius: var(--r-lg) var(--r-lg) 0 0; transform: translateY(100%);
  }
  .modal.as-drawer[open] { transform: translateY(var(--sheet-drag, 0)); }
  .modal.as-drawer[open]::backdrop { opacity: calc(1 - var(--sheet-gone, 0)); }
  .modal.as-drawer[data-dragging], .modal.as-drawer[data-dragging]::backdrop { transition: none; }
  .as-drawer .dialog-head { padding-top: 20px; touch-action: none; cursor: grab; }
  .as-drawer[data-dragging] .dialog-head { cursor: grabbing; }
  .as-drawer .dialog-head::before { content: ''; position: absolute; top: 8px; left: 50%; width: 36px; height: 4px; margin-left: -18px; border-radius: var(--r-pill); background: var(--edge-strong); }
  @starting-style {
    .modal.as-drawer[open] { transform: translateY(100%); }
  }
}
</style>
