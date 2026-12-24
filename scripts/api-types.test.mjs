import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { apiTypes, CONTRACT_FILE, TYPES_FILE } from './api-types.mjs';

const typesOf = (schemas) => apiTypes({ components: { schemas } });
const fieldType = (schema) => typesOf({ ZzDto: { type: 'object', properties: { field: schema }, required: ['field'] } }).match(/field: (.*);/)[1];

describe('the generated API types', () => {
  it('match the committed contract (run `npm run openapi -w src/backend` after an API change)', () => {
    assert.equal(readFileSync(TYPES_FILE, 'utf8'), apiTypes(JSON.parse(readFileSync(CONTRACT_FILE, 'utf8'))));
  });

  it('writes one interface per schema and marks the fields an answer may leave out', () => {
    const schemas = {
      OneDto: { type: 'object', properties: { always: { type: 'string' }, sometimes: { type: 'boolean' } }, required: ['always'] },
      TwoDto: { type: 'object', properties: { none: { type: 'integer' } } },
    };
    assert.equal(typesOf(schemas), 'export interface OneDto {\n  always: string;\n  sometimes?: boolean;\n}\n\nexport interface TwoDto {\n  none?: number;\n}\n');
  });

  const ref = { $ref: '#/components/schemas/TermDto' };
  for (const [name, schema, expected] of [
    ['a number that may be null', { type: ['number', 'null'] }, 'number | null'],
    ['the values of an enum', { type: 'string', enum: ['a', "it's"] }, "'a' | 'it\\'s'"],
    ['an enum that may be null', { type: ['number', 'null'], enum: [1, 2, null] }, '1 | 2 | null'],
    ['another schema', ref, 'TermDto'],
    ['another schema with its own description', { description: 'when', allOf: [ref] }, 'TermDto'],
    ['another schema that may be null', { anyOf: [ref, { type: 'null' }] }, 'TermDto | null'],
    ['one of several kinds of value', { oneOf: [ref, { type: 'string', enum: ['none'] }] }, "TermDto | 'none'"],
    ['a list', { type: 'array', items: ref }, 'TermDto[]'],
    ['a list that may be null', { type: ['array', 'null'], items: { type: 'number' } }, 'number[] | null'],
    ['a list of an enum', { type: 'array', items: { type: 'string', enum: ['a', 'b'] } }, "('a' | 'b')[]"],
    ['a list of lists', { type: 'array', items: { type: 'array', items: { type: 'string' } } }, 'string[][]'],
    ['an object with any fields', { type: 'object', additionalProperties: true }, 'Record<string, unknown>'],
    ['an object whose values share a type', { type: 'object', additionalProperties: { type: 'array', items: ref } }, 'Record<string, TermDto[]>'],
  ]) {
    it(`writes ${name}`, () => assert.equal(fieldType(schema), expected));
  }

  it('refuses a schema it does not know instead of typing it loosely', () => {
    assert.throws(() => fieldType({ type: 'file' }), /cannot write this schema: \{"type":"file"\}/);
    assert.throws(() => fieldType({}), /cannot write this schema: \{\}/);
  });
});
