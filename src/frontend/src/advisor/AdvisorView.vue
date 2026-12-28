<script setup lang="ts">
import { computed, nextTick, onScopeDispose, ref, shallowRef, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { reportFailure, useAsyncLoad } from '../async-load.js';
import { useAuth } from '../auth/store.js';
import { focusOnceRendered, runThenFocus } from '../focus.js';
import { useLocale, useMessages } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import { fetchPlans } from '../plans/api.js';
import Icon from '../shell/Icon.vue';
import AnswerCard from './AnswerCard.vue';
import {
  ADVISOR_LIMITS,
  ask,
  askFailure,
  conversation,
  countedLength,
  fetchConsent,
  grantConsent,
  refersToPlans,
  secondsToWait,
  shownBadge,
  spokenText,
  withdrawConsent,
  type AdvisorAnswer,
  type AdvisorConsent,
  type AskFailure,
} from './api.js';
import ConsentCard from './ConsentCard.vue';
import { ADVISOR_MESSAGES } from './messages.js';

interface Turn {
  id: number;
  question: string;
  state: 'pending' | 'answered' | 'stopped';
  answer: AdvisorAnswer | null;
}

interface Conversation {
  id: number;
  turns: Turn[];
  draft: string;
  failure: AskFailure | null;
  waitSeconds: number;
}

const MAX_CONVERSATIONS = 5;
const COUNT_SHOWN_FROM = 0.9 * ADVISOR_LIMITS.questionLength;

const auth = useAuth();
const locale = useLocale();
const m = useMessages(ADVISOR_MESSAGES);
usePageTitle(() => m.value.title);

const accountSession = ref(0);
const consent = useAsyncLoad('the advisor consent', () => (auth.user ? fetchConsent() : Promise.resolve(null)), accountSession, { oldData: 'dropped with its key' });
const savingConsent = ref(false);
const consentUnsaved = ref(false);
const consentError = computed(() => (consentUnsaved.value ? m.value.consentSaveFailed : null));
const declined = ref(false);
let consentSaves = 0;
const consented = computed(() => consent.data.value?.consented === true);
const choosing = computed(() => consent.data.value?.consented === false && !declined.value);

let nextConversationId = 1;
let nextTurnId = 0;
const emptyConversation = (): Conversation => ({ id: nextConversationId++, turns: [], draft: '', failure: null, waitSeconds: 0 });
const chat = ref(emptyConversation());
const chats = ref([chat.value]);
const announcement = ref('');
const planNames = ref<ReadonlyMap<string, string>>(new Map());
const box = ref<HTMLTextAreaElement | null>(null);
const heading = ref<HTMLHeadingElement | null>(null);
const shareButton = ref<HTMLButtonElement | null>(null);
const stopSharingButton = ref<HTMLButtonElement | null>(null);
const questionLength = computed(() => countedLength(chat.value.draft.trim()));
const shownLength = computed(() => Math.max(chat.value.draft.length, questionLength.value));
const tooLong = computed(() => questionLength.value > ADVISOR_LIMITS.questionLength);
const running = shallowRef<AbortController | null>(null);
const pending = computed(() => running.value !== null);
const conversationLocked = computed(() => pending.value || savingConsent.value);

async function saveConsent(action: () => Promise<AdvisorConsent>): Promise<boolean> {
  if (!auth.user || savingConsent.value) return false;
  const session = accountSession.value;
  consentSaves++;
  savingConsent.value = true;
  consentUnsaved.value = false;
  try {
    const saved = await action();
    if (session !== accountSession.value) return false;
    if (consented.value && !saved.consented) {
      clearConversations();
      declined.value = true;
    }
    consent.data.value = saved;
    return true;
  } catch (error) {
    if (session === accountSession.value && reportFailure('Saving the advisor consent', error)) consentUnsaved.value = true;
    return false;
  } finally {
    if (session === accountSession.value) savingConsent.value = false;
  }
}

const retryConsent = runThenFocus(consent.reload, heading);

async function agree(): Promise<void> {
  if (await saveConsent(grantConsent)) await focusOnceRendered(box);
}

function later(): void {
  declined.value = true;
  void focusOnceRendered(box);
}

async function toggleSharing(): Promise<void> {
  if (!consented.value) {
    if (await saveConsent(grantConsent)) await focusOnceRendered(stopSharingButton);
  } else if (await saveConsent(withdrawConsent)) {
    await focusOnceRendered(shareButton);
  }
}

async function shareFrom(turn: Turn): Promise<void> {
  const current = chat.value;
  if (pending.value || !(await saveConsent(grantConsent)) || current !== chat.value) return;
  if (!current.draft) current.draft = turn.question;
  box.value?.focus();
}

const reveal = (turn: Turn) => nextTick(() => document.getElementById(`advisor-turn-${turn.id}`)?.scrollIntoView?.({ block: 'start' }));

async function loadPlanNames(): Promise<void> {
  const session = accountSession.value;
  try {
    const { plans } = await fetchPlans();
    if (session !== accountSession.value) return;
    planNames.value = new Map(plans.map((p) => [p.id, p.name]));
  } catch (error) {
    reportFailure('Loading the plan names', error);
  }
}

async function refreshConsent(): Promise<void> {
  const session = accountSession.value;
  const savesBefore = consentSaves;
  try {
    const latest = await fetchConsent();
    if (session !== accountSession.value || savesBefore !== consentSaves) return;
    if (!latest.consented) declined.value = true;
    consent.data.value = latest;
  } catch (error) {
    reportFailure('Reading the advisor consent again', error);
  }
}

async function send(): Promise<void> {
  const current = chat.value;
  const question = current.draft.trim();
  if (!question || tooLong.value || conversationLocked.value || !auth.user || !consent.data.value || choosing.value) return;
  const earlier = current.turns.flatMap((t) => (t.state === 'answered' && t.answer ? [{ question: t.question, answer: t.answer }] : []));
  current.turns.push({ id: nextTurnId++, question, state: 'pending', answer: null });
  const turn = current.turns.at(-1)!;
  current.draft = '';
  current.failure = null;
  announcement.value = m.value.checking;
  void reveal(turn);
  const controller = (running.value = new AbortController());
  try {
    const answer = await ask({ language: locale.lang, messages: conversation(earlier, question) }, controller.signal);
    if (running.value !== controller) return;
    controller.signal.throwIfAborted();
    turn.answer = answer;
    turn.state = 'answered';
    announcement.value = [spokenText(answer, m.value.planFallback), shownBadge(answer)].filter(Boolean).join(' ');
    if (refersToPlans(answer)) void loadPlanNames();
    void refreshConsent();
    void reveal(turn);
  } catch (error) {
    if (running.value !== controller) return;
    if (controller.signal.aborted) {
      turn.state = 'stopped';
      announcement.value = m.value.stopped;
      return;
    }
    current.turns = current.turns.filter((t) => t !== turn);
    current.draft = question;
    announcement.value = '';
    if (!reportFailure('Asking the advisor chat', error)) return;
    current.failure = askFailure(error);
    current.waitSeconds = secondsToWait(error);
    void nextTick(() => document.getElementById('advisor-failure')?.scrollIntoView?.({ block: 'center' }));
  } finally {
    if (running.value === controller) running.value = null;
  }
}

function onEnter(event: KeyboardEvent): void {
  if (event.shiftKey || event.isComposing) return;
  event.preventDefault();
  void send();
}

const submit = runThenFocus(send, box);

const stop = runThenFocus(() => running.value?.abort(), box);

function useExample(question: string): void {
  if (conversationLocked.value) return;
  chat.value.draft = question;
  box.value?.focus();
}

function openConversation(item: Conversation): void {
  if (conversationLocked.value || chat.value.id === item.id) return;
  chat.value = item;
  announcement.value = '';
  void focusOnceRendered(box);
}

const isBlank = (item: Conversation): boolean => !item.turns.length && !item.draft;

function newConversation(): void {
  if (conversationLocked.value) return;
  const blank = chats.value.find(isBlank);
  if (blank) {
    openConversation(blank);
    box.value?.focus();
    return;
  }
  const item = emptyConversation();
  chats.value = [...chats.value, item].slice(-MAX_CONVERSATIONS);
  openConversation(item);
}

function clearConversations(): void {
  running.value?.abort();
  running.value = null;
  nextConversationId = 1;
  chat.value = emptyConversation();
  chats.value = [chat.value];
  planNames.value = new Map();
  announcement.value = '';
}

watch(
  () => auth.user?.id,
  () => {
    accountSession.value++;
    consent.data.value = null;
    savingConsent.value = false;
    consentUnsaved.value = false;
    declined.value = false;
    clearConversations();
  },
  { flush: 'sync' },
);

onScopeDispose(() => {
  accountSession.value++;
  clearConversations();
});

const failureText = computed(() => {
  if (chat.value.failure === 'daily_limit') return { title: m.value.dailyLimitTitle, text: m.value.dailyLimitText };
  if (chat.value.failure === 'rate_limited') return { title: m.value.rateLimitedTitle, text: m.value.rateLimitedText(chat.value.waitSeconds) };
  if (chat.value.failure === 'unavailable') return { title: m.value.unavailableTitle, text: m.value.unavailableText };
  return { title: m.value.failedTitle, text: m.value.failedText };
});
</script>

<template>
  <div class="advisor">
    <header class="page-head">
      <div>
        <h1 ref="heading" tabindex="-1">{{ m.title }}</h1>
        <p>{{ m.lead }}</p>
      </div>
    </header>

    <p v-if="consent.status.value === 'failed'" class="callout bad" role="alert" data-test="consent-failed">
      {{ m.consentLoadFailed }} <button class="btn sm" type="button" @click="retryConsent">{{ m.retry }}</button>
    </p>
    <ConsentCard v-else-if="choosing" :busy="savingConsent" :error="consentError" @agree="agree" @later="later" />
    <template v-else-if="consent.status.value === 'loaded' && consent.data.value">
      <section v-if="!consented" class="callout warn" aria-labelledby="advisor-general-title" data-test="general-mode">
        <Icon name="info" />
        <div>
          <h2 id="advisor-general-title" class="callout-title">{{ m.generalMode }}</h2>
          <p>{{ m.generalModeText }}</p>
          <button ref="shareButton" class="btn sm" type="button" :disabled="conversationLocked" data-test="toggle-sharing" @click="toggleSharing">{{ m.shareRecord }}</button>
        </div>
      </section>
      <div v-if="consented" class="mode" data-test="mode">
        <span class="chip ok"><Icon name="shield" size="sm" />{{ m.usingRecord }}</span>
        <button ref="stopSharingButton" class="link" type="button" :disabled="savingConsent" data-test="toggle-sharing" @click="toggleSharing">{{ m.stopSharing }}</button>
      </div>
      <p v-if="consentError" class="field-error" role="alert">{{ consentError }}</p>

      <section class="conversations" aria-labelledby="advisor-conversations-title">
        <div class="conversation-heading">
          <h2 id="advisor-conversations-title">{{ m.conversations }}</h2>
          <button
            v-if="chats.length > 1 || chat.turns.length || chat.draft"
            class="btn sm"
            type="button"
            :disabled="conversationLocked"
            :aria-describedby="chats.length === MAX_CONVERSATIONS ? 'advisor-conversation-limit' : undefined"
            data-test="new-conversation"
            @click="newConversation"
          >
            <Icon name="plus" size="sm" />{{ m.newConversation }}
          </button>
        </div>
        <ul class="conversation-list">
          <li v-for="item in chats" :key="item.id">
            <button class="btn sm" type="button" :aria-current="item.id === chat.id ? 'true' : undefined" :disabled="conversationLocked" data-test="conversation" @click="openConversation(item)">
              <span>{{ item.turns[0]?.question || m.conversationNumber(item.id) }}</span>
            </button>
          </li>
        </ul>
        <p v-if="chats.length === MAX_CONVERSATIONS" id="advisor-conversation-limit" class="hint">{{ m.conversationLimit }}</p>
      </section>

      <section v-if="!chat.turns.length" class="empty" aria-labelledby="advisor-empty-title">
        <h2 id="advisor-empty-title">{{ m.emptyTitle }}</h2>
        <p class="t2">{{ m.emptyText }}</p>
        <h3 class="examples-title">{{ m.examplesTitle }}</h3>
        <ul class="examples">
          <li v-for="example in m.examples" :key="example">
            <button type="button" :disabled="conversationLocked" data-test="example" @click="useExample(example)">{{ example }}</button>
          </li>
        </ul>
      </section>

      <ol v-if="chat.turns.length" class="thread" :aria-label="m.title">
        <li v-for="turn in chat.turns" :id="`advisor-turn-${turn.id}`" :key="turn.id" class="turn" data-test="turn">
          <h2 class="question"><span class="sr-only">{{ m.youAsked }}: </span>{{ turn.question }}</h2>
          <div v-if="turn.state === 'pending'" class="checking" data-test="checking">
            <span class="progress" aria-hidden="true"><i /></span>
            <b>{{ m.checking }}</b>
            <span class="t3 small">{{ m.checkingNote }}</span>
          </div>
          <p v-else-if="turn.state === 'stopped'" class="stopped" data-test="stopped">
            <span class="chip">{{ m.stopped }}</span><span class="t2 small">{{ m.stoppedNote }}</span>
          </p>
          <AnswerCard v-else-if="turn.answer" :answer="turn.answer" :sharing="conversationLocked" :plan-names="planNames" @share="shareFrom(turn)" />
        </li>
      </ol>
      <p class="sr-only" role="status" data-test="announcement">{{ announcement }}</p>

      <div v-if="chat.failure" id="advisor-failure" :class="['callout', chat.failure === 'failed' ? 'bad' : 'warn']" role="alert" data-test="failure" :data-failure="chat.failure">
        <Icon :name="chat.failure === 'daily_limit' || chat.failure === 'rate_limited' ? 'clock' : 'alert'" />
        <div>
          <b>{{ failureText.title }}</b>
          <p>{{ failureText.text }}</p>
          <p class="manual">
            <button v-if="chat.failure === 'failed'" class="btn sm" type="button" :disabled="conversationLocked" data-test="ask-again" @click="submit">{{ m.askAgain }}</button>
            <template v-else>
              <RouterLink class="link" :to="{ name: 'guides' }" data-test="manual-guides">{{ m.openGuides }}</RouterLink>
              <RouterLink class="link" :to="{ name: 'explorer' }" data-test="manual-explorer">{{ m.openExplorer }}</RouterLink>
            </template>
          </p>
        </div>
      </div>
      <form class="composer" @submit.prevent="submit">
        <div class="entry">
          <label class="sr-only" for="advisor-question">{{ m.questionLabel }}</label>
          <textarea
            id="advisor-question"
            ref="box"
            v-model="chat.draft"
            class="input"
            rows="2"
            :maxlength="ADVISOR_LIMITS.questionLength"
            :placeholder="m.placeholder"
            :readonly="conversationLocked"
            :aria-invalid="tooLong || undefined"
            :aria-describedby="tooLong ? 'advisor-too-long advisor-caution' : 'advisor-caution'"
            data-test="question"
            @keydown.enter="onEnter"
          />
          <button v-if="pending" class="btn icon-only" type="button" :aria-label="m.stop" :title="m.stop" data-test="stop" @click="$event.detail > 1 || stop()"><Icon name="stop" /></button>
          <button v-else class="btn primary icon-only" type="submit" :aria-label="m.send" :title="m.send" :disabled="savingConsent || tooLong || !chat.draft.trim()" data-test="send"><Icon name="send" /></button>
        </div>
        <p v-if="tooLong" id="advisor-too-long" class="field-error" role="alert" data-test="too-long">{{ m.tooLong }}</p>
        <p id="advisor-caution" class="hint">
          {{ m.caution }} <span class="keys">{{ m.keys }}</span>
          <span v-if="shownLength >= COUNT_SHOWN_FROM" data-test="count">{{ ' ' + m.count(shownLength, ADVISOR_LIMITS.questionLength) }}</span>
        </p>
      </form>
    </template>
  </div>
</template>

<style scoped>
.advisor { --tap-height: 48px; max-width: 76ch; margin: 0 auto; display: grid; gap: 22px; }
.mode { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.mode .chip { max-width: 100%; white-space: normal; overflow-wrap: anywhere; }
.callout-title { font-size: var(--fs-body); }
.callout .btn { margin-top: 10px; }

.conversations { display: grid; gap: 8px; min-width: 0; }
.conversation-heading { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.conversation-heading h2 { font-size: var(--fs-body); }
.conversation-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 10rem), 1fr)); gap: 8px; margin: 0; padding: 0; list-style: none; }
.conversation-list li { min-width: 0; }
.conversation-list .btn { width: 100%; justify-content: flex-start; white-space: normal; }
.conversations .btn { min-height: var(--tap-height); }
.conversation-list .btn span {
  min-width: 0; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; overflow: hidden;
}
.conversation-list .btn[aria-current="true"] { background: var(--hi); border-color: var(--info); font-weight: 600; }

.empty { display: grid; gap: 10px; padding: 8px 0 4px; }
.empty h2 { font-size: var(--fs-2xl); }
.examples-title { margin-top: 8px; font-size: var(--fs-sm); color: var(--ink-3); }
.examples { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; }
.examples button {
  width: 100%; text-align: left; cursor: pointer; padding: 11px 14px; border-radius: var(--r-sm);
  background: var(--surface); border: 1px solid var(--edge-strong); font-weight: 500;
}
.examples button:hover { background: var(--surface-2); }

.thread { margin: 0; padding: 0; list-style: none; display: grid; gap: 30px; }
.turn { display: grid; gap: 14px; scroll-margin-top: 16px; }
.question {
  justify-self: end; max-width: min(85%, 60ch); padding: 10px 14px; border-radius: var(--r) var(--r) var(--r-xs) var(--r);
  background: var(--hi); white-space: pre-line; overflow-wrap: anywhere; font: inherit; letter-spacing: inherit;
}
.checking { display: grid; gap: 4px; }
.progress { display: block; height: 3px; width: 100%; max-width: 220px; border-radius: var(--r-pill); background: var(--surface-3); overflow: hidden; margin-bottom: 6px; }
.progress i { display: block; height: 100%; width: 40%; border-radius: inherit; background: var(--info); animation: sweep 1.4s var(--ease-move) infinite; }
@keyframes sweep {
  from { transform: translateX(-100%); }
  to { transform: translateX(250%); }
}
.stopped { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }

.composer {
  position: sticky; bottom: 0; z-index: 2; display: grid; gap: 8px;
  padding: 12px 0 calc(14px + var(--tabbar-reserve, 0px)); background: var(--bg); border-top: 1px solid var(--edge);
}
.callout p { margin-top: 2px; }
.manual { display: flex; flex-wrap: wrap; gap: 6px 16px; margin-top: 8px; }
.entry { display: flex; gap: 10px; align-items: flex-end; }
.entry .btn { flex: none; min-height: var(--tap-height); width: var(--tap-height); }
textarea { display: block; field-sizing: content; min-height: var(--tap-height); max-height: 40vh; resize: none; line-height: 1.5; overflow-wrap: anywhere; }
@media (max-width: 960px) {
  .advisor:has(:focus-visible) .composer:not(:focus-within) { position: static; }
  .callout .btn { min-height: var(--tap-height); white-space: normal; }
}
@media (max-width: 620px) {
  .callout .btn { width: 100%; }
}
@media (max-height: 500px) {
  .composer { position: static; padding-bottom: 14px; }
}
@media (pointer: coarse) {
  .hint .keys { display: none; }
}
</style>
