import { expect, it } from 'vitest';
import { dependencyChain, dependencyColumns } from './prerequisite-graph.js';

it('keeps cyclic data inspectable and includes only recorded edges in the selected chain', () => {
  const seed = { from: 'A', to: 'B' };
  const loop = { from: 'C', to: 'D' };
  const returnEdge = { from: 'D', to: 'C' };
  const onward = { from: 'B', to: 'C' };
  const sibling = { from: 'A', to: 'E' };
  const edges = [seed, loop, returnEdge, onward, sibling];

  expect(dependencyColumns(['A', 'B', 'C', 'D', 'E'], edges)).toEqual([['A'], ['B', 'E'], ['C', 'D']]);
  const chain = dependencyChain('B', edges);
  expect(chain.upstream).toEqual(new Set(['A']));
  expect(chain.downstream).toEqual(new Set(['C', 'D']));
  expect(chain.edges).toEqual(new Set([seed, loop, returnEdge, onward]));
});
