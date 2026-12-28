<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router';
import LoadFailed from '../components/LoadFailed.vue';
import LoadSwap from '../components/LoadSwap.vue';
import Skeleton from '../components/Skeleton.vue';
import { useMessages } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import { focusOnceRendered, runThenFocus } from '../focus.js';
import { ADMIN_MESSAGES } from './messages.js';
import { ADMIN_SECTIONS, opens } from './sections.js';
import { useAdminAccess } from './access.js';

const access = useAdminAccess();
const route = useRoute();
const router = useRouter();
const m = useMessages(ADMIN_MESSAGES);

const checking = ref(true);
const title = ref<HTMLHeadingElement | null>(null);
async function check(): Promise<void> {
  checking.value = true;
  await access.load({ fresh: true });
  checking.value = false;
}
onMounted(check);
const retryCheck = runThenFocus(check, title);

const sections = computed(() => ADMIN_SECTIONS.filter((section) => opens(section, access.holds)));
const wanted = computed(() => ADMIN_SECTIONS.find((section) => section.route === route.name) ?? null);
const denied = computed(() => (wanted.value && !opens(wanted.value, access.holds) ? wanted.value : null));
const deniedNames = computed(() => (denied.value ? m.value.anyOf(denied.value.permissions.map((permission) => m.value.permissions[permission])) : ''));

const pinnedRoute = ref<string | null>(null);
watch(
  () => access.refusal,
  (refusal) => (pinnedRoute.value = refusal ? String(route.name) : null),
);
watch(
  () => route.name,
  () => (pinnedRoute.value = null),
);
const pinned = computed(() => access.refusal !== null && pinnedRoute.value === route.name);
onBeforeUnmount(() => (access.refusal = null));
async function release(): Promise<void> {
  access.refusal = null;
  await focusOnceRendered(title);
}

watch(
  [() => route.name, sections, checking],
  () => {
    if (!checking.value && route.name === 'admin' && sections.value[0]) void router.replace({ name: sections.value[0].route });
  },
  { immediate: true },
);

function showWholeSectionLink(event: FocusEvent): void {
  const link = event.target as HTMLElement;
  if (link.matches(':focus-visible')) link.scrollIntoView?.({ block: 'nearest' });
}

usePageTitle(() => m.value.title);
</script>

<template>
  <div class="page admin-page">
    <header class="page-head">
      <div>
        <h1 id="admin-title" ref="title" tabindex="-1">{{ m.title }}</h1>
      </div>
      <ul v-if="!checking && access.any" class="admin-held" :aria-label="m.yourPermissions" data-test="admin-held">
        <li v-for="grant in access.grants?.programs" :key="grant.programId" class="chip"><Icon name="key" size="sm" />{{ m.programGrant(grant.programCode) }}</li>
        <li v-for="grant in access.grants?.permissions" :key="grant.permission" class="chip"><Icon name="key" size="sm" />{{ m.permissions[grant.permission] }}</li>
      </ul>
    </header>

    <LoadSwap v-if="checking" status="loading" :failed-text="m.grantsFailed" data-test="admin-loading">
      <template #skeleton><Skeleton shape="row" :count="6" :columns="4" /></template>
    </LoadSwap>
    <template v-else>
      <div v-if="access.refusal" class="callout bad admin-refused" role="alert" data-test="admin-refused" :data-permission="access.refusal.permission ?? ''">
        <Icon name="alert" />
        <div>
          <p>{{ m.refused(access.refusal.permission && m.permissions[access.refusal.permission]) }}</p>
          <p v-if="pinned">{{ m.refusedKept }}</p>
          <button class="btn sm" type="button" data-test="admin-refused-close" @click="release">{{ pinned ? m.refusedReload : m.close }}</button>
        </div>
      </div>

      <LoadFailed v-if="!access.grants && !pinned" :text="m.grantsFailed" data-test="admin-grants-failed" @retry="retryCheck" />
      <section v-else-if="!access.any && !pinned" class="card admin-none" aria-labelledby="admin-none-title" data-test="admin-no-permission">
        <span class="ic" aria-hidden="true"><Icon name="lock" /></span>
        <h2 id="admin-none-title">{{ m.noPermissionTitle }}</h2>
        <p class="t2">{{ m.noPermissionText }}</p>
        <p class="t2">{{ m.noPermissionHow }}</p>
        <RouterLink class="btn" :to="{ name: 'settings', hash: '#profile' }">{{ m.openSettings }}</RouterLink>
      </section>
      <template v-else>
        <nav v-if="sections.length" class="seg admin-tabs" :aria-label="m.sections" data-test="admin-tabs" @focusin="showWholeSectionLink">
          <RouterLink v-for="section in sections" :key="section.id" :to="{ name: section.route }" :data-test="`admin-tab-${section.id}`">
            {{ m.sectionNames[section.id] }}
          </RouterLink>
        </nav>
        <p v-if="denied && !pinned" class="callout bad" role="alert" data-test="admin-section-denied" :data-permission="denied.permissions.join(' ')">
          <Icon name="lock" /><span>{{ m.sectionDenied(deniedNames) }}</span>
        </p>
        <RouterView v-else />
      </template>
    </template>
  </div>
</template>

<style scoped>
.admin-page { max-width: 1360px; }
.admin-held { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.admin-tabs { justify-self: start; }
.admin-tabs a { display: inline-flex; align-items: center; gap: 6px; padding: 7px 14px; border-radius: var(--r-sm); font-weight: 600; font-size: var(--fs-md); color: var(--ink-2); text-decoration: none; }
.admin-tabs a.router-link-active { background: var(--surface); color: var(--ink); box-shadow: var(--shadow-sm); }
.admin-tabs a.router-link-active:not(:focus-visible) { outline: 1px solid var(--edge); }
.admin-none { display: grid; gap: 12px; justify-items: start; max-width: 640px; }
.admin-refused > div { display: grid; gap: 6px; justify-items: start; min-width: 0; }
#admin-title:focus { outline: none; }
.admin-none .ic { width: 44px; height: 44px; border-radius: var(--r-pill); display: grid; place-items: center; background: var(--surface-3); color: var(--ink-2); }

:deep(.admin-section) { display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; }
:deep(.admin-tools) { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; padding: 6px 22px 20px; }
:deep(.link-form) { display: flex; align-items: flex-end; gap: 10px; flex-wrap: wrap; }
:deep(.link-form .field) { flex: 0 1 220px; min-width: 0; }
:deep(.link-form label), :deep(.link-form .label) { font-weight: 600; font-size: var(--fs-md); }
:deep(.admin-section .table th[scope='row']) { text-align: left; font-size: var(--fs-md); color: var(--ink); padding: 12px 14px; border-bottom: 1px solid var(--line); white-space: normal; font-weight: 600; }
:deep(.admin-section .table tr:last-child th[scope='row']), :deep(dialog.modal .table tr:last-child th[scope='row']) { border-bottom: 0; }
:deep(.selecting-one-cell) { user-select: none; }
:deep(.selecting-one-cell .selected-cell) { user-select: text; }
:deep(tr.clickable) { cursor: pointer; }
:deep(tr.clickable:hover > *) { background: var(--surface-2); }
:deep(.btn.remove:hover:not(:disabled)) { color: var(--bad); }
:deep(.optional) { margin-left: 4px; font-weight: 400; color: var(--ink-3); }
:deep(.admin-section .row-acts) { display: flex; justify-content: flex-end; align-items: center; gap: 6px; }
:deep(.admin-form) { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
:deep(.admin-form label), :deep(.admin-form legend) { font-weight: 600; font-size: var(--fs-md); }
:deep(.admin-form .check) { font-weight: 400; font-size: var(--fs-md); }
:deep(.admin-choices) { border: 0; margin: 0; padding: 0; min-width: 0; }
:deep(.admin-choices legend) { padding: 0; margin-bottom: 6px; }
:deep(.admin-form textarea.input) { resize: vertical; min-height: 76px; }
@media (min-width: 761px) {
  :deep(.table-wrap.long) { max-height: 70dvh; overflow: auto; }
  :deep(.table-wrap.long thead th) { position: sticky; top: 0; z-index: 1; background: var(--surface); }
}
@media (max-width: 620px) {
  :deep(.admin-tools) { padding: 6px 16px 16px; }
  :deep(.link-form .field) { flex: 1 1 100%; }
}
@media (max-width: 760px) {
  .admin-tabs { --touch-target: 44px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); justify-self: stretch; }
  .admin-tabs a { min-height: var(--touch-target); justify-content: center; text-align: center; }
  .admin-tabs a:only-child { grid-column: 1 / -1; }
  :deep(.admin-cards thead) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  :deep(.admin-cards thead .sort) { visibility: hidden; }
  :deep(.admin-cards), :deep(.admin-cards tbody) { display: block; }
  :deep(.admin-cards tr) { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px 12px; padding: 12px 16px; border-top: 1px solid var(--line); }
  :deep(.admin-cards tbody tr:first-child) { border-top: 0; }
  :deep(.admin-section .admin-cards tr > th[scope='row']), :deep(.admin-section .admin-cards tr > td) { display: block; padding: 0; border: 0; text-align: left; background: none; min-width: 0; }
  :deep(.admin-cards td[data-label]::before) { content: attr(data-label); display: block; font-size: var(--fs-xs); font-weight: 600; color: var(--ink-3); }
  :deep(.admin-cards th[scope='row']), :deep(.admin-cards td.acts), :deep(.admin-cards td.wide) { grid-column: 1 / -1; }
  :deep(.admin-section .admin-cards .row-acts) { justify-content: flex-start; flex-wrap: wrap; }
}
</style>
