<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import ModalDialog from '../components/ModalDialog.vue';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { DegreeAudit } from './api.js';
import { AUDIT_MESSAGES } from './messages.js';
import { conditionLabel, formatAverage, inSchoolCheckOrder } from './present.js';

const props = defineProps<{ audit: DegreeAudit }>();
const locale = useLocale();
const m = useMessages(AUDIT_MESSAGES);
const titleId = useId();
const open = ref(false);

const forTheSchool = computed(() => inSchoolCheckOrder(props.audit.graduation.notChecked));
const allConditions = computed(() => {
  const { unmet, met, notChecked } = props.audit.graduation;
  return [...unmet, ...met, ...notChecked];
});
const breaksACap = computed(() => props.audit.terms.some((term) => term.capViolations.length > 0));
const average = (value: number | null) => formatAverage(value, locale.lang);
</script>

<template>
  <button type="button" class="btn ghost sm icon-only" aria-haspopup="dialog" :aria-label="m.coverageTitle" :title="m.coverageTitle" data-test="basis-open" @click="open = true"><Icon name="info" size="sm" /></button>
  <ModalDialog :open="open" :labelledby="titleId" :title="m.coverageTitle" @close="open = false">
    <section v-if="forTheSchool.length" data-test="conditions-not-checked">
      <h3>{{ m.notCheckedTitle }}</h3>
      <ul><li v-for="c in forTheSchool" :key="c.id">{{ conditionLabel(audit, c, m, locale.lang) }}</li></ul>
    </section>
    <section data-test="basis">
      <h3>{{ m.basisTitle }}</h3>
      <dl>
        <dt>{{ m.accumulated }}</dt><dd data-test="credits-accumulated">{{ m.creditsShort(audit.credits.accumulated) }}</dd>
        <template v-if="audit.credits.accumulated > audit.credits.towardTotal"><dt></dt><dd data-test="credits-excluded">{{ m.creditsExcluded(audit.credits.accumulated - audit.credits.towardTotal) }}</dd></template>
        <dt>{{ m.accumulatedAverage }}</dt><dd>{{ average(audit.gpa.accumulatedAverage) }}</dd>
        <dt>{{ m.average }}</dt><dd data-test="gpa-average">{{ average(audit.gpa.average) }}</dd>
        <dt>{{ m.fourPoint }}</dt><dd data-test="gpa-four-point">{{ average(audit.gpa.accumulatedAverageFourPoint) }}</dd>
        <template v-for="c in allConditions" :key="c.id"><dt>{{ conditionLabel(audit, c, m, locale.lang) }}</dt><dd>{{ c.citation }}</dd></template>
        <template v-if="breaksACap"><dt>{{ m.capBasisTitle }}</dt><dd data-test="cap-basis">{{ m.capPetitionCitation }}</dd></template>
        <template v-for="combined in audit.combinedMinimums" :key="combined.id"><dt v-if="combined.officialNotes">{{ combined.name }}</dt><dd v-if="combined.officialNotes">{{ combined.officialNotes }}</dd></template>
      </dl>
    </section>
  </ModalDialog>
</template>

<style scoped>
section + section { padding-top: 16px; border-top: 1px solid var(--line); }
ul { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 8px; font-size: var(--fs-md); color: var(--ink-2); }
li { overflow-wrap: anywhere; }
dl { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px 22px; margin: 12px 0 0; font-size: var(--fs-md); }
dt { color: var(--ink-2); overflow-wrap: anywhere; }
dd { margin: 0; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
@media (max-width: 680px) {
  dl { grid-template-columns: minmax(0, 1fr); gap: 0; }
  dd { margin-bottom: 12px; font-weight: 600; }
}
</style>
