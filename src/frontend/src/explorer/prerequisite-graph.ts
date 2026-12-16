import type { CurriculumCourse, RequirementGroup } from '../curriculum/api.js';

interface Edge {
  from: string;
  to: string;
}

interface GraphCourse {
  course: CurriculumCourse;
  group: RequirementGroup;
}

export function prerequisiteGraph(groups: readonly RequirementGroup[]) {
  const courses = new Map<string, GraphCourse>();
  const prerequisites = new Map<string, Set<string>>();
  for (const group of groups) {
    for (const course of group.courses) {
      if (!courses.has(course.code)) courses.set(course.code, { course, group });
      if (course.prerequisites === null) continue;
      const listed = prerequisites.get(course.code) ?? new Set<string>();
      for (const code of course.prerequisites) listed.add(code);
      prerequisites.set(course.code, listed);
    }
  }
  const edges = [...prerequisites].flatMap(([to, codes]) => [...codes].map((from) => ({ from, to })));
  const codes = [...new Set(edges.flatMap(({ from, to }) => [from, to]))].sort();
  return { courses, edges, codes, unknown: courses.size - prerequisites.size };
}

export function dependencyColumns(codes: readonly string[], edges: readonly Edge[]): string[][] {
  const placed = new Set<string>();
  const columns: string[][] = [];
  let remaining = [...codes];
  while (remaining.length) {
    const ready = remaining.filter((code) => edges.every(({ from, to }) => to !== code || placed.has(from)));
    if (!ready.length) return [...columns, remaining];
    columns.push(ready);
    for (const code of ready) placed.add(code);
    remaining = remaining.filter((code) => !placed.has(code));
  }
  return columns;
}

function reachable(start: string, edges: readonly Edge[], direction: 'from' | 'to'): Set<string> {
  const seen = new Set([start]);
  const next = direction === 'from' ? 'to' : 'from';
  for (const code of seen) {
    for (const edge of edges) {
      if (edge[direction] === code) seen.add(edge[next]);
    }
  }
  return seen;
}

export function dependencyChain(code: string, edges: readonly Edge[]) {
  const upstream = reachable(code, edges, 'to');
  const downstream = reachable(code, edges, 'from');
  const chainEdges = edges.filter(({ from, to }) =>
    (upstream.has(from) && upstream.has(to)) || (downstream.has(from) && downstream.has(to)));
  upstream.delete(code);
  downstream.delete(code);
  return { nodes: new Set([code, ...upstream, ...downstream]), edges: new Set(chainEdges), upstream, downstream };
}
