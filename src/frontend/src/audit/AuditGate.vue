<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import EmptyState from '../components/EmptyState.vue';
import LoadSwap from '../components/LoadSwap.vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { AuditOutcome, DegreeAudit } from './api.js';
import { AUDIT_MESSAGES } from './messages.js';
import { readyAudit } from './present.js';

const props = defineProps<{
  status: 'loading' | 'loaded' | 'failed';
  data: AuditOutcome | null;
  transcriptFirst?: boolean;
  noTranscriptTitle?: string;
}>();
defineEmits<{ retry: [] }>();
defineSlots<{ default(props: { audit: DegreeAudit }): unknown; skeleton(): unknown }>();
const m = useMessages(AUDIT_MESSAGES);

const audit = computed(() => readyAudit(props.data));
const noTranscript = computed(() => audit.value !== null && audit.value.terms.length === 0);
</script>

<template>
  <LoadSwap :status="status" :failed-text="m.loadFailed" @retry="$emit('retry')">
    <template #skeleton><slot name="skeleton" /></template>
    <div v-if="data?.status === 'onboarding_required'" class="card" data-test="onboarding-required">
      <EmptyState icon="cap" :title="m.onboardingRequired" as="h2">
        <RouterLink class="btn primary" :to="{ name: 'onboarding' }">{{ m.finishOnboarding }}</RouterLink>
      </EmptyState>
    </div>
    <div v-else-if="data?.status === 'curriculum_not_found'" class="card" data-test="curriculum-not-found">
      <EmptyState icon="book" :title="m.curriculumNotFound" as="h2">
        <RouterLink class="btn primary" :to="{ name: 'settings' }">{{ m.openSettings }}</RouterLink>
      </EmptyState>
    </div>
    <div v-else-if="audit && noTranscript && transcriptFirst" class="card" data-test="no-transcript">
      <EmptyState icon="file" :title="noTranscriptTitle ?? m.noTranscriptTitle" as="h2">
        <RouterLink class="btn primary" :to="{ name: 'transcript' }">{{ m.enterTranscript }}</RouterLink>
      </EmptyState>
    </div>
    <div v-else-if="audit" class="stack">
      <div v-if="noTranscript" class="callout info no-transcript" data-test="no-transcript">
        <Icon name="file" />
        <b>{{ m.noTranscriptTitle }}</b>
        <RouterLink class="btn sm primary" :to="{ name: 'transcript' }">{{ m.enterTranscript }}</RouterLink>
      </div>
      <slot :audit="audit" />
    </div>
  </LoadSwap>
</template>

<style scoped>
.no-transcript { align-items: center; flex-wrap: wrap; }
.no-transcript > b { flex: 1 1 220px; }
</style>
