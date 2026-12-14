import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, defineComponent, h, ref, shallowRef } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';
import { mockApi } from '../testing/fetch.js';
import { signedInPinia } from '../testing/signed-in.js';
import { useCourseLinks, type Scope } from './course-links.js';
import { ADMIN_MESSAGES } from './messages.js';
import { BASE_GROUP, CURRICULUM_2025_ID, CURRICULUM_ID, curriculum, ELECTIVE_GROUP, GROUP_BASE_ID, GROUP_ELECTIVE_ID, PROGRAM_ID } from './testing/fixtures.js';

const m = ADMIN_MESSAGES.vi;
const SCOPE: Scope = { ref: { programId: PROGRAM_ID, curriculumId: CURRICULUM_ID }, programCode: 'ZZPROG', cohortYear: 2024 };
const NEXT_COHORT: Scope = { ref: { programId: PROGRAM_ID, curriculumId: CURRICULUM_2025_ID }, programCode: 'ZZPROG', cohortYear: 2025 };
const linkRoute = (code: string) => `PUT /admin/programs/${PROGRAM_ID}/cohorts/${CURRICULUM_ID}/requirement-groups/${GROUP_BASE_ID}/courses/${code}`;
const MALFORMED = { field: 'courseCode', rule: 'isCourseCode', each: false, values: { value: 'zz.1' }, message: 'courseCode: "zz.1" is not a course code (letters A-Z and digits, 2 to 20)' };
const MALFORMED_WORDED = 'Mã học phần: “zz.1” không phải là mã học phần (chữ A-Z và chữ số, dài 2 đến 20 ký tự)';
const ELSEWHERE = '/elsewhere';

let wrapper: VueWrapper | undefined;

async function linker(code: string, answer: unknown) {
  mockApi({ [linkRoute(code)]: answer });
  const pinia = signedInPinia();
  const scope = shallowRef<Scope | null>(SCOPE);
  const openId = ref<string | null>(GROUP_BASE_ID);
  const openGroup = computed(() => [BASE_GROUP, ELECTIVE_GROUP].find((group) => group.id === openId.value) ?? null);
  const notice = ref(false);
  const onScreen = (of: Scope) => scope.value?.ref.curriculumId === of.ref.curriculumId;
  let links!: ReturnType<typeof useCourseLinks>;
  const Host = defineComponent({
    setup() {
      links = useCourseLinks({ scope, openGroup, openId, stale: ref(false), notice, readSaved: async () => curriculum(), onScreen, showSaved: async () => {} });
      return () => h('input', { id: 'link-code' });
    },
  });
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: Host }, { path: ELSEWHERE, component: { render: () => null } }] });
  await router.push('/');
  wrapper = mount(RouterView, { global: { plugins: [pinia, router] } });
  links.linkCode.value = code;
  return { links, scope, openId, router };
}

function held() {
  let answer!: (response: Response) => void;
  return { route: () => new Promise<Response>((resolve) => (answer = resolve)), answer: (response: Response) => answer(response) };
}

type Linker = Awaited<ReturnType<typeof linker>>;
const openElective = (at: Linker) => (at.openId.value = GROUP_ELECTIVE_ID);
const openNextCohort = (at: Linker) => (at.scope.value = NEXT_COHORT);

async function answeredAway(code: string, response: Response, moveAway: (at: Linker) => unknown = openElective) {
  const put = held();
  const at = await linker(code, put.route);
  const linking = at.links.link();
  moveAway(at);
  put.answer(response);
  await linking;
  return at.links;
}

const inBaseGroup = (text: string) => m.earlier(m.curriculum.groupLabel(SCOPE.programCode, SCOPE.cohortYear, BASE_GROUP.name), text);
const saved = () => new Response(null, { status: 204 });

beforeEach(() => localStorage.clear());
afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  vi.restoreAllMocks();
});

describe('the answer to a link the administrator has moved away from (#160)', () => {
  it('says a link saved after another group was opened, naming the group it went to', async () => {
    const links = await answeredAway('ZZ104', saved());
    expect(links.late.value).toEqual({ tone: 'ok', text: inBaseGroup(m.curriculum.linked('ZZ104', BASE_GROUP.name)), items: [] });
    expect(links.linkCode.value).toBe('ZZ104');
  });

  it('names only the cohort when the administrator has moved to another one', async () => {
    const links = await answeredAway('ZZ104', saved(), openNextCohort);
    expect(links.late.value?.text).toBe(m.earlier(m.curriculum.cohortLabel(SCOPE.programCode, SCOPE.cohortYear), m.curriculum.linked('ZZ104', BASE_GROUP.name)));
  });

  it('gives a late refusal its own words and the errors of the code box, and leaves no problem under the box', async () => {
    const links = await answeredAway('zz.1', Response.json({ statusCode: 400, code: 'validation_failed', message: [MALFORMED.message], fieldErrors: [MALFORMED] }, { status: 400 }));
    expect(links.late.value).toEqual({ tone: 'bad', text: inBaseGroup(m.problem.validation), items: [MALFORMED_WORDED] });
    expect(links.linkProblem.value).toBeNull();
  });

  it('says a late refusal for a code the catalog lacks in the words of the link box, with nothing listed', async () => {
    const links = await answeredAway('ZZ999', Response.json({ statusCode: 404, code: 'not_found', message: 'No catalog course has the code ZZ999; a catalog maintainer adds it first' }, { status: 404 }));
    expect(links.late.value).toEqual({ tone: 'bad', text: inBaseGroup(m.curriculum.linkNotFound), items: [] });
  });

  it('says nothing about a link whose answer ended the session', async () => {
    const links = await answeredAway('ZZ104', new Response(null, { status: 401 }));
    expect(links.late.value).toBeNull();
  });
});

describe('leaving the page while a link is being saved', () => {
  it('keeps the administrator on the page until the link is answered', async () => {
    const put = held();
    const { links, router } = await linker('ZZ104', put.route);
    const linking = links.link();
    await router.push(ELSEWHERE);
    expect(router.currentRoute.value.path).toBe('/');
    put.answer(saved());
    await linking;
  });
});
