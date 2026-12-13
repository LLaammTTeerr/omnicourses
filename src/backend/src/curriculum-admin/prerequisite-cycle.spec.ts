import { describe, expect, it } from 'vitest';
import { findPrerequisiteCycle } from './prerequisite-cycle.js';

const graph = (edges: Record<string, string[]>) => new Map(Object.entries(edges));

describe('findPrerequisiteCycle', () => {
  it('names a self-loop', () => {
    expect(findPrerequisiteCycle(graph({}), 'ZZ1', ['ZZ1'])).toEqual(['ZZ1', 'ZZ1']);
  });

  it('names a 2-cycle', () => {
    expect(findPrerequisiteCycle(graph({ ZZ2: ['ZZ1'] }), 'ZZ1', ['ZZ2'])).toEqual(['ZZ1', 'ZZ2', 'ZZ1']);
  });

  it('names a long cycle, through the path that closes it', () => {
    const g = graph({ ZZ2: ['ZZ3'], ZZ3: ['ZZ4', 'ZZ9'], ZZ4: ['ZZ5'], ZZ5: ['ZZ1'], ZZ9: [] });
    expect(findPrerequisiteCycle(g, 'ZZ1', ['ZZ2'])).toEqual(['ZZ1', 'ZZ2', 'ZZ3', 'ZZ4', 'ZZ5', 'ZZ1']);
  });

  it('accepts a DAG, including a diamond where two paths share a course', () => {
    const g = graph({ ZZ2: ['ZZ4'], ZZ3: ['ZZ4'], ZZ4: ['ZZ5'], ZZ5: [] });
    expect(findPrerequisiteCycle(g, 'ZZ1', ['ZZ2', 'ZZ3'])).toBeNull();
    expect(findPrerequisiteCycle(g, 'ZZ1', [])).toBeNull();
  });

  it("replaces the course's current edges instead of adding to them", () => {
    const g = graph({ ZZ1: ['ZZ2'], ZZ2: [] });
    expect(findPrerequisiteCycle(g, 'ZZ2', ['ZZ1'])).toEqual(['ZZ2', 'ZZ1', 'ZZ2']);
    expect(findPrerequisiteCycle(graph({ ZZ1: [], ZZ2: [] }), 'ZZ2', ['ZZ1'])).toBeNull();
    expect(findPrerequisiteCycle(graph({ ZZ1: ['ZZ3'], ZZ3: [] }), 'ZZ1', [])).toBeNull();
  });

  it('names the same cycle whatever order the prerequisites come in', () => {
    const g = graph({ ZZ2: ['ZZ1'], ZZ3: ['ZZ1'] });
    expect(findPrerequisiteCycle(g, 'ZZ1', ['ZZ3', 'ZZ2'])).toEqual(['ZZ1', 'ZZ2', 'ZZ1']);
  });

  it('names the cycle through the first prerequisite in code order when several close one', () => {
    const g = graph({ ZZ2: ['ZZ1'], ZZ3: ['ZZ1'], ZZ4: ['ZZ1'], ZZ5: ['ZZ1'] });
    expect(findPrerequisiteCycle(g, 'ZZ1', ['ZZ2', 'ZZ5', 'ZZ3', 'ZZ4'])).toEqual(['ZZ1', 'ZZ2', 'ZZ1']);
  });

  it('follows the stored prerequisites in code order when several lead back', () => {
    const g = graph({ ZZ2: ['ZZ6', 'ZZ4', 'ZZ5', 'ZZ3'], ZZ3: ['ZZ1'], ZZ4: ['ZZ1'], ZZ5: ['ZZ1'], ZZ6: ['ZZ1'] });
    expect(findPrerequisiteCycle(g, 'ZZ1', ['ZZ2'])).toEqual(['ZZ1', 'ZZ2', 'ZZ3', 'ZZ1']);
  });

  it('leaves a dead end it walked out of the named cycle', () => {
    const g = graph({ ZZ2: ['ZZ8'], ZZ8: ['ZZ9'], ZZ9: [], ZZ3: ['ZZ1'] });
    expect(findPrerequisiteCycle(g, 'ZZ1', ['ZZ2', 'ZZ3'])).toEqual(['ZZ1', 'ZZ3', 'ZZ1']);
  });

  it('reads the prerequisites of a shared course only once', () => {
    const lookups: string[] = [];
    const g = graph({ ZZ2: ['ZZ4'], ZZ3: ['ZZ4'], ZZ4: ['ZZ5'], ZZ5: [] });
    const counted = { get: (code: string) => (lookups.push(code), g.get(code)) } as ReadonlyMap<string, readonly string[]>;
    expect(findPrerequisiteCycle(counted, 'ZZ1', ['ZZ2', 'ZZ3'])).toBeNull();
    expect(lookups.filter((code) => code === 'ZZ4')).toHaveLength(1);
  });
});
