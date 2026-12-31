import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { functionComplexities } from './complexity.mjs';

const complexityOf = (body) => functionComplexities(`function f(a, b, c, d) { ${body} }`)[0].complexity;

describe('functionComplexities', () => {
  for (const [name, body, expected] of [
    ['straight code', 'a(); return b;', 0],
    ['one branch', 'if (a) b();', 1],
    ['a chain of branches, one for each', 'if (a) b(); else if (b) c(); else d();', 3],
    ['a branch inside a branch, counted deeper', 'if (a) { if (b) c(); }', 3],
    ['a branch after an else', 'if (a) b(); else { if (c) d(); }', 4],
    ['every kind of loop', 'for (;;) a(); for (const x of a) b(x); for (const x in a) b(x); while (a) b(); do a(); while (b);', 5],
    ['a condition inside a loop', 'for (const x of a) if (x) b();', 3],
    ['a ternary inside a ternary', 'return a ? (b ? 1 : 2) : 3;', 3],
    ['a switch, whatever its number of cases', 'switch (a) { case 1: return b; case 2: return c; default: return d; }', 1],
    ['a branch inside a switch', 'switch (a) { case 1: if (b) c(); }', 3],
    ['a catch and what it holds', 'try { a(); } catch { if (b) c(); } finally { d(); }', 3],
    ['one run of ands', 'return a && b && c;', 1],
    ['ands split by an or', 'return (a && b) || (c && d);', 2],
    ['ands inside brackets, as one run', 'return a && (b && c);', 1],
    ['defaults, which are easy to read', 'return a || b ?? c;', 0],
    ['a jump to a label', 'outer: for (const x of a) { continue outer; }', 2],
  ]) {
    it(`scores ${name}`, () => assert.equal(complexityOf(body), expected));
  }

  it('judges a function inside another on its own', () => {
    const code = 'function outer(a) {\n  if (a) a();\n  const inner = (b) => (b ? 1 : 2);\n  return a.map((x) => x && a);\n}\n';
    assert.deepEqual(functionComplexities(code), [
      { name: 'outer', line: 1, complexity: 1 },
      { name: 'inner', line: 3, complexity: 1 },
      { name: '(anonymous)', line: 4, complexity: 1 },
    ]);
  });

  it('names methods, constructors, accessors, properties and wrapped functions', () => {
    const code = 'class A {\n  constructor() {}\n  @Get()\n  find() {}\n  get size() { return 1; }\n  run = () => 1;\n}\nconst total = computed(() => 1);\nconst table = { key: () => 1 };\n';
    assert.deepEqual(functionComplexities(code).map(({ name, line }) => [name, line]), [['constructor', 2], ['find', 4], ['size', 5], ['run', 6], ['total', 8], ['key', 9]]);
  });
});
