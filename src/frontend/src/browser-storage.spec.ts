import { afterEach, describe, expect, it, vi } from 'vitest';
import { readStored, writeStored } from './browser-storage.js';

const KEY = 'omnicourse.test';

function block(method: 'getItem' | 'setItem' | 'removeItem'): void {
  vi.spyOn(Storage.prototype, method).mockImplementation(() => {
    throw new Error('blocked');
  });
}

describe.each(['localStorage', 'sessionStorage'] as const)('%s', (area) => {
  afterEach(() => {
    vi.restoreAllMocks();
    window[area].clear();
  });

  it('writes, reads and removes a value in that area only', () => {
    const other = area === 'localStorage' ? sessionStorage : localStorage;
    expect(writeStored(KEY, 'kept', area)).toBe(true);
    expect(readStored(KEY, area)).toBe('kept');
    expect(window[area].getItem(KEY)).toBe('kept');
    expect(other.getItem(KEY)).toBeNull();
    expect(writeStored(KEY, null, area)).toBe(true);
    expect(window[area].getItem(KEY)).toBeNull();
  });

  it('reads null when reading throws', () => {
    window[area].setItem(KEY, 'kept');
    block('getItem');
    expect(readStored(KEY, area)).toBeNull();
  });

  it('reports a failed write or removal without throwing', () => {
    block('setItem');
    block('removeItem');
    expect(writeStored(KEY, 'lost', area)).toBe(false);
    expect(writeStored(KEY, null, area)).toBe(false);
  });
});
