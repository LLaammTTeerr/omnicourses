<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
import { statusOf } from '../api.js';
import { newestOnly, reportFailure, useAttempt } from '../async-load.js';
import { useAuth } from '../auth/store.js';
import ModalDialog from '../components/ModalDialog.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { formatDateTime, useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { useToast } from '../shell/toast.js';
import { focusOnceRendered, runThenFocus } from '../focus.js';
import { fetchPlanShare, sharedPlanPath, sharedPlanUrl, stopPlanShare, updatePlanShare, type PlanShare, type SharePlanBody } from './api.js';
import { SHARING_MESSAGES } from './messages.js';

const COPY_FEEDBACK_MS = 2_000;
const PLAN_GONE_STATUS = 404;

type Choice = keyof SharePlanBody;
type SavedShare = Omit<PlanShare, Choice> & Record<Choice, boolean | null>;

const props = defineProps<{ open: boolean; planId: string; planName: string }>();
const emit = defineEmits<{ close: [] }>();

const auth = useAuth();
const locale = useLocale();
const toast = useToast();
const m = useMessages(SHARING_MESSAGES);

const status = ref<'idle' | 'loading' | 'loaded' | 'failed' | 'gone'>('idle');
const share = shallowRef<SavedShare | null>(null);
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
const privacyWarning = ref<HTMLElement | null>(null);

const loads = newestOnly();
let copyTimer: ReturnType<typeof setTimeout> | undefined;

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

function forgetSavedChoices(sent: SharePlanBody): void {
  if (!share.value) return;
  const unknown = Object.fromEntries(Object.keys(sent).map((choice) => [choice, null]));
  share.value = { ...share.value, ...unknown };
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
    if (!isNewest() || !reportFailure('Loading the plan share', e)) return;
    if (statusOf(e) === PLAN_GONE_STATUS) showPlanGone();
    else status.value = 'failed';
  }
}
const title = ref<HTMLHeadingElement | null>(null);
function showPlanGone(): void {
  applyShare(null);
  status.value = 'gone';
  void focusOnceRendered(title);
}
const retryLoad = runThenFocus(loadState, title);

watch(
  [() => props.open, () => props.planId],
  ([open]) => {
    applyShare(null);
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

watch(hasUnsavedChoices, (unsaved) => {
  if (unsaved) clearCopyFeedback();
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
  loads.drop();
  clearCopyFeedback();
});

const mayDropChoices = () => !hasUnsavedChoices.value || !auth.signedIn || window.confirm(m.value.discardChoices);
onBeforeRouteLeave(mayDropChoices);
onBeforeRouteUpdate(mayDropChoices);

function close(): void {
  if (mayDropChoices()) emit('close');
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

async function createLink(): Promise<void> {
  if (busy.value) return;
  pending.value = 'creating';
  clearCopyFeedback();
  const created = await attempt('Creating the share link', async () => {
    applyShare(await updatePlanShare(props.planId, { showName: showName.value, showTranscriptChecks: showTranscriptChecks.value }));
    toast.show(m.value.createdToast);
  });
  if (created) await focusOnceShown(copyButton);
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
  if (saved) await focusOnceShown(copyButton);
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
  const stopped = await attempt('Stopping the share link', async () => {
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
  <ModalDialog
    class="share-modal"
    :open="open"
    labelledby="share-plan-title"
    :describedby="status === 'gone' ? undefined : 'share-plan-lead'"
    :busy="busy"
    data-test="share-dialog"
    @close="close"
  >
    <div class="modal-head">
      <div>
        <h2 id="share-plan-title" ref="title" tabindex="-1">{{ m.dialogTitle }}</h2>
        <p v-if="status !== 'gone'" id="share-plan-lead" class="t2 small">{{ share ? planName : m.dialogLead(planName) }}</p>
      </div>
      <button
        class="btn sm ghost icon-only"
        type="button"
        :disabled="busy"
        :aria-label="m.close"
        :title="m.close"
        data-test="close-share-dialog"
        @click="close"
      >
        <Icon name="x" size="sm" />
      </button>
    </div>

    <p v-if="status === 'loading'" class="t3" role="status" data-test="share-loading">{{ m.loading }}</p>

    <div v-else-if="status === 'failed'" class="callout bad small" role="alert" data-test="share-load-failed">
      <Icon name="alert" size="sm" />
      <div class="failed-body">
        <p>{{ m.loadFailed }}</p>
        <button class="btn sm" type="button" data-test="share-retry" @click="retryLoad">{{ m.retry }}</button>
      </div>
    </div>

    <p v-else-if="status === 'gone'" class="callout bad small" role="alert" data-test="share-plan-gone">
      <Icon name="alert" size="sm" />
      <span>{{ m.planGone }}</span>
    </p>

    <template v-else-if="status === 'loaded'">
      <div class="box summary-box">
        <b>{{ m.seesHeading }}</b>
        <ul class="small t2">
          <li v-for="(item, i) in m.seesItems" :key="i">{{ item }}</li>
        </ul>
        <b class="never-heading">{{ m.neverShownHeading }}</b>
        <p class="small t2">{{ m.neverShownBody }}</p>
      </div>

      <div class="choices">
        <label class="check">
          <input
            v-model="showName"
            type="checkbox"
            :disabled="busy"
            data-test="share-show-name"
          />
          <span>{{ displayNameLabel }}</span>
        </label>

        <div class="choice-group">
          <label class="check">
            <input
              v-model="showTranscriptChecks"
              type="checkbox"
              :disabled="busy"
              data-test="share-show-transcript-checks"
              @change="revealPrivacyWarning"
            />
            <span>
              <span class="choice-title">{{ m.showTranscriptChecks }}</span>
              <span class="hint block-hint">{{ m.transcriptChecksHint }}</span>
            </span>
          </label>

          <div
            v-if="showTranscriptChecks"
            ref="privacyWarning"
            class="callout warn small privacy-warning"
            role="note"
            data-test="transcript-checks-warning"
          >
            <Icon name="alert" size="sm" />
            <div>
              <b>{{ m.transcriptPrivacyWarningTitle }}</b>
              <p>{{ m.transcriptPrivacyWarning }}</p>
            </div>
          </div>
        </div>
      </div>

      <div v-if="share" class="field link-field" data-test="active-share">
        <div class="link-meta">
          <label for="share-plan-url">{{ m.liveLinkLabel }}</label>
          <span class="xs t3">{{ m.createdOn(formatDateTime(share.createdAt, locale.lang)) }}</span>
        </div>
        <div class="url-row">
          <input
            id="share-plan-url"
            ref="urlInput"
            class="input mono"
            type="text"
            readonly
            :disabled="hasUnsavedChoices"
            :value="shareUrl"
            data-test="share-url"
            @focus="($event.target as HTMLInputElement).select()"
          />
          <button ref="copyButton" class="btn" type="button" :disabled="hasUnsavedChoices" data-test="copy-share-link" @click="copyLink">
            <Icon :name="copied ? 'check' : 'copy'" size="sm" />{{ copied ? m.copiedLink : m.copyLink }}
          </button>
        </div>
        <StatusRegion>
          <p v-if="hasUnsavedChoices" class="hint" data-test="unsaved-choices-notice">{{ m.saveToUseLink }}</p>
          <p v-else-if="copyNotice" class="hint" data-test="copy-fallback-notice">{{ copyNotice }}</p>
        </StatusRegion>
        <p class="hint">{{ m.linkAnyoneNote }}</p>
        <div class="link-acts">
          <a
            class="btn sm"
            :href="hasUnsavedChoices ? undefined : shareHref"
            :aria-disabled="hasUnsavedChoices || undefined"
            target="_blank"
            rel="noopener noreferrer"
            data-test="open-shared-plan"
          >
            <Icon name="external" size="sm" />{{ m.openShared }}
          </a>
          <button class="btn sm danger" type="button" :disabled="busy" data-test="stop-sharing" @click="revokeLink">
            <Icon name="lock" size="sm" />{{ busyWith('stopping') ? m.stoppingSharing : m.stopSharing }}
          </button>
        </div>
      </div>

      <div v-else class="callout info small" role="note" data-test="share-anyone-note">
        <Icon name="info" size="sm" />
        <p>{{ m.linkAnyoneNote }}</p>
      </div>

      <p v-if="actionError" class="callout bad small" role="alert" data-test="share-action-error">
        <Icon name="alert" size="sm" />
        <span>{{ actionError }}</span>
      </p>

      <div class="acts share-acts">
        <button ref="closeButton" class="btn" type="button" :disabled="busy" @click="close">{{ m.close }}</button>
        <button v-if="share" class="btn primary" type="button" :disabled="busy || !hasUnsavedChoices" data-test="save-share-options" @click="saveChoices">
          {{ busyWith('updating') ? m.savingChoices : m.saveChoices }}
        </button>
        <button v-else class="btn primary" type="button" :disabled="busy" data-test="create-share-link" @click="createLink">
          <Icon name="globe" size="sm" />{{ busyWith('creating') ? m.creatingLink : m.createLink }}
        </button>
      </div>
    </template>
  </ModalDialog>
</template>

<style scoped>
.share-modal {
  width: min(560px, calc(100vw - 24px));
}
.share-modal[open] {
  display: flex;
  flex-direction: column;
  scroll-padding: 24px 0 72px;
}
.share-modal:has(.share-acts) {
  padding-bottom: 0;
}
.modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.modal-head p {
  margin-top: 4px;
}
.failed-body {
  display: grid;
  gap: 8px;
  justify-items: start;
}
.summary-box {
  display: grid;
  gap: 6px;
}
.summary-box ul {
  margin: 0;
  padding-left: 18px;
  display: grid;
  gap: 3px;
}
.never-heading {
  margin-top: 4px;
}
.choices {
  display: grid;
  gap: 12px;
}
.choice-group {
  display: grid;
  gap: 8px;
}
.choices .check span {
  overflow-wrap: anywhere;
}
.choice-title {
  display: block;
}
.block-hint {
  display: block;
  margin-top: 2px;
}
.privacy-warning {
  border-color: color-mix(in oklab, var(--warn) 45%, var(--edge));
}
.privacy-warning p {
  margin-top: 2px;
}
.link-field {
  gap: 6px;
}
.link-meta {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.link-meta label {
  font-weight: 650;
  font-size: 13.5px;
}
.url-row {
  display: flex;
  gap: 8px;
  align-items: stretch;
}
.url-row .input {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 12.5px;
}
.link-acts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.share-acts {
  position: sticky;
  bottom: 0;
  order: 1;
  margin: 0 -24px;
  padding: 12px 24px;
  background: var(--surface);
}
.share-acts::before {
  content: '';
  position: absolute;
  inset: auto 0 100%;
  height: 20px;
  background: linear-gradient(transparent, var(--surface));
  pointer-events: none;
}
@media (max-width: 520px) {
  .url-row {
    flex-direction: column;
  }
}
</style>
