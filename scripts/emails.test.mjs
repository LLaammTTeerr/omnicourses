import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { generatedTemplates, inPixels, TEMPLATES_FILE, withTokens } from './emails.mjs';

describe('the generated mail templates', () => {
  it('match the templates and the colours of the app (run `npm run emails` after a change)', async () => {
    assert.equal(readFileSync(TEMPLATES_FILE, 'utf8'), await generatedTemplates());
  });

  it('take every value from the app, through other tokens too, and refuse an unknown one', () => {
    const tokens = new Map([['--acc', '#2442e0'], ['--info', 'var(--acc)']]);
    assert.equal(withTokens('color: var(--info);', tokens), 'color: #2442e0;');
    assert.throws(() => withTokens('color: var(--gone);', tokens), /--gone/);
  });

  it('write a size in rem as pixels, because not every mail app reads rem', () => {
    assert.equal(inPixels('font-size: 0.9375rem; padding: 1.5rem 16px;'), 'font-size: 15px; padding: 24px 16px;');
  });
});
