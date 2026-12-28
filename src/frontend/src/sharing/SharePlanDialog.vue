<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue';
import { newestOnly, reportFailure, useAttempt } from '../async-load.js';
import { useAuth } from '../auth/store.js';
import LoadSwap from '../components/LoadSwap.vue';
import ModalDialog from '../components/ModalDialog.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { useToast } from '../shell/toast.js';
import { fetchPlanShare, sharedPlanPath, sharedPlanUrl, stopPlanShare, updatePlanShare, type PlanShare } from './api.js';
import { SHARING_MESSAGES } from './messages.js';

const TITLE_ID = 'share-plan-title';
const COPY_FEEDBACK_MS = 2_000;

const props = defineProps<{ open: boolean; planId: string; planName: string }>();
const emit = defineEmits<{ close: [] }>();

const auth = useAuth();
const toast = useToast();
const m = useMessages(SHARING_MESSAGES);

const status = ref<'idle' | 'loading' | 'loaded' | 'failed'>('idle');
const share = shallowRef<PlanShare | null>(null);
const showName = ref(false);
const showTranscriptChecks = ref(false);
const pending = ref<'creating' | 'updating' | 'stopping' | null>(null);
const { busy, error: actionError, clearError, run } = useAttempt(() => m.value.actionFailed);
const busyWith = (kind: typeof pending.value) => busy.value && pending.value === kind;
const copied = ref(false);
const copyNotice = ref<string | null>(null);
const urlInput = ref<HTMLInputElement | null>(null);
const copyButton = ref<HTMLButtonElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);

const loads = newestOnly();
let copyTimer: ReturnType<typeof setTimeout> | undefined;

const shareUrl = computed(() => (share.value ? sharedPlanUrl(share.value.token) : ''));
const shareHref = computed(() => (share.value ? sharedPlanPath(share.value.token) : ''));
const hasUnsavedChoices = computed(
  () =>
    share.value !== null &&
    (showName.value !== share.value.showName || showTranscriptChecks.value !== share.value.showTranscriptChecks),
);
const displayNameLabel = computed(() => {
  const name = auth.user?.displayName?.trim();
  return name ? m.value.showNameWith(name) : m.value.showName;
});

function clearCopyFeedback(): void {
  if (copyTimer !== undefined) {
    clearTimeout(copyTimer);
    copyTimer = undefined;
  }
  copied.value = false;
  copyNotice.value = null;
}

function applyShare(next: PlanShare | null): void {
  share.value = next;
  showName.value = next?.showName ?? false;
  showTranscriptChecks.value = next?.showTranscriptChecks ?? false;
}

async function loadState(): Promise<void> {
  const isNewest = loads.start();
  status.value = 'loading';
  clearError();
  clearCopyFeedback();
  try {
    const res = await fetchPlanShare(props.planId);
    if (!isNewest()) return;
    applyShare(res.share);
    status.value = 'loaded';
  } catch (e) {
    if (isNewest() && reportFailure('Loading the plan share', e)) status.value = 'failed';
  }
}

function retryLoad(): void {
  void loadState();
  const title = document.getElementById(TITLE_ID);
  if (!title) return;
  title.tabIndex = -1;
  title.focus();
}

watch(
  [() => props.open, () => props.planId],
  ([open]) => {
    if (!open) {
      loads.drop();
      busy.value = false;
      clearError();
      clearCopyFeedback();
      return;
    }
    void loadState();
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  loads.drop();
  clearCopyFeedback();
});

async function createLink(): Promise<void> {
  if (busy.value) return;
  pending.value = 'creating';
  clearCopyFeedback();
  const created = await run('Creating the share link', async () => {
    applyShare(await updatePlanShare(props.planId, { showName: showName.value, showTranscriptChecks: showTranscriptChecks.value }));
    toast.show(m.value.createdToast);
  });
  if (created) await focusOnceShown(copyButton);
}

async function saveChoices(): Promise<void> {
  if (!share.value || busy.value || !hasUnsavedChoices.value) return;
  pending.value = 'updating';
  await run('Updating the share link', async () => {
    applyShare(await updatePlanShare(props.planId, { showName: showName.value, showTranscriptChecks: showTranscriptChecks.value }));
    toast.show(m.value.savedToast);
  });
}

function scheduleCopiedReset(): void {
  if (copyTimer !== undefined) clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {
    copied.value = false;
    copyTimer = undefined;
  }, COPY_FEEDBACK_MS);
}

async function tryWriteClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

async function copyLink(): Promise<void> {
  const url = shareUrl.value;
  if (!url) return;
  clearCopyFeedback();

  if (await tryWriteClipboard(url)) {
    copied.value = true;
    toast.show(m.value.copiedToast);
    scheduleCopiedReset();
    return;
  }

  const el = urlInput.value;
  if (el) {
    el.focus();
    el.select();
    el.setSelectionRange?.(0, url.length);
  }
  let ok = false;
  try {
    ok = typeof document.execCommand === 'function' && document.execCommand('copy');
  } catch {
    ok = false;
  }
  if (ok) {
    copied.value = true;
    toast.show(m.value.copiedToast);
    scheduleCopiedReset();
  } else {
    copyNotice.value = m.value.copyFallback;
    toast.show(m.value.copyFallback);
  }
}

async function revokeLink(): Promise<void> {
  if (busy.value) return;
  pending.value = 'stopping';
  clearCopyFeedback();
  const stopped = await run('Stopping the share link', async () => {
    await stopPlanShare(props.planId);
    applyShare(null);
    toast.show(m.value.stoppedToast);
  });
  if (stopped) await focusOnceShown(closeButton);
}

async function focusOnceShown(target: Readonly<Ref<HTMLButtonElement | null>>): Promise<void> {
  await nextTick();
  target.value?.focus();
}
</script>

<template>
  <ModalDialog class="share-modal" :open="open" :labelledby="TITLE_ID" :title="m.dialogTitle" :busy="busy" :dirty="hasUnsavedChoices" data-test="share-dialog" @close="emit('close')">
    <template #subtitle>{{ planName }}</template>
    <div v-if="status === 'failed'" class="callout bad" role="alert" data-test="share-load-failed">
      <Icon name="alert" size="sm" />
      <div class="failed-body">
        <p>{{ m.loadFailed }}</p>
        <button class="btn sm" type="button" data-test="share-retry" @click="retryLoad">{{ m.retry }}</button>
      </div>
    </div>
    <LoadSwap v-else-if="status !== 'loaded'" status="loading" :failed-text="m.loadFailed">
      <template #skeleton><div class="share-skeleton" data-test="share-loading"><Skeleton :lines="2" /><Skeleton shape="block" height="96px" /></div></template>
    </LoadSwap>

    <template v-else>
      <div v-if="share" class="field" data-test="active-share">
        <label class="label" for="share-plan-url">{{ m.liveLinkLabel }}</label>
        <div class="url-row">
          <input id="share-plan-url" ref="urlInput" class="input" type="text" readonly :value="shareUrl" data-test="share-url" @focus="($event.target as HTMLInputElement).select()" />
          <button ref="copyButton" :class="['btn', { primary: !hasUnsavedChoices }]" type="button" data-test="copy-share-link" @click="copyLink"><Icon :name="copied ? 'check' : 'copy'" size="sm" />{{ copied ? m.copiedLink : m.copyLink }}</button>
        </div>
        <StatusRegion>
          <p v-if="copyNotice" class="note" data-test="copy-fallback-notice">{{ copyNotice }}</p>
        </StatusRegion>
      </div>
      <p class="note" data-test="share-anyone-note">{{ m.linkAnyoneNote }}</p>

      <div class="choices">
        <label class="check"><input v-model="showName" type="checkbox" :disabled="busy" data-test="share-show-name" /><span>{{ displayNameLabel }}</span></label>
        <div>
          <label class="check"><input v-model="showTranscriptChecks" type="checkbox" :disabled="busy" aria-describedby="share-checks-note" data-test="share-show-transcript-checks" /><span>{{ m.showTranscriptChecks }}</span></label>
          <p v-if="showTranscriptChecks" id="share-checks-note" class="note under-check" role="note" data-test="transcript-checks-warning">{{ m.transcriptPrivacyWarning }}</p>
          <p v-else id="share-checks-note" class="note under-check" data-test="checks-withheld-note">{{ m.withheldFromLink }}</p>
        </div>
      </div>

      <p v-if="actionError" class="callout bad" role="alert" data-test="share-action-error"><Icon name="alert" size="sm" /><span>{{ actionError }}</span></p>

      <div class="acts">
        <template v-if="share">
          <button class="btn ghost stop" type="button" :disabled="busy" data-test="stop-sharing" @click="revokeLink"><Icon name="stop" size="sm" />{{ busyWith('stopping') ? m.stoppingSharing : m.stopSharing }}</button>
          <a class="btn" :href="shareHref" target="_blank" rel="noopener noreferrer" data-test="open-shared-plan"><Icon name="external" size="sm" />{{ m.openShared }}</a>
          <button :class="['btn', { primary: hasUnsavedChoices }]" type="button" :disabled="busy || !hasUnsavedChoices" data-test="save-share-options" @click="saveChoices">{{ busyWith('updating') ? m.savingChoices : m.saveChoices }}</button>
        </template>
        <template v-else>
          <button ref="closeButton" class="btn" type="button" :disabled="busy" @click="emit('close')">{{ m.cancel }}</button>
          <button class="btn primary" type="button" :disabled="busy" data-test="create-share-link" @click="createLink">{{ busyWith('creating') ? m.creatingLink : m.createLink }}</button>
        </template>
      </div>
    </template>
  </ModalDialog>
</template>

<style scoped>
.share-modal { width: min(560px, calc(100vw - 24px)); }
.failed-body { display: grid; gap: 8px; justify-items: start; }
.failed-body p { margin: 0; }
.share-skeleton { display: grid; gap: 16px; min-height: 180px; }
.url-row { display: flex; gap: 8px; }
.url-row .input { flex: 1; min-width: 0; font-size: var(--fs-sm); }
.note { margin: 0; font-size: var(--fs-sm); color: var(--ink-2); }
.choices { display: grid; gap: 12px; }
.under-check { margin: 4px 0 0 28px; min-height: 2lh; }
.stop { margin-right: auto; color: color-mix(in oklab, var(--bad) 85%, var(--ink)); }
@media (max-width: 520px) { .url-row { flex-direction: column; } .acts > * { flex: 1 1 100%; } .stop { margin-right: 0; order: 3; } }
</style>
