import { afterEach, describe, expect, it, vi } from 'vitest';
import { readLastPlan, rememberLastPlan } from './last-plan.js';

describe('the last plan the student opened', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('is null before any plan was opened', () => {
    expect(readLastPlan()).toBeNull();
  });

  it('remembers the id of the plan opened last', () => {
    rememberLastPlan('plan-1');
    rememberLastPlan('plan-2');
    expect(readLastPlan()).toBe('plan-2');
  });

  it('reads null and remembers nothing when the browser refuses storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage disabled');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage disabled');
    });
    expect(readLastPlan()).toBeNull();
    expect(() => rememberLastPlan('plan-1')).not.toThrow();
  });
});
