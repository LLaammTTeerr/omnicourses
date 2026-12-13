import { afterEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { useSavedDocument } from './saved-document.js';

interface Scope {
  id: string;
}

const FIRST: Scope = { id: 'first' };

afterEach(() => vi.restoreAllMocks());

describe('the saved document as the scope on screen changes', () => {
  it('drops a read that answers after the screen left every scope, without calling it a failure', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const scope = ref<Scope | null>(FIRST);
    let answer!: (value: string) => void;
    const read = () => new Promise<string>((resolve) => (answer = resolve));
    const saved = useSavedDocument({ scope, scopeKey: (of: Scope) => of.id, read, what: 'the document', reloadId: 'doc-reload' });
    const loading = saved.load();
    scope.value = null;
    answer('first v1');
    await loading;
    expect([saved.document.value, saved.status.value]).toEqual([null, 'loading']);
    expect(logged).not.toHaveBeenCalled();
  });
});
