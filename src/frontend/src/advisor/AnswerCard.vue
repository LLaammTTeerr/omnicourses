<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { knownSegments, shownBadge, type AdvisorAnswer, type AdvisorPlanRef, type AdvisorSegment, type SegmentKind } from './api.js';
import { GUIDE_MESSAGES } from '../guides/messages.js';
import { ADVISOR_MESSAGES } from './messages.js';
import QuotedPassage from './QuotedPassage.vue';

const props = defineProps<{ answer: AdvisorAnswer; sharing: boolean; planNames: ReadonlyMap<string, string> }>();
defineEmits<{ share: [] }>();
const m = useMessages(ADVISOR_MESSAGES);
const guideM = useMessages(GUIDE_MESSAGES);

const shown = computed(() => knownSegments(props.answer));
const badge = computed(() => shownBadge(props.answer));
const planLabel = (plans: readonly AdvisorPlanRef[]) => plans.map((p) => props.planNames.get(p.planId) ?? m.value.planFallback(p.number)).join(', ');

const runs = computed(() =>
  shown.value.reduce<{ kind: SegmentKind; segments: AdvisorSegment[] }[]>((all, segment) => {
    const last = all.at(-1);
    if (last?.kind === segment.kind) last.segments.push(segment);
    else all.push({ kind: segment.kind, segments: [segment] });
    return all;
  }, []),
);

const label = computed<Partial<Record<SegmentKind, string>>>(() => ({
  engine: m.value.engineLabel,
  passage: m.value.passageLabel,
  guide: m.value.guideLabel,
  explanation: m.value.explanationLabel,
}));

const leftOutUnsaid = computed(
  () => shown.value.length < props.answer.segments.length || (props.answer.outcome === 'partial' && !shown.value.some((s) => s.kind === 'notice')),
);
</script>

<template>
  <div class="answer" data-test="answer" :data-outcome="answer.outcome">
    <section v-for="(run, i) in runs" :key="i" :class="['run', run.kind]" :data-test="`run-${run.kind}`">
      <h3 v-if="label[run.kind]" class="source">{{ label[run.kind] }}</h3>
      <ul v-if="run.kind === 'engine'" class="facts">
        <li v-for="(s, j) in run.segments" :key="j"><b v-if="s.plans?.length" class="plans" data-test="fact-plans">{{ planLabel(s.plans) }}</b>{{ s.text }}</li>
      </ul>
      <ul v-else-if="run.kind === 'guide'" class="guides">
        <li v-for="(s, j) in run.segments" :key="j">
          <RouterLink v-if="s.guide" class="link" :to="{ name: 'guide', params: { id: s.guide.id } }" data-test="guide-link">{{ s.text }}</RouterLink>
          <template v-else>{{ s.text }}</template>
          <span v-if="s.guide?.outOfDate" class="chip warn" data-test="guide-out-of-date">{{ guideM.outOfDateChip }}</span>
        </li>
      </ul>
      <template v-else-if="run.kind === 'passage'">
        <figure v-for="(s, j) in run.segments" :key="j" class="quote">
          <QuotedPassage :text="s.text" />
          <figcaption v-if="s.citation"><cite lang="vi" data-test="citation">{{ m.citation(s.citation) }}</cite></figcaption>
        </figure>
      </template>
      <template v-else>
        <p v-for="(s, j) in run.segments" :key="j">{{ s.text }}</p>
      </template>
    </section>
    <p v-if="leftOutUnsaid" class="run notice" data-test="partial">{{ m.partial }}</p>
    <p v-if="answer.outcome === 'needs_consent'">
      <button class="btn sm primary" type="button" :disabled="sharing" data-test="share-from-answer" @click="$emit('share')">{{ m.shareRecord }}</button>
    </p>
    <p v-if="badge" class="badge" data-test="badge"><Icon name="info" size="sm" />{{ badge }}</p>
  </div>
</template>

<style scoped>
.answer { display: grid; gap: 14px; }
.run { display: grid; gap: 8px; }
.source { font-size: var(--fs-sm); font-weight: 600; color: var(--ink-3); letter-spacing: 0; }
.run p, .facts li { overflow-wrap: anywhere; }

.engine { padding-left: 14px; border-left: 3px solid var(--info); }
.facts { margin: 0; padding: 0; list-style: none; display: grid; gap: 6px; font-weight: 500; }
.guides { margin: 0; padding: 0; list-style: none; display: grid; gap: 6px; font-weight: 600; }
.guides .chip { margin-left: 8px; vertical-align: middle; }

.quote { --c: var(--pol); margin: 0; position: relative; padding: 2px 0 2px 34px; }
.quote + .quote { margin-top: 12px; }
.quote::before {
  content: '§'; position: absolute; left: 0; top: -6px;
  font-size: var(--fs-3xl); font-weight: 700; line-height: 1; color: color-mix(in oklab, var(--c) 78%, var(--ink));
}
figcaption { margin-top: 6px; font-size: var(--fs-sm); font-weight: 600; color: color-mix(in oklab, var(--c) 70%, var(--ink)); }
cite { font-style: normal; }

.explanation { padding: 12px 14px; border: 1.5px dashed var(--edge-strong); border-radius: var(--r-sm); color: var(--ink-2); }
.notice { padding: 12px 14px; border-radius: var(--r-sm); background: var(--surface-2); color: var(--ink-2); }

.badge { display: flex; gap: 8px; align-items: flex-start; font-size: var(--fs-sm); color: var(--ink-3); }
.badge .icon { margin-top: 2px; }
.facts .plans { margin-right: 6px; }
</style>
