<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { newestOnly, reportFailure, useAttempt } from '../async-load.js';
import { useAuth } from '../auth/store.js';
import CopyButton from '../components/CopyButton.vue';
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
const copyFailed = ref(false);
const urlInput = ref<HTMLInputElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);

const loads = newestOnly();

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

function applyShare(next: PlanShare | null): void {
  share.value = next;
  showName.value = next?.showName ?? false;
  showTranscriptChecks.value = next?.showTranscriptChecks ?? false;
}

async function loadState(): Promise<void> {
  const isNewest = loads.start();
  status.value = 'loading';
  clearError();
  copyFailed.value = false;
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
      copyFailed.value = false;
      return;
    }
    void loadState();
  },
  { immediate: true },
);

onBeforeUnmount(loads.drop);

async function createLink(): Promise<void> {
  if (busy.value) return;
  pending.value = 'creating';
  copyFailed.value = false;
  const created = await run('Creating the share link', async () => {
    applyShare(await updatePlanShare(props.planId, { showName: showName.value, showTranscriptChecks: showTranscriptChecks.value }));
    toast.show(m.value.createdToast);
  });
  if (created) await focusOnceShown(() => document.querySelector<HTMLElement>('[data-test="copy-share-link"]'));
}

async function saveChoices(): Promise<void> {
  if (!share.value || busy.value || !hasUnsavedChoices.value) return;
  pending.value = 'updating';
  await run('Updating the share link', async () => {
    applyShare(await updatePlanShare(props.planId, { showName: showName.value, showTranscriptChecks: showTranscriptChecks.value }));
    toast.show(m.value.savedToast);
  });
}

function selectLink(): void {
  copyFailed.value = true;
  urlInput.value?.focus();
  urlInput.value?.select();
}

async function revokeLink(): Promise<void> {
  if (busy.value) return;
  pending.value = 'stopping';
  copyFailed.value = false;
  const stopped = await run('Stopping the share link', async () => {
    await stopPlanShare(props.planId);
    applyShare(null);
    toast.show(m.value.stoppedToast);
  });
  if (stopped) await focusOnceShown(() => closeButton.value);
}

async function focusOnceShown(target: () => HTMLElement | null): Promise<void> {
  await nextTick();
  target()?.focus();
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
          <CopyButton :text="shareUrl" :label="m.copyLink" data-test="copy-share-link" @copied="copyFailed = false" @failed="selectLink" />
        </div>
        <StatusRegion>
          <p v-if="copyFailed" class="note" data-test="copy-fallback-notice">{{ m.copyFallback }}</p>
        </StatusRegion>
      </div>
      <p class="note" data-test="share-anyone-note">{{ m.linkAnyoneNote }}</p>

      <div class="choices">
        <label class="check"><input v-model="showName" type="checkbox" :disabled="busy" data-test="share-show-name" /><span>{{ displayNameLabel }}</span></label>
        <div>
          <label class="check"><input v-model="showTranscriptChecks" type="checkbox" :disabled="busy" :aria-describedby="showTranscriptChecks ? 'share-checks-note' : undefined" data-test="share-show-transcript-checks" /><span>{{ m.showTranscriptChecks }}</span></label>
          <p v-if="showTranscriptChecks" id="share-checks-note" class="note under-check" role="note" data-test="transcript-checks-warning">{{ m.transcriptPrivacyWarning }}</p>
        </div>
      </div>

      <p v-if="actionError" class="callout bad" role="alert" data-test="share-action-error"><Icon name="alert" size="sm" /><span>{{ actionError }}</span></p>

      <div class="acts">
        <template v-if="share">
          <button class="btn leave stop" type="button" :disabled="busy" data-test="stop-sharing" @click="revokeLink"><Icon :name="busyWith('stopping') ? 'refresh' : 'stop'" size="sm" :class="{ spin: busyWith('stopping') }" />{{ m.stopSharing }}</button>
          <a class="btn" :href="shareHref" target="_blank" rel="noopener noreferrer" data-test="open-shared-plan"><Icon name="external" size="sm" />{{ m.openShared }}</a>
          <button :class="['btn', { primary: hasUnsavedChoices }]" type="button" :disabled="busy || !hasUnsavedChoices" data-test="save-share-options" @click="saveChoices"><Icon :name="busyWith('updating') ? 'refresh' : 'check'" size="sm" :class="{ spin: busyWith('updating') }" />{{ m.saveChoices }}</button>
        </template>
        <template v-else>
          <button ref="closeButton" class="btn" type="button" :disabled="busy" @click="emit('close')">{{ m.cancel }}</button>
          <button class="btn primary" type="button" :disabled="busy" data-test="create-share-link" @click="createLink"><Icon :name="busyWith('creating') ? 'refresh' : 'globe'" size="sm" :class="{ spin: busyWith('creating') }" />{{ m.createLink }}</button>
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
.url-row .input { flex: 1; min-width: 0; }
.note { margin: 0; font-size: var(--fs-sm); color: var(--ink-2); }
.choices { display: grid; gap: 12px; }
.under-check { margin: 4px 0 0 28px; }
.stop { margin-right: auto; }
@media (max-width: 520px) { .url-row { flex-direction: column; } .acts > * { flex: 1 1 100%; } .acts .primary { order: -1; } .stop { margin-right: 0; order: 3; } }
</style>
