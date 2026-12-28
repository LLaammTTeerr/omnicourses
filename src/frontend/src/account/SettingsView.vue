<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { focusDialogOpener, runThenFocus } from '../focus.js';
import { useRouter } from 'vue-router';
import { byField, codePoints, failureKind, statusOf, type HttpError } from '../api.js';
import { reportFailure, useAsyncLoad, useAttempt } from '../async-load.js';
import type { UpdateProfileDto } from '../api-contract.generated.js';
import type { Session, User } from '../auth/api.js';
import { useAuth } from '../auth/store.js';
import LoadFailed from '../components/LoadFailed.vue';
import LoadSwap from '../components/LoadSwap.vue';
import ModalDialog from '../components/ModalDialog.vue';
import Skeleton from '../components/Skeleton.vue';
import { formatDateTime, LANGUAGES, useLocale, useMessages, type Lang } from '../locale.js';
import { shake } from '../motion.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import { useTheme } from '../shell/theme.js';
import { useToast } from '../shell/toast.js';
import { CLASS_NAME_MAX_LENGTH, EXPORT_FILE_NAME, exportAccount, listSessions, revokeOtherSessions, revokeSession, saveFile, STUDENT_ID_PATTERN, updateProfile } from './api.js';
import StudySettings from '../onboarding/StudySettings.vue';
import DeleteAccountDialog from './DeleteAccountDialog.vue';
import { SETTINGS_MESSAGES } from './messages.js';
import { describeDevice } from './user-agent.js';

const auth = useAuth();
const locale = useLocale();
const router = useRouter();
const theme = useTheme();
const toast = useToast();
const m = useMessages(SETTINGS_MESSAGES);

const sessions = useAsyncLoad('the sessions', () => listSessions());
const lastUsed = (session: Session) => session.lastUsedAt ?? session.createdAt;
const sorted = computed(() =>
  [...(sessions.data.value ?? [])].sort((a, b) => Number(b.current) - Number(a.current) || lastUsed(b).localeCompare(lastUsed(a))),
);
const deviceName = (session: Session) => describeDevice(session.userAgent) ?? m.value.unknownDevice;
const when = (iso: string) => formatDateTime(iso, locale.lang);

const revoking = ref<Session | 'others' | null>(null);
const revokeBusy = ref(false);
const securityTitle = ref<HTMLElement | null>(null);

const retrySessions = runThenFocus(sessions.reload, securityTitle);

function openRevocation(session: Session | 'others', event: MouseEvent): void {
  focusDialogOpener(event);
  revoking.value = session;
}

async function revokeUnlessEnded(id: string): Promise<void> {
  try {
    await revokeSession(id);
  } catch (e) {
    if (statusOf(e) !== 404) throw e;
  }
}
async function revoke(): Promise<void> {
  const session = revoking.value;
  if (!session) return;
  revokeBusy.value = true;
  try {
    if (session === 'others') {
      await revokeOtherSessions();
      toast.show(m.value.signedOutOthers);
    } else {
      await revokeUnlessEnded(session.id);
      toast.show(m.value.revoked);
    }
  } catch (e) {
    if (reportFailure('Revoking a session', e)) toast.show(session === 'others' ? m.value.signOutOthersFailed : m.value.revokeFailed);
    return;
  } finally {
    revokeBusy.value = false;
    revoking.value = null;
  }
  await sessions.reload();
  await nextTick();
  securityTitle.value?.focus();
}

const { busy: exporting, error: exportError, run: attemptExport } = useAttempt(() => m.value.exportFailed);
async function download(): Promise<void> {
  if (exporting.value) return;
  await attemptExport('Exporting the account', async () => {
    saveFile(await exportAccount(), EXPORT_FILE_NAME);
    toast.show(m.value.exported(EXPORT_FILE_NAME));
  });
}

const deleting = ref(false);
function openDeletionDialog(button: HTMLButtonElement): void {
  button.focus({ preventScroll: true });
  deleting.value = true;
}

const storedProfile = (user: User | null) => ({ studentId: user?.studentId ?? '', className: user?.className ?? '' });
let shownProfile = storedProfile(auth.user);
const studentId = ref(shownProfile.studentId);
const className = ref(shownProfile.className);
function showProfile(user: User | null): void {
  shownProfile = storedProfile(user);
  studentId.value = shownProfile.studentId;
  className.value = shownProfile.className;
}
const stopFillingProfile = watch(
  () => auth.unconfirmed,
  (unconfirmed) => {
    if (unconfirmed) return;
    showProfile(auth.user);
    stopFillingProfile();
  },
);
const profileChecked = ref(false);
const profileSaving = ref(false);
const profileFailed = ref(false);
const profileForm = ref<HTMLFormElement | null>(null);
const PROFILE_FIELD_IDS = { studentId: 'student-id', className: 'class-name' } as const;
type ProfileField = keyof typeof PROFILE_FIELD_IDS;
const PROFILE_FIELDS = Object.keys(PROFILE_FIELD_IDS) as ProfileField[];
const refused = ref<ProfileField[]>([]);
const studentIdMalformed = computed(() => profileChecked.value && studentId.value.trim() !== '' && !STUDENT_ID_PATTERN.test(studentId.value.trim()));
const classNameTooLong = computed(() => profileChecked.value && codePoints(className.value.trim()) > CLASS_NAME_MAX_LENGTH);
const studentIdInvalid = computed(() => studentIdMalformed.value || refused.value.includes('studentId'));
const classNameError = computed(() => {
  if (classNameTooLong.value) return m.value.classNameTooLong;
  return refused.value.includes('className') ? m.value.classNameRefused : null;
});
async function showRefused(fields: ProfileField[]): Promise<void> {
  refused.value = fields;
  shake(profileForm.value);
  await nextTick();
  document.getElementById(PROFILE_FIELD_IDS[fields[0]!])?.focus();
}
function editedProfile(): UpdateProfileDto {
  const edits: UpdateProfileDto = {};
  const id = studentId.value.trim();
  const group = className.value.trim();
  if (id !== shownProfile.studentId) edits.studentId = id || null;
  if (group !== shownProfile.className) edits.className = group || null;
  return edits;
}
async function saveProfile(): Promise<void> {
  profileChecked.value = !auth.unconfirmed;
  if (profileSaving.value) return;
  refused.value = [];
  profileFailed.value = false;
  if (studentIdMalformed.value || classNameTooLong.value) {
    shake(profileForm.value);
    return;
  }
  profileSaving.value = true;
  try {
    if (auth.unconfirmed) {
      profileFailed.value = (await auth.renew()) !== null;
      if (profileFailed.value) shake(profileForm.value);
      return;
    }
    const saved = await updateProfile(editedProfile());
    auth.setUser(saved);
    showProfile(saved);
    profileChecked.value = false;
    toast.show(m.value.profileSaved);
  } catch (e) {
    const kind = failureKind(e);
    if (kind === 'unauthorized') return;
    const named = kind === 'invalid' ? byField((e as HttpError).details, PROFILE_FIELDS).fields : {};
    const fields = PROFILE_FIELDS.filter((field) => named[field]);
    if (fields.length) return await showRefused(fields);
    console.error('Saving the student ID and class failed with status', statusOf(e));
    profileFailed.value = true;
    shake(profileForm.value);
  } finally {
    profileSaving.value = false;
  }
}

const userIdField = ref<HTMLInputElement | null>(null);
function selectUserId(): void {
  const field = userIdField.value;
  field?.select();
  if (field?.matches(':focus-visible')) field.scrollIntoView?.({ block: 'nearest' });
}

async function copyUserId(): Promise<void> {
  const id = auth.user?.id;
  if (!id) return;
  try {
    await navigator.clipboard.writeText(id);
    toast.show(m.value.userIdCopied);
  } catch (e) {
    console.error('Copying the user ID failed:', e);
    userIdField.value?.select();
    toast.show(m.value.userIdNotCopied);
  }
}

async function signOut(): Promise<void> {
  await router.push({ name: 'home' });
  await auth.signOut();
  toast.show(m.value.signedOut);
}

const languages = Object.keys(LANGUAGES) as Lang[];
usePageTitle(() => m.value.title);
</script>

<template>
  <div class="page settings-page">
    <header class="page-head">
      <h1>{{ m.title }}</h1>
      <button class="btn sign-out" type="button" @click="signOut"><Icon name="logout" size="sm" />{{ m.signOut }}</button>
    </header>
    <div class="settings">
      <nav class="card snav" :aria-label="m.sections">
        <a href="#profile">{{ m.profile }}</a>
        <a href="#study">{{ m.study }}</a>
        <a href="#look">{{ m.look }}</a>
        <a href="#security">{{ m.sessions }}</a>
        <a href="#data">{{ m.data }}</a>
      </nav>

      <div class="stack">
        <section id="profile" class="card flush" aria-labelledby="profile-title">
          <div class="card-head"><h2 id="profile-title">{{ m.profile }}</h2></div>
          <dl class="identity">
            <div><dt>{{ m.displayName }}</dt><dd data-test="display-name">{{ auth.user?.displayName }}</dd></div>
            <div><dt>{{ m.email }}</dt><dd>{{ auth.user?.email }}</dd></div>
          </dl>
          <form ref="profileForm" class="profile-form" novalidate data-test="profile-form" @submit.prevent="saveProfile">
            <div class="field">
              <label class="label" for="student-id">{{ m.studentId }}</label>
              <input
                id="student-id"
                v-model="studentId"
                :readonly="auth.unconfirmed"
                class="input"
                type="text"
                inputmode="numeric"
                autocomplete="off"
                data-test="student-id"
                :aria-invalid="studentIdInvalid"
                :aria-describedby="studentIdInvalid ? 'student-id-error' : 'profile-note'"
              />
              <p id="student-id-error" class="field-msg" :role="studentIdInvalid ? 'alert' : undefined"><template v-if="studentIdInvalid"><Icon name="alert" size="sm" />{{ m.studentIdInvalid }}</template></p>
            </div>
            <div class="field">
              <label class="label" for="class-name">{{ m.className }}</label>
              <input
                id="class-name"
                v-model="className"
                :readonly="auth.unconfirmed"
                class="input"
                type="text"
                autocomplete="off"
                data-test="class-name"
                :aria-invalid="classNameError !== null"
                :aria-describedby="classNameError ? 'class-name-error' : 'profile-note'"
              />
              <p id="class-name-error" class="field-msg" :role="classNameError ? 'alert' : undefined"><template v-if="classNameError"><Icon name="alert" size="sm" />{{ classNameError }}</template></p>
            </div>
            <div class="form-foot profile-foot">
              <div class="form-msg">
                <p v-if="profileFailed" class="callout bad" role="alert" data-test="profile-save-failed"><Icon name="alert" size="sm" /><span>{{ m.profileSaveFailed }}</span></p>
                <p v-else id="profile-note" class="hint">{{ m.profileNote }}</p>
              </div>
              <button class="btn primary" type="submit" :aria-disabled="profileSaving || undefined">{{ m.saveProfile }}</button>
            </div>
          </form>
        </section>

        <StudySettings />

        <section id="look" class="card flush" aria-labelledby="look-title">
          <div class="card-head"><h2 id="look-title">{{ m.look }}</h2></div>
          <div class="srow">
            <span id="theme-label" class="label">{{ m.theme }}</span>
            <div class="seg" role="group" aria-labelledby="theme-label">
              <button type="button" :aria-pressed="theme.theme === 'light'" @click="theme.set('light')"><Icon name="sun" size="sm" />{{ m.light }}</button>
              <button type="button" :aria-pressed="theme.theme === 'dark'" @click="theme.set('dark')"><Icon name="moon" size="sm" />{{ m.dark }}</button>
            </div>
          </div>
          <div class="srow">
            <span id="language-label" class="label">{{ m.language }}</span>
            <div class="seg" role="group" aria-labelledby="language-label">
              <button v-for="lang in languages" :key="lang" type="button" :lang="lang" :aria-pressed="locale.lang === lang" @click="locale.set(lang)">
                {{ LANGUAGES[lang].name }}
              </button>
            </div>
          </div>
        </section>

        <section id="security" class="card flush" aria-labelledby="security-title">
          <div class="card-head">
            <h2 id="security-title" ref="securityTitle" tabindex="-1">{{ m.sessions }}</h2>
            <button v-if="sorted.some((session) => !session.current)" class="btn sm" type="button" data-test="sign-out-others" :disabled="revokeBusy" @click="openRevocation('others', $event)">
              {{ m.signOutOthers }}
            </button>
          </div>
          <LoadSwap class="devices" :status="sessions.status.value" :failed-text="m.sessionsFailed" @retry="retrySessions">
            <template #skeleton><Skeleton shape="row" :count="2" :columns="3" height="56px" /></template>
            <LoadFailed v-if="sessions.error.value" class="refresh-failed" :text="m.sessionsFailed" @retry="retrySessions" />
            <div class="table-wrap">
              <table class="table sessions" data-test="sessions">
                <thead>
                  <tr>
                    <th scope="col">{{ m.device }}</th>
                    <th scope="col">{{ m.signedInAt }}</th>
                    <th scope="col">{{ m.lastUsedAt }}</th>
                    <th scope="col"><span class="sr-only">{{ m.revoke }}</span></th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="session in sorted" :key="session.id">
                    <td class="b" :title="session.userAgent ?? undefined">
                      <span class="device">{{ deviceName(session) }} <span v-if="session.current" class="chip">{{ m.thisDevice }}</span></span>
                    </td>
                    <td :data-label="m.signedInAt">{{ when(session.createdAt) }}</td>
                    <td :data-label="m.lastUsedAt">{{ when(lastUsed(session)) }}</td>
                    <td class="r">
                      <button v-if="!session.current" class="btn sm" type="button" :aria-label="m.revokeLabel(deviceName(session))" @click="openRevocation(session, $event)">{{ m.revoke }}</button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p class="devices-note hint">{{ m.sessionsNote }}</p>
          </LoadSwap>
        </section>

        <section id="data" class="card flush" aria-labelledby="data-title">
          <div class="card-head"><h2 id="data-title">{{ m.data }}</h2></div>
          <div class="srow">
            <div class="txt">
              <p v-if="exportError" class="field-error" role="alert">{{ exportError }}</p>
              <p v-else>{{ m.exportNote }}</p>
            </div>
            <button class="btn" type="button" :aria-disabled="exporting || undefined" data-test="export" @click="download"><Icon name="download" size="sm" />{{ m.export }}</button>
          </div>
          <div class="srow">
            <div class="txt"><p>{{ m.deleteNote }}</p></div>
            <button class="btn danger" type="button" @click="openDeletionDialog($event.currentTarget as HTMLButtonElement)"><Icon name="trash" size="sm" />{{ m.delete }}</button>
          </div>
        </section>

        <details class="card flush staff" data-test="staff-access">
          <summary><h2>{{ m.staff }}</h2><Icon name="chev" size="sm" /></summary>
          <div class="srow">
            <div class="txt"><label class="label" for="user-id">{{ m.userId }}</label><p>{{ m.userIdNote }}</p></div>
            <div class="user-id">
              <input id="user-id" ref="userIdField" class="input mono" type="text" readonly :value="auth.user?.id" data-test="user-id" @focus="selectUserId" />
              <button class="btn" type="button" data-test="copy-user-id" @click="copyUserId"><Icon name="copy" size="sm" />{{ m.copy }}</button>
            </div>
          </div>
        </details>
      </div>
    </div>

    <ModalDialog
      :open="revoking !== null"
      role="alertdialog"
      labelledby="revoke-title"
      :title="revoking === 'others' ? m.signOutOthers : m.revokeTitle"
      describedby="revoke-body"
      :busy="revokeBusy"
      @close="revoking = null"
    >
      <p id="revoke-body" class="t2">{{ revoking === 'others' ? m.signOutOthersBody : revoking && m.revokeBody(deviceName(revoking)) }}</p>
      <div class="acts">
        <button class="btn" type="button" autofocus :disabled="revokeBusy" @click="revoking = null">{{ m.cancel }}</button>
        <button class="btn danger" type="button" :disabled="revokeBusy" :data-test="revoking === 'others' ? 'confirm-sign-out-others' : undefined" @click="revoke">{{ revoking === 'others' ? m.signOutOthers : m.revoke }}</button>
      </div>
    </ModalDialog>
    <DeleteAccountDialog :open="deleting" @close="deleting = false" />
  </div>
</template>

<style scoped>
.settings-page { max-width: 1080px; }
.page-head { flex-wrap: nowrap; }
.settings { display: grid; grid-template-columns: minmax(0, 1fr) 220px; gap: 22px; align-items: start; }
.settings > .stack { grid-row: 1; grid-column: 1; }
.snav { grid-column: 2; display: grid; gap: 4px; padding: 8px; position: sticky; top: 20px; }
.snav a { padding: 8px 12px; border-radius: var(--r-sm); text-decoration: none; font-weight: 600; color: var(--ink-2); font-size: var(--fs-md); transition: background-color var(--dur-small) var(--ease-out); }
@media (hover: hover) { .snav a:hover { background: var(--surface-2); color: var(--ink); } }
.settings :deep(section) { scroll-margin-top: 20px; }

.identity { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px 22px; margin: 0; padding: 8px 22px 16px; }
dt { font-size: var(--fs-sm); color: var(--ink-3); }
dd { margin: 4px 0 0; font-weight: 600; overflow-wrap: anywhere; }
.profile-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 22px; padding: 16px 22px; border-top: 1px solid var(--line); }
.profile-form .input[readonly] { font-size: inherit; }
.profile-foot { grid-column: 1 / -1; }

.srow { display: flex; justify-content: space-between; align-items: center; gap: 12px 22px; padding: 16px 22px; border-top: 1px solid var(--line); flex-wrap: wrap; }
.card-head + .srow { border-top: 0; }
.srow .txt { min-width: 0; flex: 1 1 260px; }
.srow .txt p { font-size: var(--fs-md); }
.srow .txt p:not(.field-error) { color: var(--ink-2); }
.user-id { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-width: 0; }
.user-id .input { flex: 1 1 calc(36ch + 28px); width: calc(36ch + 28px); min-width: 0; }

.field-msg .icon { margin-right: 6px; vertical-align: text-bottom; }

.staff summary { display: flex; align-items: center; justify-content: space-between; padding: 16px 22px; border-radius: var(--r); cursor: pointer; list-style: none; }
.staff summary::-webkit-details-marker { display: none; }
.staff h2 { font-size: var(--fs-body); color: var(--ink-2); }
.staff summary .icon { color: var(--ink-3); transition: transform var(--dur-small) var(--ease-move); }
.staff[open] summary .icon { transform: rotate(90deg); }

.devices { padding: 0 8px; }
.refresh-failed { margin: 8px 14px; }
.device { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; }
.devices-note { padding: 8px 14px 16px; }

@media (max-width: 960px) {
  .settings { grid-template-columns: minmax(0, 1fr); }
  .snav { display: none; }
}
@media (max-width: 620px) {
  .identity, .profile-form { grid-template-columns: minmax(0, 1fr); padding-inline: 16px; }
  .srow, .staff summary { padding: 16px; }
  .devices { padding: 0; }
  .devices-note { padding: 8px 16px 16px; }
  .sessions thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .sessions tr { display: grid; gap: 4px; padding: 12px 16px; border-top: 1px solid var(--line); }
  .sessions tr:first-child { border-top: 0; }
  .sessions td { display: block; padding: 0; border: 0; text-align: left; }
  .sessions td[data-label]::before { content: attr(data-label) ': '; color: var(--ink-3); }
  .sessions td.r { text-align: left; margin-top: 4px; }
  .sessions td.r:empty { display: none; }
}
</style>
