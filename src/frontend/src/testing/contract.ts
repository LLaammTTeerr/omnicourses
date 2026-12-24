import contract from '../../../backend/openapi.json';
import { API_URL } from '../api.js';

interface Property {
  type?: string | string[];
  enum?: (string | number | null)[];
  anyOf?: Property[];
  allOf?: Property[];
  oneOf?: Property[];
  items?: { enum?: (string | number | null)[] };
  maxItems?: number;
  maxLength?: number;
  maximum?: number;
  minimum?: number;
}
interface Schema {
  properties: Record<string, Property>;
  required?: string[];
}
const schemas = contract.components.schemas as Record<string, Schema>;

function schemaOf(name: string): Schema {
  const schema = schemas[name];
  if (!schema) throw new Error(`Schema is not in openapi.json: ${name}`);
  return schema;
}

function propertyOf(schema: string, name: string): Property {
  const property = schemaOf(schema).properties[name];
  if (!property) throw new Error(`Property is not in openapi.json: ${schema}.${name}`);
  return property;
}

type Presence = 'required' | 'optional';

export type Shape<T> = { [K in keyof T]-?: {} extends Pick<T, K> ? 'optional' : 'required' };

export function contractShape(schema: string): Record<string, Presence> {
  const { properties, required = [] } = schemaOf(schema);
  return Object.fromEntries(Object.keys(properties).map((name) => [name, required.includes(name) ? 'required' : 'optional']));
}

export type NullableKeys<T> = { [K in keyof T]-?: null extends T[K] ? K : never }[keyof T];

const NULL_TYPE = 'null';

function mayBeNull(property: Property): boolean {
  const { type, enum: values, anyOf = [], oneOf = [], allOf = [] } = property;
  return [type].flat().includes(NULL_TYPE) || (values ?? []).includes(null) || [...anyOf, ...oneOf, ...allOf].some(mayBeNull);
}

export function contractNullable(schema: string): string[] {
  return Object.entries(schemaOf(schema).properties)
    .filter(([, property]) => mayBeNull(property))
    .map(([name]) => name)
    .sort();
}

export function nullableKeys<T>(keys: Record<NullableKeys<T>, true>): string[] {
  return Object.keys(keys).sort();
}

export function contractEnum(schema: string, property: string): (string | number | null)[] {
  const { enum: values, items } = propertyOf(schema, property);
  return [...(values ?? items?.enum ?? [])].sort();
}

export function contractMaxItems(schema: string, property: string): number | undefined {
  return propertyOf(schema, property).maxItems;
}

export function contractMaxLength(schema: string, property: string): number | undefined {
  return propertyOf(schema, property).maxLength;
}

export function contractMaximum(schema: string, property: string): number | undefined {
  return propertyOf(schema, property).maximum;
}

export function contractMinimum(schema: string, property: string): number | undefined {
  return propertyOf(schema, property).minimum;
}

export const contractSchemaNames = (): string[] => Object.keys(schemas);

const SCHEMA_REFERENCE = /#\/components\/schemas\/(\w+)/g;

export function withNestedSchemas(names: Iterable<string>): Set<string> {
  const found = new Set(names);
  for (const name of found) for (const [, nested] of JSON.stringify(schemaOf(name)).matchAll(SCHEMA_REFERENCE)) found.add(nested!);
  return found;
}

const ORIGIN_WHEN_API_URL_IS_A_PATH = 'http://localhost';
const API_PREFIX = new URL(API_URL, ORIGIN_WHEN_API_URL_IS_A_PATH).pathname;
const PARAMETER_SEGMENT = /^\{[^}]+\}$/;

const routeTemplates = Object.entries(contract.paths).flatMap(([path, operations]) =>
  Object.keys(operations).map((method) => ({ method: method.toUpperCase(), segments: path.split('/') })),
);

export function contractHasRoute(method: string, path: string): boolean {
  const segments = `${API_PREFIX}${path.split('?')[0]}`.split('/');
  return routeTemplates.some(
    (route) =>
      route.method === method &&
      route.segments.length === segments.length &&
      route.segments.every((segment, index) => (PARAMETER_SEGMENT.test(segment) ? segments[index] !== '' : segment === segments[index])),
  );
}
