// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const STYLED_SOURCE = /(?<!\.spec)\.(?:css|vue|ts)$/;
const DEFINITION = /(--[a-z][\w-]*)['"]?\s*:/g;
const USE_WITHOUT_FALLBACK = /var\(\s*(--[a-z][\w-]*)\s*\)/g;

const here = new URL('./', import.meta.url);
const sources = readdirSync(here, { recursive: true, encoding: 'utf8' })
  .filter((file) => STYLED_SOURCE.test(file))
  .map((file) => ({ file, text: readFileSync(new URL(file, here), 'utf8') }));
const namesIn = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((match) => match[1]!);

it('defines every style variable that is used without a fallback', () => {
  const defined = new Set(sources.flatMap(({ text }) => namesIn(text, DEFINITION)));

  expect(sources.flatMap(({ file, text }) => namesIn(text, USE_WITHOUT_FALLBACK).filter((name) => !defined.has(name)).map((name) => `${file}: ${name}`))).toEqual([]);
});
