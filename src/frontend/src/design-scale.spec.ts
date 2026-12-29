// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const RULES = {
  radius: 'a border-radius outside the scale',
  fontSize: 'a font size outside the scale',
  fontWeight: 'a font weight outside the scale',
  motion: 'a duration or an easing outside the scale',
  transitionAll: 'transition: all',
  edgeBar: 'a coloured edge bar',
  nativeControl: 'a native control',
  buttonSize: 'a button height, padding or font size of its own',
  rawColour: 'a raw hex colour in a component',
} as const;
type Rule = keyof typeof RULES;

const STILL_TO_FIX: Readonly<Record<string, readonly Rule[]>> = {
  'advisor/AdvisorView.vue': ['buttonSize'],
  'advisor/ConsentCard.vue': ['buttonSize'],
};

const KEPT_COLOURS: Readonly<Record<string, readonly string[]>> = {
  'auth/EntryFrame.vue': ['#000'],
  'components/CourseTile.vue': ['#000', '#fff'],
  'dashboard/CreditRing.vue': ['#fff'],
  'guides/GuidesView.vue': ['#000'],
  'landing/AppWindow.vue': ['#000'],
  'shell/SkylineEnd.vue': ['#000'],
  'shell/TooltipHost.vue': ['#fff', '#14161c'],
};

const BUTTON_SYSTEM_FILE = 'styles.css';

const FILE_INPUT_HOME = 'components/FileDrop.vue';

const SQUARE_SWATCH_RADII = ['1px', '2px'];
const CIRCLE_RADIUS = '50%';
const KEPT_VALUES = ['0', 'inherit', 'initial', 'unset', 'none'];
const FONT_WEIGHTS = ['400', '500', '600', '700', 'inherit', 'normal'];
const RELATIVE_FONT_SIZE = /^\d*\.?\d+(?:em|%)$/;
const FONT_FACE_FILE = 'fonts.css';
const EDGE_BAR_MIN_PX = 2;
const EDGE_BAR_MAX_PX = 6;
const NEUTRAL_BORDER = /var\(--(?:edge|edge-strong|line|field-edge|surface[\w-]*)\)|transparent|Canvas/;

const COMMENT = /\/\*[\s\S]*?\*\//g;
const STYLE_BLOCK = /<style[^>]*>([\s\S]*?)<\/style>/g;
const DECLARATION = /(?<=^|[;{\s])([a-z\d-]+)\s*:\s*([^;{}]+?)\s*(?:!important\s*)?(?=[;}])/g;
const INNERMOST_RULE = /([^{};]+)\{([^{}]*)\}/g;
const RAW_TIME = /(?<![\w.-])\d*\.?\d+m?s\b/g;
const EASING_KEYWORD = /(?<![\w-])(?:ease|ease-in|ease-out|ease-in-out|linear)(?![\w-])|cubic-bezier\(|(?<![\w-])steps?\(/;
const ENDLESS = /(?<![\w-])infinite(?![\w-])/;
const HEX_COLOUR = /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])/gi;
const NATIVE_CONTROLS = [/<select[\s>]/, /type="date"/, /type="file"/, /(?:window|globalThis)\.confirm\b/];
const BUTTON_SELECTOR = /\.btn(?![\w-])[^\s>+~]*(?:\s*,|\s*$)/;
const BUTTON_SIZE = /^(?:(?:min-|max-)?(?:height|block-size)|padding(?:-[a-z]+)*|font-size|font)$/;
const EDGE_BORDER = /^border-(?:left|right|top|inline-start|inline-end|block-start)$/;

interface Source {
  file: string;
  text: string;
  css: string;
}

const here = new URL('./', import.meta.url);

function cssOf(file: string, text: string): string {
  const css = file.endsWith('.css') ? text : [...text.matchAll(STYLE_BLOCK)].map((block) => block[1]!).join('\n');
  return css.replace(COMMENT, '');
}

function sourcesNow(): Source[] {
  return readdirSync(here, { recursive: true, encoding: 'utf8' })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => /\.(?:css|vue)$/.test(file) && file !== FONT_FACE_FILE)
    .map((file) => {
      const text = readFileSync(new URL(file, here), 'utf8');
      return { file, text, css: cssOf(file, text) };
    });
}

const words = (value: string): string[] => value.split(/[\s/]+/).filter(Boolean);
const declarations = (css: string) => [...css.matchAll(DECLARATION)].map((match) => ({ property: match[1]!, value: match[2]! }));
const uses = (word: string, family: string) => new RegExp(`^var\\(--${family}[\\w-]*\\)$`).test(word);

const radiusOnScale = (value: string) => words(value).every((word) => uses(word, 'r') || word === CIRCLE_RADIUS || KEPT_VALUES.includes(word) || SQUARE_SWATCH_RADII.includes(word));

function sizeOnScale(size: string): boolean {
  const ends = /^clamp\(([^,]+),[^,]+,([^,]+)\)$/.exec(size);
  if (ends) return sizeOnScale(ends[1]!.trim()) && sizeOnScale(ends[2]!.trim());
  return uses(size, 'fs') || KEPT_VALUES.includes(size) || RELATIVE_FONT_SIZE.test(size);
}

function fontShorthandOnScale(value: string): Rule[] {
  if (KEPT_VALUES.includes(value)) return [];
  const [size] = value.match(/clamp\([^)]*(?:\)[^)]*)*?\)(?=[\s/])|var\(--fs-[\w-]+\)/) ?? [];
  const weight = /^\d{3}\b/.exec(value)?.[0];
  return [...(size && sizeOnScale(size) ? [] : ['fontSize' as const]), ...(weight && !FONT_WEIGHTS.includes(weight) ? ['fontWeight' as const] : [])];
}

const endless = (value: string) => ENDLESS.test(value);
const hasRawTime = (value: string) => (value.match(RAW_TIME) ?? []).some((time) => Number.parseFloat(time) !== 0);

function motionOnScale(property: string, value: string): boolean {
  if (/^(?:animation|transition)-delay$/.test(property)) return true;
  if (property.startsWith('animation') && endless(value)) return true;
  return !hasRawTime(value) && !EASING_KEYWORD.test(value);
}

function rulesBrokenBy(property: string, value: string): Rule[] {
  if (/^border(?:-[a-z]+)*-radius$/.test(property)) return radiusOnScale(value) ? [] : ['radius'];
  if (property === 'font-size') return sizeOnScale(value) ? [] : ['fontSize'];
  if (property === 'font-weight') return FONT_WEIGHTS.includes(value) ? [] : ['fontWeight'];
  if (property === 'font') return fontShorthandOnScale(value);
  if (/^transition(?:-property)?$/.test(property) && /(?:^|,)\s*all\b/.test(value)) return ['transitionAll'];
  if (/^(?:transition|animation)(?:-(?:duration|delay|timing-function))?$/.test(property)) return motionOnScale(property, value) ? [] : ['motion'];
  if (EDGE_BORDER.test(property) && isColouredBorder(value)) return ['edgeBar'];
  return [];
}

const inBarRange = (px: string | undefined) => px !== undefined && Number(px) >= EDGE_BAR_MIN_PX && Number(px) <= EDGE_BAR_MAX_PX;

function isColouredBorder(value: string): boolean {
  return inBarRange(/(?<![\w.])(\d*\.?\d+)px/.exec(value)?.[1]) && !NEUTRAL_BORDER.test(value) && !KEPT_VALUES.includes(value);
}

const pixels = (body: string, property: string) => new RegExp(`(?<![\\w-])${property}:\\s*(\\d*\\.?\\d+)px\\s*(?:;|$)`).exec(body.trim())?.[1];

function isEdgeStrip(selector: string, body: string): boolean {
  if (!/::(?:before|after)\s*$/.test(selector.trim()) || !/position:\s*absolute/.test(body) || !/background(?:-color)?:/.test(body)) return false;
  const stretchedDown = /(?<![\w-])top:/.test(body) && /(?<![\w-])bottom:/.test(body);
  const stretchedAcross = /(?<![\w-])left:/.test(body) && /(?<![\w-])right:/.test(body);
  const inset = /(?<![\w-])inset(?:-block|-inline)?:/.test(body);
  return (inBarRange(pixels(body, 'width')) && (stretchedDown || inset)) || (inBarRange(pixels(body, 'height')) && (stretchedAcross || inset));
}

const setsButtonSize = (selector: string, body: string) => BUTTON_SELECTOR.test(selector.trim()) && declarations(`{${body}}`).some(({ property }) => BUTTON_SIZE.test(property));

interface Finding {
  rule: Rule;
  value: string;
}

function findingsIn({ file, text, css }: Source): Finding[] {
  return [
    ...declarations(css).flatMap(({ property, value }) => rulesBrokenBy(property, value).map((rule) => ({ rule, value: `${property}: ${value}` }))),
    ...[...css.matchAll(INNERMOST_RULE)].filter(([, selector, body]) => isEdgeStrip(selector!, body!)).map(([, selector]) => ({ rule: 'edgeBar' as const, value: selector!.trim() })),
    ...(file === BUTTON_SYSTEM_FILE ? [] : [...css.matchAll(INNERMOST_RULE)]).filter(([, selector, body]) => setsButtonSize(selector!, body!)).map(([, selector]) => ({ rule: 'buttonSize' as const, value: selector!.trim() })),
    ...(file.endsWith('.vue') ? declarations(css).flatMap(({ value }) => value.match(HEX_COLOUR) ?? []) : []).map((value) => ({ rule: 'rawColour' as const, value })),
    ...(file === FILE_INPUT_HOME ? [] : NATIVE_CONTROLS).flatMap((pattern) => pattern.exec(text)?.[0] ?? []).map((value) => ({ rule: 'nativeControl' as const, value })),
  ];
}

const sfc = (css: string, template = '') => ({ file: 'Probe.vue', text: `<template>${template}</template><style>${css}</style>`, css });
const brokenIn = (css: string, template?: string) => [...new Set(findingsIn(sfc(css, template)).map(({ rule }) => rule))];

describe('the design scale', () => {
  const sources = sourcesNow();

  it('is the only source of radii, type and motion, with no edge bars and no native controls', () => {
    const outside = sources.flatMap((source) =>
      findingsIn(source)
        .filter(({ rule, value }) => !STILL_TO_FIX[source.file]?.includes(rule) && !(rule === 'rawColour' && KEPT_COLOURS[source.file]?.includes(value)))
        .map(({ rule, value }) => `${source.file}: ${RULES[rule]}: ${value}`),
    );
    expect(outside).toEqual([]);
  });

  it('lists as still to fix only what still breaks its rule', () => {
    const fixed = Object.entries(STILL_TO_FIX).flatMap(([file, rules]) => {
      const source = sources.find((candidate) => candidate.file === file);
      const broken = source ? findingsIn(source).map(({ rule }) => rule) : [];
      return rules.filter((rule) => !broken.includes(rule)).map((rule) => `${file}: ${RULES[rule]}`);
    });
    expect(fixed).toEqual([]);
  });

  it('keeps only the raw colours that are still written', () => {
    const gone = Object.entries(KEPT_COLOURS).flatMap(([file, colours]) => {
      const source = sources.find((candidate) => candidate.file === file);
      const written = source ? findingsIn(source).map(({ value }) => value) : [];
      return colours.filter((colour) => !written.includes(colour)).map((colour) => `${file}: ${colour}`);
    });
    expect(gone).toEqual([]);
  });
});

describe('what the scale refuses', () => {
  it.each<[Rule, string, string?]>([
    ['radius', '.a { border-radius: 12px }'],
    ['radius', '.a { border-top-left-radius: 8px }'],
    ['fontSize', '.a { font-size: 13.5px; }'],
    ['fontSize', '.a { font: 600 13px/1.4 var(--font); }'],
    ['fontSize', '.a { font-size: clamp(26px, 3vw, var(--fs-3xl)); }'],
    ['fontWeight', '.a { font-weight: 650; }'],
    ['fontWeight', '.a { font: 650 var(--fs-sm) var(--font); }'],
    ['motion', '.a { transition: opacity 0.2s var(--ease-out); }'],
    ['motion', '.a { transition: opacity var(--dur-small) ease; }'],
    ['motion', '.a { animation: rise var(--dur-small) cubic-bezier(0.2, 0.8, 0.2, 1); }'],
    ['transitionAll', '.a { transition: all var(--dur-small) var(--ease-out); }'],
    ['edgeBar', '.a { border-left: 3px solid var(--info); }'],
    ['edgeBar', '.a { border-inline-start: 4px solid var(--c); }'],
    ['edgeBar', ".a::before { content: ''; position: absolute; left: 4px; top: 8px; bottom: 8px; width: 3px; background: var(--c); }"],
    ['buttonSize', '.row .btn { min-height: 44px }'],
    ['buttonSize', '.btn.next { padding: 0 8px; }'],
    ['buttonSize', '.row > .btn:hover, .a { padding-inline: 8px; }'],
    ['rawColour', '.a { color: #fff }'],
    ['rawColour', '.a { --ink-2: #123456 }'],
    ['rawColour', '.a { background: color-mix(in oklab, var(--bad) 60%, #000000); }'],
    ['nativeControl', '', '<select class="select"></select>'],
    ['nativeControl', '', '<input type="date" />'],
  ])('%s: %s%s', (rule, css, template) => {
    expect(brokenIn(css, template)).toEqual([rule]);
  });

  it.each([
    '.a { border-radius: var(--r) var(--r) 0 0; font-size: 1.3em; font-weight: inherit; }',
    '.a { font: 700 clamp(var(--fs-3xl), 3vw, var(--fs-hero))/1.08 var(--display); }',
    '.a { transition: opacity var(--dur-small) var(--ease-out), visibility 0s var(--dur-medium); }',
    '.a { animation: spin 0.9s linear infinite; }',
    '.a { border-top: 2px solid var(--edge); }',
    '.row .btn { flex: 1; width: 100%; margin-left: auto; }',
    '.btn .icon { height: 1em; }',
    ".a::before { content: ''; width: 8px; height: 8px; background: var(--bad); }",
  ])('allows %s', (css) => {
    expect(brokenIn(css)).toEqual([]);
  });
});
