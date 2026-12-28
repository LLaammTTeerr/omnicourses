// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');
const inPublic = (href: string): URL => new URL(`../public${href}`, import.meta.url);

const page = read('../index.html');
const styles = read('./styles.css');
const manifest = JSON.parse(read('../public/manifest.webmanifest')) as { icons: { src: string; sizes: string; purpose?: string }[]; start_url: string; display: string };
const IOS_ZOOMS_BELOW_PX = 16;

describe('on a phone', () => {
  it('draws under a notch and keeps the controls out of it', () => {
    expect(page).toContain('viewport-fit=cover');
    for (const side of ['top', 'right', 'bottom', 'left']) expect(styles).toContain(`env(safe-area-inset-${side}`);
  });

  it('types in fields large enough that iOS does not zoom the page', () => {
    const size = Number(/--fs-field:\s*(\d+)px/.exec(styles)?.[1]);
    expect(size).toBeGreaterThanOrEqual(IOS_ZOOMS_BELOW_PX);
  });
});

describe('the installed app', () => {
  it('has every icon that the page and the manifest name', () => {
    const linked = [...page.matchAll(/<link rel="(?:icon|apple-touch-icon|manifest)"[^>]*href="([^"]+)"/g)].map(([, href]) => href!);
    expect(linked.length).toBeGreaterThan(0);
    for (const href of [...linked, ...manifest.icons.map((icon) => icon.src)]) expect(existsSync(inPublic(href)), href).toBe(true);
  });

  it('gives Android a maskable icon and opens as an app', () => {
    expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true);
    expect(manifest.display).toBe('standalone');
  });
});
