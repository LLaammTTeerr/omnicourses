<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { reportFailure, useAsyncLoad, useAttempt } from '../async-load.js';
import { useAuth } from '../auth/store.js';
import { focusOnceRendered, runThenFocus } from '../focus.js';
import { useLocale, useMessages } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import AnswerCard from './AnswerCard.vue';
import {
  ADVISOR_LIMITS,
  answerText,
  ask,
  askFailure,
  conversation,
  fetchConsent,
  grantConsent,
  secondsToWait,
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

const COUNT_SHOWN_FROM = 0.9 * ADVISOR_LIMITS.questionLength;

const auth = useAuth();
const locale = useLocale();
const m = useMessages(ADVISOR_MESSAGES);
usePageTitle(() => m.value.title);

const consent = useAsyncLoad('the advisor consent', () => (auth.user ? fetchConsent() : Promise.resolve(null)), () => auth.user?.id);
const choice = useAttempt(() => m.value.consentSaveFailed);
const declined = ref(false);
const consented = computed(() => consent.data.value?.consented === true);
const choosing = computed(() => consent.status.value === 'loaded' && !consented.value && !declined.value);

const turns = ref<Turn[]>([]);
const draft = ref('');
const failure = ref<AskFailure | null>(null);
const waitSeconds = ref(0);
const announcement = ref('');
const box = ref<HTMLTextAreaElement | null>(null);
const heading = ref<HTMLHeadingElement | null>(null);
const shareButton = ref<HTMLButtonElement | null>(null);
const stopSharingButton = ref<HTMLButtonElement | null>(null);
let nextId = 0;
let running: AbortController | null = null;
const pending = computed(() => turns.value.some((t) => t.state === 'pending'));

const save = (action: () => Promise<AdvisorConsent>) =>
  choice.run('Saving the advisor consent', async () => {
    consent.data.value = await action();
  });

const retryConsent = runThenFocus(consent.reload, heading);

async function agree(): Promise<void> {
  if (await save(grantConsent)) await focusOnceRendered(box);
}

function later(): void {
  declined.value = true;
  void focusOnceRendered(box);
}

async function toggleSharing(): Promise<void> {
  if (!consented.value) {
    if (await save(grantConsent)) await focusOnceRendered(stopSharingButton);
  } else if (await save(withdrawConsent)) {
    declined.value = true;
    await focusOnceRendered(shareButton);
  }
}

async function shareFrom(turn: Turn): Promise<void> {
  if (!(await save(grantConsent))) return;
  if (!draft.value) draft.value = turn.question;
  box.value?.focus();
}

const reveal = (turn: Turn) => nextTick(() => document.getElementById(`advisor-turn-${turn.id}`)?.scrollIntoView?.({ block: 'start' }));

async function send(): Promise<void> {
  const question = draft.value.trim();
  if (!question || pending.value) return;
  const earlier = turns.value.flatMap((t) => (t.state === 'answered' && t.answer ? [{ question: t.question, answer: t.answer }] : []));
  turns.value.push({ id: nextId++, question, state: 'pending', answer: null });
  const turn = turns.value.at(-1)!;
  draft.value = '';
  failure.value = null;
  announcement.value = m.value.checking;
  void reveal(turn);
  const controller = (running = new AbortController());
  try {
    turn.answer = await ask({ language: locale.lang, messages: conversation(earlier, question) }, controller.signal);
    turn.state = 'answered';
    announcement.value = `${answerText(turn.answer)} ${turn.answer.badge}`;
    void reveal(turn);
  } catch (e) {
    if (controller.signal.aborted) {
      turn.state = 'stopped';
      announcement.value = m.value.stopped;
      return;
    }
    turns.value = turns.value.filter((t) => t !== turn);
    draft.value = question;
    announcement.value = '';
    if (!reportFailure('Asking the advisor chat', e)) return;
    failure.value = askFailure(e);
    waitSeconds.value = secondsToWait(e);
    void nextTick(() => document.getElementById('advisor-failure')?.scrollIntoView?.({ block: 'center' }));
  } finally {
    if (running === controller) running = null;
  }
}

function onEnter(event: KeyboardEvent): void {
  if (event.shiftKey || event.isComposing) return;
  event.preventDefault();
  void send();
}

const submit = runThenFocus(send, box);

const stop = runThenFocus(() => running?.abort(), box);

function useExample(question: string): void {
  draft.value = question;
  box.value?.focus();
}

function newConversation(): void {
  running?.abort();
  turns.value = [];
  failure.value = null;
  announcement.value = '';
}

const startOver = runThenFocus(newConversation, box);

watch(
  () => auth.user?.id,
  () => {
    newConversation();
    draft.value = '';
    declined.value = false;
  },
);

const failureText = computed(() => {
  if (failure.value === 'daily_limit') return { title: m.value.dailyLimitTitle, text: m.value.dailyLimitText };
  if (failure.value === 'rate_limited') return { title: m.value.rateLimitedTitle, text: m.value.rateLimitedText(waitSeconds.value) };
  if (failure.value === 'unavailable') return { title: m.value.unavailableTitle, text: m.value.unavailableText };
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
    <ConsentCard v-else-if="choosing" :busy="choice.busy.value" :error="choice.error.value" @agree="agree" @later="later" />
    <template v-else-if="consent.status.value === 'loaded'">
      <section v-if="!consented" class="callout warn" aria-labelledby="advisor-general-title" data-test="general-mode">
        <Icon name="info" />
        <div>
          <h2 id="advisor-general-title" class="callout-title">{{ m.generalMode }}</h2>
          <p>{{ m.generalModeText }}</p>
          <button ref="shareButton" class="btn sm" type="button" :disabled="choice.busy.value" data-test="toggle-sharing" @click="toggleSharing">{{ m.shareRecord }}</button>
        </div>
      </section>
      <div v-if="consented || turns.length" class="mode" data-test="mode">
        <template v-if="consented">
          <span class="chip ok"><Icon name="shield" size="sm" />{{ m.usingRecord }}</span>
          <button ref="stopSharingButton" class="link" type="button" :disabled="choice.busy.value" data-test="toggle-sharing" @click="toggleSharing">{{ m.stopSharing }}</button>
        </template>
        <button v-if="turns.length" class="btn sm new" type="button" data-test="new-conversation" @click="startOver">
          <Icon name="plus" size="sm" />{{ m.newConversation }}
        </button>
      </div>
      <p v-if="choice.error.value" class="field-error" role="alert">{{ choice.error.value }}</p>

      <section v-if="!turns.length" class="empty" aria-labelledby="advisor-empty-title">
        <h2 id="advisor-empty-title">{{ m.emptyTitle }}</h2>
        <p class="t2">{{ m.emptyText }}</p>
        <h3 class="examples-title">{{ m.examplesTitle }}</h3>
        <ul class="examples">
          <li v-for="example in m.examples" :key="example">
            <button type="button" data-test="example" @click="useExample(example)">{{ example }}</button>
          </li>
        </ul>
      </section>

      <ol v-if="turns.length" class="thread" :aria-label="m.title">
        <li v-for="turn in turns" :id="`advisor-turn-${turn.id}`" :key="turn.id" class="turn" data-test="turn">
          <h2 class="question"><span class="sr-only">{{ m.youAsked }}: </span>{{ turn.question }}</h2>
          <div v-if="turn.state === 'pending'" class="checking" data-test="checking">
            <span class="progress" aria-hidden="true"><i /></span>
            <b>{{ m.checking }}</b>
            <span class="t3 small">{{ m.checkingNote }}</span>
          </div>
          <p v-else-if="turn.state === 'stopped'" class="stopped" data-test="stopped">
            <span class="chip">{{ m.stopped }}</span><span class="t2 small">{{ m.stoppedNote }}</span>
          </p>
          <AnswerCard v-else-if="turn.answer" :answer="turn.answer" :sharing="choice.busy.value" @share="shareFrom(turn)" />
        </li>
      </ol>
      <p class="sr-only" role="status" data-test="announcement">{{ announcement }}</p>

      <div v-if="failure" id="advisor-failure" :class="['callout', failure === 'failed' ? 'bad' : 'warn']" role="alert" data-test="failure" :data-failure="failure">
        <Icon :name="failure === 'daily_limit' || failure === 'rate_limited' ? 'clock' : 'alert'" />
        <div>
          <b>{{ failureText.title }}</b>
          <p>{{ failureText.text }}</p>
          <p class="manual">
            <button v-if="failure === 'failed'" class="btn sm" type="button" data-test="ask-again" @click="submit">{{ m.askAgain }}</button>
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
            v-model="draft"
            class="input"
            rows="2"
            :maxlength="ADVISOR_LIMITS.questionLength"
            :placeholder="m.placeholder"
            :readonly="pending"
            aria-describedby="advisor-caution"
            data-test="question"
            @keydown.enter="onEnter"
          />
          <button v-if="pending" class="btn icon-only" type="button" :aria-label="m.stop" :title="m.stop" data-test="stop" @click="stop"><Icon name="stop" /></button>
          <button v-else class="btn primary icon-only" type="submit" :aria-label="m.send" :title="m.send" :disabled="!draft.trim()" data-test="send"><Icon name="send" /></button>
        </div>
        <p id="advisor-caution" class="hint">
          {{ m.caution }} <span class="keys">{{ m.keys }}</span>
          <span v-if="draft.length >= COUNT_SHOWN_FROM" data-test="count"> {{ m.count(draft.length, ADVISOR_LIMITS.questionLength) }}</span>
        </p>
      </form>
    </template>
  </div>
</template>

<style scoped>
.advisor { --tap-height: 48px; max-width: 76ch; margin: 0 auto; display: grid; gap: 22px; }
.mode { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.mode .new { margin-left: auto; }
.callout-title { font-size: 15px; }
.callout .btn { margin-top: 10px; }

.empty { display: grid; gap: 10px; padding: 8px 0 4px; }
.empty h2 { font-size: 22px; }
.examples-title { margin-top: 8px; font-size: 13px; color: var(--ink-3); }
.examples { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; }
.examples button {
  width: 100%; text-align: left; cursor: pointer; padding: 11px 14px; border-radius: var(--r-sm);
  background: var(--surface); border: 1px solid var(--edge-strong); font-weight: 550;
}
.examples button:hover { background: var(--surface-2); }

.thread { margin: 0; padding: 0; list-style: none; display: grid; gap: 30px; }
.turn { display: grid; gap: 14px; scroll-margin-top: 16px; }
.question {
  justify-self: end; max-width: min(85%, 60ch); padding: 10px 14px; border-radius: 14px 14px 4px 14px;
  background: var(--hi); white-space: pre-line; overflow-wrap: anywhere; font: inherit; letter-spacing: inherit;
}
.checking { display: grid; gap: 4px; }
.progress { display: block; height: 3px; width: 100%; max-width: 220px; border-radius: 999px; background: var(--surface-3); overflow: hidden; margin-bottom: 6px; }
.progress i { display: block; height: 100%; width: 40%; border-radius: inherit; background: var(--info); animation: sweep 1.4s ease-in-out infinite; }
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
textarea { display: block; field-sizing: content; min-height: var(--tap-height); max-height: 40vh; resize: none; line-height: 1.5; }
.hint .keys { white-space: nowrap; }
@media (max-width: 960px) {
  .advisor:has(:focus-visible) .composer:not(:focus-within) { position: static; }
  .callout .btn { min-height: var(--tap-height); white-space: normal; }
}
@media (max-width: 620px) {
  .callout .btn { width: 100%; }
}
@media (pointer: coarse) {
  .hint .keys { display: none; }
}
</style>
