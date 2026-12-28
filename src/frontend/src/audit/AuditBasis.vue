<script setup lang="ts">
import { ref, useId } from 'vue';
import ModalDialog from '../components/ModalDialog.vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { DegreeAudit } from './api.js';
import AuditCoverage from './AuditCoverage.vue';
import { AUDIT_MESSAGES } from './messages.js';

defineProps<{ audit: DegreeAudit }>();
const m = useMessages(AUDIT_MESSAGES);
const titleId = useId();
const open = ref(false);
</script>

<template>
  <button type="button" class="btn ghost sm icon-only" aria-haspopup="dialog" :aria-label="m.coverageTitle" :title="m.coverageTitle" data-test="basis-open" @click="open = true"><Icon name="info" size="sm" /></button>
  <ModalDialog :open="open" :labelledby="titleId" :title="m.coverageTitle" @close="open = false">
    <AuditCoverage :audit="audit" />
  </ModalDialog>
</template>
