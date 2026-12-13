import { commands, server } from 'vitest/browser';
import { colourAlpha } from './contrast.js';

declare module 'vitest/browser' {
  interface BrowserCommands {
    emulateForcedColours: (forced: boolean) => Promise<void>;
  }
}

interface Outline {
  style: string;
  width: number;
  colour: string;
  offset: number;
}

const RING_MIN_PX = 2;
const BROWSERS_THAT_NEVER_FORCE_COLOURS: readonly string[] = ['webkit'];

export const browserForcesColours = !BROWSERS_THAT_NEVER_FORCE_COLOURS.includes(server.browser);

export const forceColours = (forced: boolean): Promise<void> => commands.emulateForcedColours(forced);

export function outlineOf(el: Element): Outline {
  const { outlineStyle, outlineWidth, outlineColor, outlineOffset } = getComputedStyle(el);
  return { style: outlineStyle, width: Number.parseFloat(outlineWidth), colour: outlineColor, offset: Number.parseFloat(outlineOffset) };
}

export const drawsRing = ({ style, width, colour }: Outline): boolean => style !== 'none' && width >= RING_MIN_PX && colourAlpha(colour) > 0;
