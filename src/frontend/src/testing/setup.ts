import { enableAutoUnmount } from '@vue/test-utils';
import { afterEach, beforeEach } from 'vitest';
import { restoreMocksAfterCheckingCalls } from './fetch.js';

afterEach(restoreMocksAfterCheckingCalls);
if (typeof document !== 'undefined') {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  enableAutoUnmount(afterEach);
}
