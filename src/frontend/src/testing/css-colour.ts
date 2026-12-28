import type { Rgb } from './wcag.js';

export type Declarations = Readonly<Record<string, string>>;

type Oklab = readonly [number, number, number];
type Matrix = readonly [Oklab, Oklab, Oklab];

const CHANNEL_MAX = 255;
const HUNDRED_PERCENT = 100;
const EVEN_SHARE = 50;
const SRGB_DECODE_KNEE = 0.04045;
const SRGB_ENCODE_KNEE = 0.0031308;
const SRGB_SLOPE = 12.92;
const SRGB_OFFSET = 0.055;
const SRGB_SCALE = 1.055;
const SRGB_GAMMA = 2.4;

const LINEAR_SRGB_TO_LMS: Matrix = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005],
];
const LMS_TO_OKLAB: Matrix = [
  [0.2104542553, 0.793617785, -0.0040720468],
  [1.9779984951, -2.428592205, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.808675766],
];
const OKLAB_TO_LMS: Matrix = [
  [1, 0.3963377774, 0.2158037573],
  [1, -0.1055613458, -0.0638541728],
  [1, -0.0894841775, -1.291485548],
];
const LMS_TO_LINEAR_SRGB: Matrix = [
  [4.0767416621, -3.3077115913, 0.2309699292],
  [-1.2684380046, 2.6097574011, -0.3413193965],
  [-0.0041960863, -0.7034186147, 1.707614701],
];

const RULE = /([^{}]+)\{([^{}]*)\}/g;
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const VAR = /^var\(\s*(--[\w-]+)\s*(?:,(.*))?\)$/s;
const COLOR_MIX = /^color-mix\(\s*in oklab\s*,(.*)\)$/s;
const COLOR_MIX_SRGB = /^color-mix\(\s*in srgb\s*,(.*)\)$/s;
const MIX_STOP = /^(.*?)(?:\s+(\d+(?:\.\d+)?)%)?$/s;

const multiply = (m: Matrix, v: Oklab): Oklab => [0, 1, 2].map((row) => m[row]!.reduce((sum, k, i) => sum + k * v[i]!, 0)) as unknown as Oklab;

const decode = (c: number): number => (c <= SRGB_DECODE_KNEE ? c / SRGB_SLOPE : ((c + SRGB_OFFSET) / SRGB_SCALE) ** SRGB_GAMMA);

const encode = (c: number): number => (c <= SRGB_ENCODE_KNEE ? c * SRGB_SLOPE : SRGB_SCALE * c ** (1 / SRGB_GAMMA) - SRGB_OFFSET);

const clamp = (c: number): number => Math.min(1, Math.max(0, c));

function toOklab(rgb: Rgb): Oklab {
  const lms = multiply(LINEAR_SRGB_TO_LMS, rgb.map((c) => decode(c / CHANNEL_MAX)) as unknown as Oklab);
  return multiply(LMS_TO_OKLAB, lms.map(Math.cbrt) as unknown as Oklab);
}

function fromOklab(lab: Oklab): Rgb {
  const lms = multiply(OKLAB_TO_LMS, lab).map((c) => c ** 3) as unknown as Oklab;
  return multiply(LMS_TO_LINEAR_SRGB, lms).map((c) => clamp(encode(c)) * CHANNEL_MAX) as unknown as Rgb;
}

function hex(digits: string): Rgb {
  const full = digits.length === 3 ? [...digits].map((d) => d + d).join('') : digits;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as unknown as Rgb;
}

function splitTopLevel(list: string): string[] {
  const parts = [''];
  let depth = 0;
  for (const ch of list) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) parts.push('');
    else parts[parts.length - 1] += ch;
  }
  return parts.map((p) => p.trim());
}

function shares(first: number | undefined, second: number | undefined): [number, number] {
  const a = first ?? (second === undefined ? EVEN_SHARE : HUNDRED_PERCENT - second);
  const b = second ?? HUNDRED_PERCENT - a;
  return [a / (a + b), b / (a + b)];
}

function mixStops(args: string, vars: Declarations): [Rgb, number, Rgb, number] {
  const [stopA, stopB] = splitTopLevel(args).map((stop) => MIX_STOP.exec(stop)!);
  const [[, colourA, shareA], [, colourB, shareB]] = [stopA!, stopB!];
  const [wa, wb] = shares(shareA === undefined ? undefined : Number(shareA), shareB === undefined ? undefined : Number(shareB));
  return [resolveColour(colourA!, vars), wa, resolveColour(colourB!, vars), wb];
}

function mixOklab(args: string, vars: Declarations): Rgb {
  const [colourA, wa, colourB, wb] = mixStops(args, vars);
  const [a, b] = [toOklab(colourA), toOklab(colourB)];
  return fromOklab([0, 1, 2].map((i) => a[i]! * wa + b[i]! * wb) as unknown as Oklab);
}

function mixSrgb(args: string, vars: Declarations): Rgb {
  const [a, wa, b, wb] = mixStops(args, vars);
  return [0, 1, 2].map((i) => a[i]! * wa + b[i]! * wb) as unknown as Rgb;
}

export function resolveColour(value: string, vars: Declarations = {}): Rgb {
  const css = value.trim();
  const digits = HEX.exec(css)?.[1];
  if (digits) return hex(digits);
  const reference = VAR.exec(css);
  if (reference) return resolveColour(vars[reference[1]!] ?? reference[2] ?? '', vars);
  const mix = COLOR_MIX.exec(css);
  if (mix) return mixOklab(mix[1]!, vars);
  const srgbMix = COLOR_MIX_SRGB.exec(css);
  if (srgbMix) return mixSrgb(srgbMix[1]!, vars);
  throw new Error(`Cannot resolve the colour "${css}"`);
}

function declarationsOf(body: string): Record<string, string> {
  const entries = body.split(';').map((d) => d.split(/:(.*)/s)).filter(([, v]) => v !== undefined);
  return Object.fromEntries(entries.map(([k, v]) => [k!.trim(), v!.trim()]));
}

export function cascade(css: string, selectors: readonly string[]): Declarations {
  const rules = [...css.matchAll(RULE)].map(([, selector, body]) => ({ selector: selector!.trim(), body: body! }));
  return Object.assign({}, ...selectors.flatMap((s) => rules.filter((r) => r.selector === s).map((r) => declarationsOf(r.body))));
}

export const sfcStyle = (sfc: string): string => sfc.slice(sfc.indexOf('>', sfc.indexOf('<style')) + 1);
