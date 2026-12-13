import { afterEach, describe, expect, it } from 'vitest';
import './styles.css';
import { browserForcesColours, drawsRing, forceColours, outlineOf } from './testing/forced-colours.js';

const FIELDS = ['<input class="input">', '<textarea class="input"></textarea>', '<select class="select"><option>Một</option></select>'];

let host: HTMLDivElement | undefined;

function draw(html: string): HTMLElement {
  host = document.createElement('div');
  host.innerHTML = html;
  document.body.append(host);
  return host.firstElementChild as HTMLElement;
}

afterEach(() => {
  host?.remove();
  host = undefined;
});

describe('the focus ring of a text field or a select', () => {
  it.each(FIELDS)('adds no visible outline in normal colours: %s', (html) => {
    const field = draw(html);

    field.focus();

    expect(outlineOf(field)).not.toSatisfy(drawsRing);
  });

  describe.runIf(browserForcesColours)('under forced colours, which drop the glow', () => {
    afterEach(() => forceColours(false));

    it.each(FIELDS)('draws a ring only while the field has the focus: %s', async (html) => {
      await forceColours(true);
      const field = draw(html);
      expect(outlineOf(field)).not.toSatisfy(drawsRing);

      field.focus();

      expect(outlineOf(field)).toSatisfy(drawsRing);
    });
  });
});
