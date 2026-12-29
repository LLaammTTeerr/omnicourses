<script setup lang="ts">
import { computed, nextTick, onScopeDispose, ref, shallowRef, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { reportFailure, useAsyncLoad } from '../async-load.js';
import { useAuth } from '../auth/store.js';
import { vBusy } from '../components/busy.js';
import { usePopover } from '../components/popover.js';
import LoadSwap from '../components/LoadSwap.vue';
import Skeleton from '../components/Skeleton.vue';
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
import { fadeAwayCopy } from './glide.js';
import { ADVISOR_MESSAGES } from './messages.js';

interface Failure {
  kind: AskFailure;
  waitSeconds: number;
}

interface Turn {
  id: number;
  question: string;
  state: 'pending' | 'answered' | 'stopped' | 'failed';
  answer: AdvisorAnswer | null;
  failure: Failure | null;
}

interface Conversation {
  id: number;
  turns: Turn[];
  draft: string;
}

const MAX_CONVERSATIONS = 5;
const HISTORY_HEIGHT_PX = 280;
const HISTORY_WIDTH_PX = 320;
const EXAMPLE_COUNT = 4;
const RECORD_EXAMPLE_COUNT = 3;
const COUNT_SHOWN_FROM = 0.9 * ADVISOR_LIMITS.questionLength;
const COURSE_CODE = /\b[A-Z]{2,4}\d{3,5}\b/i;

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
const emptyConversation = (): Conversation => ({ id: nextConversationId++, turns: [], draft: '' });
const chat = ref(emptyConversation());
const chats = ref([chat.value]);
const announcement = ref('');
const planNames = ref<ReadonlyMap<string, string>>(new Map());
const box = ref<HTMLTextAreaElement | null>(null);
const historyRoot = ref<HTMLElement | null>(null);
const historyButton = ref<HTMLButtonElement | null>(null);
const { open: historyOpen, position: historyPosition, show: showHistory, hide: hideHistory } = usePopover(historyRoot, { heightPx: HISTORY_HEIGHT_PX, minWidthPx: HISTORY_WIDTH_PX });
function closeHistory(): void {
  if (!historyOpen.value) return;
  hideHistory();
  historyButton.value?.focus();
}
function leaveHistory(event: FocusEvent): void {
  if (event.relatedTarget && !historyRoot.value?.contains(event.relatedTarget as Node)) hideHistory();
}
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

const answeredBefore = (current: Conversation, turn: Turn) =>
  current.turns
    .slice(0, current.turns.indexOf(turn))
    .flatMap((t) => (t.state === 'answered' && t.answer ? [{ question: t.question, answer: t.answer }] : []));

function returnToBox(current: Conversation, turn: Turn): void {
  current.turns = current.turns.filter((t) => t !== turn);
  current.draft ||= turn.question;
}

async function answerTurn(current: Conversation, turn: Turn): Promise<void> {
  turn.state = 'pending';
  turn.failure = null;
  announcement.value = m.value.checking;
  void reveal(turn);
  const controller = (running.value = new AbortController());
  try {
    const answer = await ask({ language: locale.lang, messages: conversation(answeredBefore(current, turn), turn.question) }, controller.signal);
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
    announcement.value = '';
    if (!reportFailure('Asking the advisor chat', error)) {
      returnToBox(current, turn);
      return;
    }
    turn.failure = { kind: askFailure(error), waitSeconds: secondsToWait(error) };
    turn.state = 'failed';
    void reveal(turn);
  } finally {
    if (running.value === controller) running.value = null;
  }
}

const canSend = computed(() => !savingConsent.value && !tooLong.value && Boolean(chat.value.draft.trim()));
const cannotAsk = () => conversationLocked.value || !auth.user || !consent.data.value || choosing.value;

async function send(): Promise<void> {
  const current = chat.value;
  const question = current.draft.trim();
  if (!question || tooLong.value || cannotAsk()) return;
  current.turns.push({ id: nextTurnId++, question, state: 'pending', answer: null, failure: null });
  current.draft = '';
  await answerTurn(current, current.turns.at(-1)!);
}

function askAgain(turn: Turn): void {
  if (cannotAsk()) return;
  void answerTurn(chat.value, turn);
  void focusOnceRendered(box);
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
  hideHistory();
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

const page = ref<HTMLElement | null>(null);
const opening = ref<HTMLElement | null>(null);
const suggestions = ref<HTMLElement | null>(null);
const blank = computed(() => !chat.value.turns.length);
watch(blank, () => {
  for (const part of [opening.value, suggestions.value]) if (part && page.value) fadeAwayCopy(part, page.value);
});

const examples = computed(() => (consented.value ? m.value.examplesWithRecord : m.value.examplesInGeneral));

function failureText({ kind, waitSeconds }: Failure): { title: string; text: string } {
  if (kind === 'daily_limit') return { title: m.value.dailyLimitTitle, text: m.value.dailyLimitText };
  if (kind === 'rate_limited') return { title: m.value.rateLimitedTitle, text: m.value.rateLimitedText(waitSeconds) };
  if (kind === 'unavailable') return { title: m.value.unavailableTitle, text: m.value.unavailableText };
  return { title: m.value.failedTitle, text: m.value.failedText };
}

const aboutRecord = (index: number): boolean => consented.value && index < RECORD_EXAMPLE_COUNT;

const isLimit = ({ kind }: Failure): boolean => kind === 'daily_limit' || kind === 'rate_limited';
const courseAskedAbout = (question: string): string | undefined => COURSE_CODE.exec(question)?.[0].toUpperCase();
</script>

<template>
  <div ref="page" class="page advisor">
    <header class="page-head">
      <h1 ref="heading" tabindex="-1">{{ m.title }}</h1>
      <template v-if="consent.data.value && !choosing">
        <div v-if="consented" class="mode" data-test="mode">
          <span class="icon-label"><Icon name="shield" size="sm" /><span>{{ m.usingRecord }}</span></span>
          <button ref="stopSharingButton" class="link" type="button" v-busy="savingConsent" data-test="toggle-sharing" @click="toggleSharing">{{ m.stopSharing }}</button>
        </div>
        <div v-else class="mode" data-test="general-mode">
          <span class="icon-label"><Icon name="lock" size="sm" /><span>{{ m.generalMode }}</span></span>
          <button ref="shareButton" class="link" type="button" v-busy="conversationLocked" data-test="toggle-sharing" @click="toggleSharing">{{ m.shareRecord }}</button>
        </div>
      </template>
      <div v-if="consent.data.value && !choosing && (chats.length > 1 || !isBlank(chat))" class="head-actions">
        <div v-if="chats.length > 1" ref="historyRoot" class="history" @keydown.esc="closeHistory" @focusout="leaveHistory">
          <button ref="historyButton" class="btn history-trigger" type="button" :aria-label="m.conversations" :aria-expanded="historyOpen" aria-controls="advisor-history" data-test="history" @click="historyOpen ? hideHistory() : showHistory()">
            <Icon name="clock" size="sm" /><span class="history-label">{{ m.history }}</span>
          </button>
          <div v-show="historyOpen" id="advisor-history" class="history-menu" :style="historyPosition">
            <ul class="conversation-list" :aria-label="m.conversations">
              <li v-for="item in chats" :key="item.id">
                <button type="button" :aria-current="item.id === chat.id ? 'true' : undefined" v-busy="conversationLocked" data-test="conversation" @click="openConversation(item)">
                  <span>{{ item.turns[0]?.question || m.conversationNumber(item.id) }}</span>
                </button>
              </li>
            </ul>
            <p v-if="chats.length === MAX_CONVERSATIONS" id="advisor-conversation-limit" class="hint">{{ m.conversationLimit }}</p>
          </div>
        </div>
        <button
          class="btn"
          type="button"
          :disabled="isBlank(chat)"
          v-busy="conversationLocked"
          :aria-label="m.newConversation"
          :aria-describedby="chats.length === MAX_CONVERSATIONS ? 'advisor-conversation-limit' : undefined"
          data-test="new-conversation"
          @click="newConversation"
        >
          <Icon name="plus" size="sm" /><span class="new-label">{{ m.newConversation }}</span><span class="new-short">{{ m.newShort }}</span>
        </button>
      </div>
    </header>

    <LoadSwap :status="consent.status.value" :failed-text="m.consentLoadFailed" @retry="retryConsent">
      <template #skeleton>
        <div class="chat blank">
          <div class="opening"><Skeleton shape="block" width="70%" height="30px" /></div>
          <Skeleton shape="block" height="58px" />
          <div class="examples"><Skeleton v-for="example in EXAMPLE_COUNT" :key="example" shape="block" height="48px" /></div>
        </div>
      </template>
      <div v-if="choosing" class="consent-stage"><ConsentCard :busy="savingConsent" :error="consentError" @agree="agree" @later="later" /></div>
      <div v-else-if="consent.data.value" :class="['chat', { blank }]">
        <div v-if="blank" ref="opening" class="opening"><h2>{{ consented ? m.scopeWithRecord : m.scopeInGeneral }}</h2></div>
        <ol v-else class="thread" :aria-label="m.title">
          <li v-for="turn in chat.turns" :id="`advisor-turn-${turn.id}`" :key="turn.id" class="turn" data-test="turn">
            <h2 class="question"><span class="sr-only">{{ m.youAsked }}: </span>{{ turn.question }}</h2>
            <div class="reply">
              <Transition name="swap">
                <div v-if="turn.state === 'pending'" class="card checking" data-test="checking">
                  <p class="working"><Icon name="refresh" size="sm" class="spin" />{{ m.checking }}</p>
                  <Skeleton shape="block" height="72px" />
                  <Skeleton shape="text" :lines="3" />
                </div>
                <div v-else-if="turn.state === 'stopped'" class="card stopped" data-test="stopped">
                  <span class="chip"><Icon name="stop" size="sm" />{{ m.stopped }}</span>
                  <span class="t2 small">{{ m.stoppedNote }}</span>
                  <button class="btn sm" type="button" v-busy="conversationLocked" @click="askAgain(turn)"><Icon name="refresh" size="sm" />{{ m.askAgain }}</button>
                </div>
                <div v-else-if="turn.failure" :class="['callout', isLimit(turn.failure) ? 'warn' : 'bad']" role="alert" data-test="failure" :data-failure="turn.failure.kind">
                  <Icon :name="isLimit(turn.failure) ? 'clock' : 'alert'" />
                  <div>
                    <b>{{ failureText(turn.failure).title }}</b>
                    <p>{{ failureText(turn.failure).text }}</p>
                    <div class="manual">
                      <button class="btn sm" type="button" v-busy="conversationLocked" data-test="ask-again" @click="askAgain(turn)"><Icon name="refresh" size="sm" />{{ m.askAgain }}</button>
                      <RouterLink v-if="!courseAskedAbout(turn.question)" class="btn sm" :to="{ name: 'guides' }" data-test="manual-guides">{{ m.openGuides }}</RouterLink>
                      <RouterLink class="btn sm" :to="{ name: 'explorer', query: { course: courseAskedAbout(turn.question) } }" data-test="manual-explorer">
                        {{ courseAskedAbout(turn.question) ? m.openCourse(courseAskedAbout(turn.question)!) : m.openExplorer }}
                      </RouterLink>
                    </div>
                  </div>
                </div>
                <AnswerCard v-else-if="turn.answer" :answer="turn.answer" :sharing="conversationLocked" :plan-names="planNames" @share="shareFrom(turn)" @ask-again="askAgain(turn)" />
              </Transition>
            </div>
          </li>
        </ol>
        <ul v-if="blank" ref="suggestions" class="examples">
          <li v-for="(example, i) in examples" :key="example">
            <button class="ask-card" type="button" v-busy="conversationLocked" data-test="example" @click="useExample(example)">
              <span class="ask-tag" aria-hidden="true"><Icon :name="aboutRecord(i) ? 'shield' : 'book'" size="sm" />{{ aboutRecord(i) ? m.recordTag : m.rulesTag }}</span>
              <span class="ask-text">{{ example }}</span>
            </button>
          </li>
        </ul>
        <p class="sr-only" role="status" data-test="announcement">{{ announcement }}</p>

        <form class="composer" @submit.prevent="submit">
          <div class="entry">
            <label class="sr-only" for="advisor-question">{{ m.questionLabel }}</label>
            <textarea
              id="advisor-question"
              ref="box"
              v-model="chat.draft"
              rows="1"
              :maxlength="ADVISOR_LIMITS.questionLength"
              :placeholder="m.placeholder"
              :readonly="conversationLocked"
              :aria-invalid="tooLong || undefined"
              aria-describedby="advisor-caution"
              data-test="question"
              @keydown.enter="onEnter"
            />
            <button v-if="pending" class="btn icon-only stop" type="button" :aria-label="m.stop" :title="m.stop" data-test="stop" @click="$event.detail > 1 || stop()"><Icon name="stop" /></button>
            <button v-else class="btn primary icon-only" type="submit" :aria-label="m.send" :title="canSend ? m.send : undefined" :disabled="!canSend" data-test="send"><Icon name="send" /></button>
          </div>
          <p id="advisor-caution" class="hint">
            <span v-if="tooLong" class="field-error" role="alert" data-test="too-long">{{ m.tooLong }}</span>
            <span v-else-if="consentError" class="field-error" role="alert" data-test="consent-error">{{ consentError }}</span>
            <template v-else>{{ m.caution }}</template>
            <span v-if="shownLength >= COUNT_SHOWN_FROM" data-test="count">{{ ' ' + m.count(shownLength, ADVISOR_LIMITS.questionLength) }}</span>
          </p>
        </form>
      </div>
    </LoadSwap>
  </div>
</template>

<style scoped>
.advisor {
  --tap-height: 48px; --head-height: var(--control); --gap: 22px; --above: 28px; --below: 80px;
  max-width: none; gap: var(--gap);
}
.page-head { flex-wrap: wrap; justify-content: flex-start; min-height: var(--head-height); }
.consent-stage { display: grid; grid-template-columns: minmax(0, 1fr); align-items: center; min-height: calc(100dvh - var(--above) - var(--head-height) - var(--gap) - var(--below)); }
.chat {
  display: flex; flex-direction: column; gap: var(--gap); width: 100%; max-width: 760px; margin-inline: auto;
  min-height: calc(100dvh - var(--above) - var(--head-height) - var(--gap)); margin-bottom: calc(-1 * var(--below));
}
.chat > * { min-width: 0; }
.mode {
  display: flex; align-items: center; gap: 4px 10px; min-height: 30px; min-width: 0; padding: 0 10px; flex-wrap: wrap;
  border-radius: var(--r-sm); background: var(--surface-2); font-size: var(--fs-sm); color: var(--ink-2);
}
.mode span { min-width: 0; overflow-wrap: anywhere; }
.mode .link { min-height: 24px; }
.mode .link:is(:disabled, [aria-disabled='true']) { opacity: 0.5; cursor: not-allowed; }

.head-actions { flex: none; flex-wrap: nowrap; margin-left: auto; }
.new-short { display: none; }
.history-menu {
  position: fixed; z-index: 120; width: min(320px, calc(100vw - 16px)); max-height: min(60dvh, var(--room, 100dvh)); padding: 4px; overflow-y: auto; overscroll-behavior: contain;
  background: var(--surface); border: 1px solid var(--edge); border-radius: var(--r); box-shadow: var(--shadow-lg);
}
.history-menu .hint { margin: 0; padding: 8px 12px; }
.conversation-list { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; }
.conversation-list button {
  width: 100%; min-height: var(--tap-height); padding: 8px 12px; border: 0; border-radius: var(--r-sm); background: none; color: var(--ink);
  font: inherit; font-size: var(--fs-md); text-align: left; cursor: pointer;
}
.conversation-list button:focus-visible { outline: 2px solid var(--info); outline-offset: -2px; }
.conversation-list button:is(:disabled, [aria-disabled='true']) { opacity: 0.5; cursor: not-allowed; }
@media (hover: hover) { .conversation-list button:hover:not(:disabled, [aria-disabled='true']) { background: var(--surface-2); } }
.conversation-list button span {
  min-width: 0; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; overflow-wrap: anywhere;
}
.conversation-list button[aria-current='true'] { background: var(--surface-3); font-weight: 600; }

.opening { display: grid; justify-items: center; margin-top: auto; }
.opening h2 { font-size: var(--fs-2xl); text-align: center; text-wrap: balance; }
.examples { margin: 0; padding: 0; list-style: none; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.ask-card {
  display: flex; flex-direction: column; align-items: flex-start; gap: 8px; width: 100%; height: 100%; min-height: 96px; padding: 14px;
  border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); color: var(--ink); font: inherit; text-align: left; cursor: pointer;
}
.ask-card:is(:disabled, [aria-disabled='true']) { opacity: 0.5; cursor: not-allowed; }
@media (hover: hover) { .ask-card:hover:not(:disabled, [aria-disabled='true']) { border-color: var(--acc); box-shadow: inset 0 0 0 1px var(--acc); } }
.ask-tag { display: inline-flex; align-items: center; gap: 6px; font-size: var(--fs-sm); font-weight: 600; color: var(--ink-3); }
.ask-text { font-size: var(--fs-md); font-weight: 500; line-height: 1.35; }
.blank :is(.opening, .examples) { animation: page-fade-in var(--dur-medium) var(--ease-out); }

.thread { margin: 0; padding: 0; list-style: none; display: grid; grid-template-columns: minmax(0, 1fr); gap: 32px; }
.turn { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; scroll-margin-top: 16px; animation: page-enter var(--dur-medium) var(--ease-out); }
.question {
  justify-self: end; max-width: min(80%, 60ch); padding: 10px 15px; border-radius: var(--r) var(--r) var(--r-xs) var(--r);
  background: var(--acc-bg); color: var(--acc-ink); white-space: pre-line; overflow-wrap: anywhere; font: inherit; letter-spacing: inherit;
}
.reply { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; }
.reply > * { grid-area: 1 / 1; }
.checking { display: grid; gap: 12px; }
.working { display: flex; align-items: center; gap: 8px; font-size: var(--fs-sm); color: var(--ink-2); }
.stopped { display: flex; align-items: center; gap: 8px 12px; flex-wrap: wrap; }
.manual { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin-top: 12px; }

.composer {
  position: sticky; bottom: 0; z-index: 2; display: grid; gap: 7px; margin-top: auto;
  padding: 24px 0 calc(14px + var(--tabbar-reserve, 0px)); background: linear-gradient(to bottom, transparent, var(--bg) 24px);
}
.entry {
  display: flex; gap: 8px; align-items: flex-end; padding: 7px 7px 7px 6px; border: 1px solid var(--field-edge); border-radius: var(--r-lg); background: var(--surface); box-shadow: var(--shadow);
  transition: border-color var(--dur-press) var(--ease-out), box-shadow var(--dur-press) var(--ease-out);
}
.entry:focus-within { border-color: var(--info); box-shadow: 0 0 0 3px color-mix(in oklab, var(--info) 22%, transparent); }
.entry:has([aria-invalid='true']) { border-color: var(--bad); }
.entry .btn { flex: none; min-height: var(--tap-height); width: var(--tap-height); border-radius: var(--r); }
.entry .btn.stop { background: var(--ink); color: var(--surface); border-color: transparent; }
.entry textarea {
  display: block; flex: 1; min-width: 0; field-sizing: content; min-height: var(--tap-height); max-height: 40vh; padding: 12px; border: 0; background: none; outline: none;
  resize: none; line-height: 24px; overflow-wrap: anywhere;
}
.entry textarea:focus-visible { outline: var(--forced-colours-ring); outline-offset: -2px; }
#advisor-caution { text-align: center; }
@media (max-width: 960px) {
  .advisor { --head-height: 48px; --above: calc(var(--topbar-height, 55px) + 20px); --below: max(110px, var(--tabbar-reserve, 0px)); }
  .advisor:has(:focus-visible) .composer:not(:focus-within) { position: static; }
  .chat .btn, .mode .link { min-height: var(--tap-height); }
}
@media (max-width: 620px) {
  .advisor:has(.mode) { --head-height: 100px; }
  .new-label, .history-label { display: none; }
  .new-short { display: inline; }
  .page-head .btn { min-height: var(--tap-height); }
  .mode { order: 1; flex-basis: 100%; }
  .opening h2 { font-size: var(--fs-xl); }
  .examples { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .ask-card { min-height: var(--tap-height); gap: 2px; padding: 8px 12px; }
}
@media (max-height: 500px) {
  .chat { min-height: 0; margin-bottom: 0; }
  .consent-stage { min-height: 0; }
  .composer { position: static; padding-bottom: 16px; }
}
</style>
