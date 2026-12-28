<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
import { statusOf } from '../api.js';
import { newestOnly, reportFailure, useAttempt } from '../async-load.js';
import { useAuth } from '../auth/store.js';
import CopyButton from '../components/CopyButton.vue';
import { vBusy } from '../components/busy.js';
import { chordHint } from '../components/key-hint.js';
import LoadSwap from '../components/LoadSwap.vue';
import ModalDialog from '../components/ModalDialog.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { useToast } from '../shell/toast.js';
import { fetchPlanShare, sharedPlanPath, sharedPlanUrl, stopPlanShare, updatePlanShare, type PlanShare, type SharePlanBody } from './api.js';
import { SHARING_MESSAGES } from './messages.js';

const TITLE_ID = 'share-plan-title';
const LEAD_ID = 'share-plan-lead';
const QUESTION_ID = 'share-discard-question';
const PLAN_GONE_STATUS = 404;

type Choice = keyof SharePlanBody;
type SavedShare = Omit<PlanShare, Choice> & Record<Choice, boolean | null>;

const props = defineProps<{ open: boolean; planId: string; planName: string }>();
const emit = defineEmits<{ close: [] }>();

const auth = useAuth();
const toast = useToast();
const m = useMessages(SHARING_MESSAGES);

const status = ref<'idle' | 'loading' | 'loaded' | 'failed' | 'gone'>('idle');
const share = shallowRef<SavedShare | null>(null);
const showName = ref(false);
const showTranscriptChecks = ref(false);
const pending = ref<'creating' | 'updating' | 'stopping' | null>(null);
const { busy, error: actionError, clearError, run } = useAttempt(() => m.value.actionFailed);
const busyWith = (kind: typeof pending.value) => busy.value && pending.value === kind;
const copyFailed = ref(false);
const urlInput = ref<HTMLInputElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);
const privacyWarning = ref<HTMLElement | null>(null);
const keepButton = ref<HTMLButtonElement | null>(null);
const answerQuestion = shallowRef<((discard: boolean) => void) | null>(null);
let focusedBeforeQuestion: Element | null = null;

const loads = newestOnly();

const shareUrl = computed(() => (share.value ? sharedPlanUrl(share.value.token) : ''));
const shareHref = computed(() => (share.value ? sharedPlanPath(share.value.token) : ''));
const hasUnsavedChoices = computed(
  () =>
    share.value !== null &&
    (showName.value !== share.value.showName || showTranscriptChecks.value !== share.value.showTranscriptChecks),
);
const changedChoices = computed(() => ({
  ...(showName.value !== share.value?.showName && { showName: showName.value }),
  ...(showTranscriptChecks.value !== share.value?.showTranscriptChecks && { showTranscriptChecks: showTranscriptChecks.value }),
}));
const displayNameLabel = computed(() => {
  const name = auth.user?.displayName?.trim();
  return name ? m.value.showNameWith(name) : m.value.showName;
});

function applyShare(next: PlanShare | null): void {
  share.value = next;
  showName.value = next?.showName ?? false;
  showTranscriptChecks.value = next?.showTranscriptChecks ?? false;
}

function forgetSavedChoices(sent: SharePlanBody): void {
  if (!share.value) return;
  const unknown = Object.fromEntries(Object.keys(sent).map((choice) => [choice, null]));
  share.value = { ...share.value, ...unknown };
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
    if (!isNewest() || !reportFailure('Loading the plan share', e)) return;
    if (statusOf(e) === PLAN_GONE_STATUS) showPlanGone();
    else status.value = 'failed';
  }
}

function focusTitle(): void {
  const title = document.getElementById(TITLE_ID);
  if (!title) return;
  title.tabIndex = -1;
  title.focus();
}
function showPlanGone(): void {
  applyShare(null);
  status.value = 'gone';
  void nextTick(focusTitle);
}
function retryLoad(): void {
  void loadState();
  focusTitle();
}

watch(
  [() => props.open, () => props.planId],
  ([open]) => {
    settleQuestion(false);
    applyShare(null);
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

watch(hasUnsavedChoices, (unsaved) => {
  if (unsaved) copyFailed.value = false;
  else settleQuestion(false);
});

async function revealPrivacyWarning(): Promise<void> {
  await nextTick();
  privacyWarning.value?.scrollIntoView?.({ block: 'nearest' });
}

function warnBeforeUnload(event: BeforeUnloadEvent): void {
  if (hasUnsavedChoices.value && auth.signedIn) event.preventDefault();
}

onMounted(() => window.addEventListener('beforeunload', warnBeforeUnload));
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', warnBeforeUnload);
  settleQuestion(false);
  loads.drop();
});

function settleQuestion(discard: boolean): void {
  answerQuestion.value?.(discard);
  answerQuestion.value = null;
}
function mayDropChoices(): true | Promise<boolean> {
  if (!hasUnsavedChoices.value || !auth.signedIn) return true;
  if (!answerQuestion.value) focusedBeforeQuestion = document.activeElement;
  settleQuestion(false);
  const answer = new Promise<boolean>((resolve) => (answerQuestion.value = resolve));
  void focusOnceShown(() => keepButton.value);
  return answer;
}
onBeforeRouteLeave(mayDropChoices);
onBeforeRouteUpdate(mayDropChoices);

function keepEditing(): void {
  settleQuestion(false);
  void focusOnceShown(() => (focusedBeforeQuestion instanceof HTMLElement && focusedBeforeQuestion.isConnected ? focusedBeforeQuestion : closeButton.value));
}

function close(): void {
  const answer = mayDropChoices();
  if (answer === true) emit('close');
  else void answer.then((discard) => discard && emit('close'));
}

function attempt(what: string, action: () => Promise<void>): Promise<boolean> {
  return run(what, async () => {
    try {
      await action();
    } catch (e) {
      if (statusOf(e) !== PLAN_GONE_STATUS) throw e;
      showPlanGone();
    }
  });
}

const copyLinkButton = () => document.querySelector<HTMLElement>('[data-test="copy-share-link"]');

async function createLink(): Promise<void> {
  if (busy.value) return;
  pending.value = 'creating';
  copyFailed.value = false;
  const created = await attempt('Creating the share link', async () => {
    applyShare(await updatePlanShare(props.planId, { showName: showName.value, showTranscriptChecks: showTranscriptChecks.value }));
    toast.show(m.value.createdToast);
  });
  if (created) await focusOnceShown(copyLinkButton);
}

async function saveChoices(): Promise<void> {
  if (!share.value || busy.value || !hasUnsavedChoices.value) return;
  pending.value = 'updating';
  const sent = changedChoices.value;
  const saved = await attempt('Updating the share link', async () => {
    try {
      applyShare(await updatePlanShare(props.planId, sent));
    } catch (e) {
      forgetSavedChoices(sent);
      throw e;
    }
    toast.show(m.value.savedToast);
  });
  if (saved) await focusOnceShown(copyLinkButton);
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
  const stopped = await attempt('Stopping the share link', async () => {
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
  <ModalDialog class="share-modal" :open="open" :labelledby="TITLE_ID" :title="m.dialogTitle" :describedby="status === 'gone' ? undefined : LEAD_ID" :busy="busy" :dirty="hasUnsavedChoices" data-test="share-dialog" @close="close">
    <template v-if="status !== 'gone'" #subtitle><span :id="LEAD_ID">{{ planName }}</span></template>
    <div v-if="status === 'failed'" class="callout bad" role="alert" data-test="share-load-failed">
      <Icon name="alert" size="sm" />
      <div class="failed-body">
        <p>{{ m.loadFailed }}</p>
        <button class="btn sm" type="button" data-test="share-retry" @click="retryLoad">{{ m.retry }}</button>
      </div>
    </div>
    <p v-else-if="status === 'gone'" class="callout bad" role="alert" data-test="share-plan-gone"><Icon name="alert" size="sm" /><span>{{ m.planGone }}</span></p>
    <LoadSwap v-else-if="status !== 'loaded'" status="loading" :failed-text="m.loadFailed">
      <template #skeleton><div class="share-skeleton" data-test="share-loading"><Skeleton :lines="2" /><Skeleton shape="block" height="96px" /></div></template>
    </LoadSwap>

    <template v-else>
      <div v-if="share" class="field" data-test="active-share">
        <label class="label" for="share-plan-url">{{ m.liveLinkLabel }}</label>
        <div class="url-row">
          <input id="share-plan-url" ref="urlInput" class="input" type="text" readonly :disabled="hasUnsavedChoices" :value="shareUrl" data-test="share-url" @focus="($event.target as HTMLInputElement).select()" />
          <CopyButton :key="hasUnsavedChoices ? 'held' : 'ready'" :text="shareUrl" :label="m.copyLink" :disabled="hasUnsavedChoices" data-test="copy-share-link" @copied="copyFailed = false" @failed="selectLink" />
        </div>
        <StatusRegion class="link-notice">
          <p v-if="hasUnsavedChoices" class="note" data-test="unsaved-choices-notice">{{ m.saveToUseLink }}</p>
          <p v-else-if="copyFailed" class="note" data-test="copy-fallback-notice">{{ m.copyFallback(chordHint('C')) }}</p>
        </StatusRegion>
        <div class="link-acts">
          <a class="btn sm" :href="hasUnsavedChoices ? undefined : shareHref" :aria-disabled="hasUnsavedChoices || undefined" target="_blank" rel="noopener noreferrer" data-test="open-shared-plan"><Icon name="external" size="sm" />{{ m.openShared }}</a>
          <button class="btn sm leave" type="button" v-busy="busy" data-test="stop-sharing" @click="revokeLink"><Icon :name="busyWith('stopping') ? 'refresh' : 'stop'" size="sm" :class="{ spin: busyWith('stopping') }" />{{ m.stopSharing }}</button>
        </div>
      </div>
      <p class="note" data-test="share-anyone-note">{{ m.linkAnyoneNote }}</p>

      <div class="choices">
        <label class="check"><input v-model="showName" type="checkbox" :disabled="busy" data-test="share-show-name" /><span>{{ displayNameLabel }}</span></label>
        <div>
          <label class="check"><input v-model="showTranscriptChecks" type="checkbox" :disabled="busy" :aria-describedby="showTranscriptChecks ? 'share-checks-note' : undefined" data-test="share-show-transcript-checks" @change="revealPrivacyWarning" /><span>{{ m.showTranscriptChecks }}</span></label>
          <p v-if="showTranscriptChecks" id="share-checks-note" ref="privacyWarning" class="note under-check" role="note" data-test="transcript-checks-warning">{{ m.transcriptPrivacyWarning }}</p>
        </div>
      </div>

      <p v-if="actionError" class="callout bad" role="alert" data-test="share-action-error"><Icon name="alert" size="sm" /><span>{{ actionError }}</span></p>

      <div v-if="answerQuestion" class="acts share-acts asking" role="group" :aria-labelledby="QUESTION_ID" data-test="share-discard-question">
        <p :id="QUESTION_ID">{{ m.discardChoices }}</p>
        <button ref="keepButton" class="btn" type="button" autofocus :aria-describedby="QUESTION_ID" data-test="share-keep-editing" @click="keepEditing">{{ m.keepEditing }}</button>
        <button class="btn danger" type="button" data-test="share-discard" @click="settleQuestion(true)">{{ m.discard }}</button>
      </div>
      <div v-else class="acts share-acts">
        <button ref="closeButton" class="btn" type="button" v-busy="busy" @click="close">{{ share ? m.close : m.cancel }}</button>
        <button v-if="share" :class="['btn', { primary: hasUnsavedChoices }]" type="button" :disabled="!hasUnsavedChoices" v-busy="busy" data-test="save-share-options" @click="saveChoices"><Icon :name="busyWith('updating') ? 'refresh' : 'check'" size="sm" :class="{ spin: busyWith('updating') }" />{{ m.saveChoices }}</button>
        <button v-else class="btn primary" type="button" v-busy="busy" data-test="create-share-link" @click="createLink"><Icon :name="busyWith('creating') ? 'refresh' : 'globe'" size="sm" :class="{ spin: busyWith('creating') }" />{{ m.createLink }}</button>
      </div>
    </template>
  </ModalDialog>
</template>

<style scoped>
.share-modal { --side: 22px; width: min(560px, calc(100vw - 24px)); scroll-padding: 80px 0 104px; }
.share-modal :deep(.dialog-body) { display: flex; flex-direction: column; }
.share-modal:has(.share-acts) :deep(.dialog-body) { padding-bottom: 0; }
.failed-body { display: grid; gap: 8px; justify-items: start; }
.failed-body p { margin: 0; }
.share-skeleton { display: grid; gap: 16px; min-height: 180px; }
.url-row { display: flex; gap: 8px; }
.url-row .input { flex: 1; min-width: 0; }
.field > .link-notice { position: static; min-height: 1.5em; font-size: var(--fs-sm); line-height: 1.5; }
.link-acts { display: flex; flex-wrap: wrap; gap: 8px; }
.note { margin: 0; font-size: var(--fs-sm); color: var(--ink-2); }
.choices { display: grid; gap: 12px; }
.choices .check span { min-width: 0; overflow-wrap: anywhere; }
.under-check { margin: 4px 0 0 28px; }
.share-acts { position: sticky; bottom: 0; z-index: 1; margin: 0 calc(-1 * var(--side)); padding: 12px var(--side) 32px; border-top: 1px solid var(--line); background: var(--surface); }
.share-acts.asking { gap: 6px 10px; padding-block: 6px 12px; }
.asking > p { flex: 1 1 100%; margin: 0; font-size: var(--fs-sm); font-weight: 600; line-height: 20px; }
.asking > .btn { flex: 1 1 0; }
@media (max-width: 620px) { .share-modal { --side: 16px; } }
@media (max-width: 520px) { .url-row { flex-direction: column; } }
</style>
