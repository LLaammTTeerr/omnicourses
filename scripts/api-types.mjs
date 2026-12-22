#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CONTRACT_FILE = path.join(ROOT, 'src/backend/openapi.json');
export const TYPES_FILE = path.join(ROOT, 'src/frontend/src/api-contract.generated.ts');

const PRIMITIVES = { string: 'string', number: 'number', integer: 'number', boolean: 'boolean', null: 'null' };

const union = (types) => [...new Set(types)].join(' | ');
const grouped = (type) => (/ [|&] /.test(type) ? `(${type})` : type);
const literal = (value) => (typeof value === 'string' ? `'${value.replace(/['\\]/g, '\\$&')}'` : String(value));

function recordType({ additionalProperties = true }) {
  return `Record<string, ${typeof additionalProperties === 'object' ? typeOf(additionalProperties) : 'unknown'}>`;
}

function plainType(schema, type) {
  if (type === 'array') return `${grouped(typeOf(schema.items))}[]`;
  if (type === 'object' && !schema.properties) return recordType(schema);
  if (Object.hasOwn(PRIMITIVES, type)) return PRIMITIVES[type];
  throw new Error(`api-types.mjs cannot write this schema: ${JSON.stringify(schema)}`);
}

function typeOf(schema) {
  if (schema.$ref) return schema.$ref.split('/').at(-1);
  if (schema.allOf) return schema.allOf.map((part) => grouped(typeOf(part))).join(' & ');
  const options = schema.oneOf ?? schema.anyOf;
  if (options) return union(options.map(typeOf));
  if (schema.enum) return union(schema.enum.map(literal));
  return union([schema.type].flat().map((type) => plainType(schema, type)));
}

function interfaceOf([name, { properties = {}, required = [] }]) {
  const fields = Object.entries(properties).map(([field, schema]) => `  ${field}${required.includes(field) ? '' : '?'}: ${typeOf(schema)};\n`);
  return `export interface ${name} {\n${fields.join('')}}\n`;
}

export const apiTypes = (contract) => Object.entries(contract.components.schemas).map(interfaceOf).join('\n');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(TYPES_FILE, apiTypes(JSON.parse(fs.readFileSync(CONTRACT_FILE, 'utf8'))));
}
