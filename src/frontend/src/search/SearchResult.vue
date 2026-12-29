<script setup lang="ts">
import { computed } from 'vue';
import { shownState } from '../components/course-state.js';
import { courseName } from '../curriculum/present.js';
import { groupClass } from '../groups.js';
import { GUIDE_MESSAGES } from '../guides/messages.js';
import { pickText } from '../guides/pick-text.js';
import { GUIDE_GROUP_ICONS } from '../guides/present.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { courseStateOf, type Result } from './results.js';

const props = defineProps<{ result: Result; active: boolean }>();
const locale = useLocale();
const guideWords = useMessages(GUIDE_MESSAGES);

const guideTitle = computed(() => (props.result.kind === 'guide' ? pickText(props.result.guide.texts, locale.lang) : null));
const state = computed(() => {
  const known = props.result.kind === 'course' ? courseStateOf(props.result.entry.standing) : null;
  return known && shownState(known, locale.lang);
});
</script>

<template>
  <div role="option" :aria-selected="active" :class="['result', result.kind, { active }]" :data-test="result.id">
    <span v-if="result.kind === 'screen'" class="icon-label">
      <Icon :name="result.screen.icon" /><span class="result-name">{{ result.screen.label[locale.lang] }}</span>
    </span>
    <template v-else-if="result.kind === 'course'">
      <span class="result-code"><span :class="['code', 'c', groupClass(result.entry.group)]">{{ result.entry.course.code }}</span></span>
      <span class="result-name" :title="courseName(result.entry.course, locale.lang)">{{ courseName(result.entry.course, locale.lang) }}</span>
      <span class="result-state">
        <span v-if="state?.icon" :class="['chip', state.tone === 'failed' ? 'bad' : state.tone]"><Icon :name="state.icon" size="sm" /><span>{{ state.text }}</span></span>
        <span v-else-if="state" class="result-quiet">{{ state.text }}</span>
      </span>
    </template>
    <template v-else>
      <span class="icon-label">
        <Icon :name="GUIDE_GROUP_ICONS[result.guide.group]" /><span class="result-name" :lang="guideTitle?.lang" :title="guideTitle?.text.title">{{ guideTitle?.text.title }}</span>
      </span>
      <span class="result-quiet">{{ guideWords.groups[result.guide.group] }}</span>
    </template>
  </div>
</template>

<style scoped>
.result {
  display: grid; align-items: center; column-gap: 12px; height: 48px; padding: 0 var(--row-pad); border-radius: var(--r-sm);
  font-size: var(--fs-md); line-height: var(--label-line); cursor: pointer; scroll-margin-block: 36px 8px;
}
.result.screen { grid-template-columns: minmax(0, 1fr); }
.result.course { grid-template-columns: 76px minmax(0, 1fr) 156px; }
.result.guide { grid-template-columns: minmax(0, 1fr) 156px; }
.result.active { background: var(--surface-3); outline: var(--forced-colours-ring); outline-offset: -2px; }
.result > .icon-label { gap: 12px; min-width: 0; }
.icon-label > .icon { color: var(--ink-3); }
.result.active .icon-label > .icon { color: var(--info); }
.result-code { display: flex; min-width: 0; }
.result-code > .code { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.result-name { display: -webkit-box; min-width: 0; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; font-weight: 500; overflow-wrap: anywhere; }
.result-state { display: flex; justify-content: flex-end; min-width: 0; }
.result-quiet { overflow: hidden; font-size: var(--fs-xs); line-height: var(--label-line); color: var(--ink-3); text-align: right; text-overflow: ellipsis; white-space: nowrap; }
@media (max-width: 620px) {
  .result.course { grid-template-columns: 76px minmax(0, 1fr) 26px; }
  .result.guide { grid-template-columns: minmax(0, 1fr); }
  .result.guide > .result-quiet { display: none; }
  .result-state > .chip { width: 26px; justify-content: flex-start; padding: 0 0 0 3.5px; overflow: hidden; }
  .result-state > .result-quiet { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); }
}
</style>
