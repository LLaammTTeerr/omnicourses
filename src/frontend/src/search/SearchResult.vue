<script setup lang="ts">
import { computed } from 'vue';
import { courseName } from '../curriculum/present.js';
import { EXPLORER_MESSAGES } from '../explorer/messages.js';
import StandingChip from '../explorer/StandingChip.vue';
import { groupClass } from '../groups.js';
import { GUIDE_MESSAGES } from '../guides/messages.js';
import { pickText } from '../guides/pick-text.js';
import { GUIDE_GROUP_ICONS } from '../guides/present.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { Result } from './results.js';

const props = defineProps<{ result: Result; active: boolean }>();
const locale = useLocale();
const guideWords = useMessages(GUIDE_MESSAGES);
const courseWords = useMessages(EXPLORER_MESSAGES);

const guideTitle = computed(() => (props.result.kind === 'guide' ? pickText(props.result.guide.texts, locale.lang) : null));
const shownStanding = computed(() => {
  if (props.result.kind !== 'course') return null;
  const standing = props.result.entry.standing;
  return standing?.transcriptStatus ?? standing?.readiness ?? null;
});
</script>

<template>
  <div role="option" :aria-selected="active" :class="['result', result.kind, { active }]" :data-test="result.id">
    <template v-if="result.kind === 'screen'">
      <Icon :name="result.screen.icon" />
      <span class="result-name">{{ result.screen.label[locale.lang] }}</span>
    </template>
    <template v-else-if="result.kind === 'course'">
      <span class="result-code"><span :class="['code', 'c', groupClass(result.entry.group)]">{{ result.entry.course.code }}</span></span>
      <span class="result-name" :title="courseName(result.entry.course, locale.lang)">{{ courseName(result.entry.course, locale.lang) }}</span>
      <span class="result-state">
        <span v-if="shownStanding === 'available'" class="sr-only">{{ courseWords.standings.available }}</span>
        <StandingChip v-else-if="shownStanding" :standing="shownStanding" />
      </span>
    </template>
    <template v-else>
      <Icon :name="GUIDE_GROUP_ICONS[result.guide.group]" />
      <span class="result-name" :lang="guideTitle?.lang" :title="guideTitle?.text.title">{{ guideTitle?.text.title }}</span>
      <span class="result-group">{{ guideWords.groups[result.guide.group] }}</span>
    </template>
  </div>
</template>

<style scoped>
.result {
  display: grid; align-items: center; column-gap: 12px; height: 44px; padding: 0 12px; border-radius: var(--r-sm);
  font-size: var(--fs-md); cursor: pointer; scroll-margin-block: 36px 8px;
}
.result.screen { grid-template-columns: 20px minmax(0, 1fr); }
.result.course { grid-template-columns: 76px minmax(0, 1fr) 156px; }
.result.guide { grid-template-columns: 20px minmax(0, 1fr) 156px; }
.result.active { background: var(--surface-3); outline: var(--forced-colours-ring); outline-offset: -2px; }
.result > .icon { width: 18px; height: 18px; color: var(--ink-3); }
.result.active > .icon { color: var(--info); }
.result-code { display: flex; min-width: 0; }
.result-code > .code { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.result-name {
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden;
  font-weight: 500; line-height: 1.35; overflow-wrap: anywhere;
}
.result-state { display: flex; justify-content: flex-end; }
.result-group { overflow: hidden; font-size: var(--fs-xs); color: var(--ink-3); text-align: right; text-overflow: ellipsis; white-space: nowrap; }
@media (max-width: 620px) {
  .result.course { grid-template-columns: 76px minmax(0, 1fr) 26px; }
  .result.guide { grid-template-columns: 20px minmax(0, 1fr); }
  .result-group { display: none; }
  .result-state :deep(.chip) { width: 26px; justify-content: flex-start; padding: 0 0 0 3.5px; overflow: hidden; }
}
</style>
