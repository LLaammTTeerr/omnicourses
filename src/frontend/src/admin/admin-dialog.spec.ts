import { flushPromises, mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, ref } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';
import { useAuth } from '../auth/store.js';
import { useToast } from '../shell/toast.js';
import { useAdminDialog } from './write.js';

const lost = () => Promise.reject(new TypeError('Failed to fetch'));

async function lostWrite(landedAfterReload: () => Promise<boolean>) {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  let dialog!: ReturnType<typeof useAdminDialog<string>>;
  const notice = ref(false);
  const Screen = defineComponent({
    setup() {
      useAuth().token = 'zz-token';
      dialog = useAdminDialog<string>({ fallback: 'zz-fallback', notice });
    },
    template: '<button id="zz-fallback">zz</button>',
  });
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: Screen }] });
  await router.push('/');
  mount(RouterView, { global: { plugins: [createPinia(), router] }, attachTo: document.body });
  await flushPromises();
  dialog.open('zz');
  const landed = vi.fn<() => Promise<boolean>>().mockImplementationOnce(lost).mockImplementation(landedAfterReload);
  await dialog.writes.send(lost, landed);
  expect(dialog.writes.problem.value).toEqual({ outcome: 'unknown' });
  return { dialog, notice };
}

describe('useAdminDialog: "Reload the data" after a lost answer', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('closes the dialog with the notice, not a toast, once the saved data has the change', async () => {
    const { dialog, notice } = await lostWrite(async () => true);
    const openBefore: (string | null)[] = [];
    await dialog.recheck({ before: () => void openBefore.push(dialog.dialog.value) });
    expect(openBefore).toEqual(['zz']);
    expect(dialog.dialog.value).toBeNull();
    expect(notice.value).toBe(true);
    expect(useToast().message).toBe('');
    expect(document.activeElement?.id).toBe('zz-fallback');
  });

  it.each([
    ['the saved data does not have the change', async () => false, 'not_applied'],
    ['the saved data cannot be read again', lost, 'unknown'],
  ])('keeps the dialog open when %s', async (_name, landed, outcome) => {
    const { dialog, notice } = await lostWrite(landed);
    const before = vi.fn();
    await dialog.recheck({ before });
    expect(before).not.toHaveBeenCalled();
    expect(dialog.dialog.value).toBe('zz');
    expect(dialog.writes.problem.value).toEqual({ outcome });
    expect(notice.value).toBe(false);
  });
});
