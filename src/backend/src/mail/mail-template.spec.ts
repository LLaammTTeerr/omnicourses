import { describe, expect, it } from 'vitest';
import { fillTemplate } from './mail-template.js';
import { MAIL_TEMPLATES } from './mail-templates.generated.js';

const LINK = 'https://omnicourse.example/verify-email#token';

describe('fillTemplate', () => {
  it('writes the values in both versions, escaped in the HTML only', () => {
    const mail = fillTemplate({ subject: 'S', text: '{{a}}', html: '<a href="{{a}}">{{a}}</a>' }, { a: 'x"&<$&' });
    expect(mail).toEqual({ subject: 'S', text: 'x"&<$&', html: '<a href="x&quot;&amp;&lt;$&amp;">x&quot;&amp;&lt;$&amp;</a>' });
  });

  it('lets a long value break into lines without changing its characters', () => {
    const { html } = fillTemplate({ subject: 'S', text: '', html: '{{a:breakable}}' }, { a: '0123456789&123456789z' });
    expect(html).toBe('0123456789<wbr>&amp;123456789<wbr>z');
  });

  it('refuses a template with a value missing', () => {
    expect(() => fillTemplate({ subject: 'S', text: '{{link}}', html: '' }, {})).toThrow(/link/);
  });
});

describe.each(Object.entries(MAIL_TEMPLATES))('the %s mail', (_, template) => {
  const { subject, text, html } = fillTemplate(template, { link: LINK, hours: '24' });

  it('has a one-line subject and the link in both versions', () => {
    expect(subject).toMatch(/^[^\r\n]+$/);
    expect(text).toContain(LINK);
    expect(html).toContain(`href="${LINK}"`);
    expect(`${text}${html}`).not.toMatch(/\{\{/);
  });

  it('prints the link only where it can break into lines, so a phone never scrolls sideways', () => {
    expect(html.replaceAll(`href="${LINK}"`, '')).not.toContain(LINK);
  });

  it('carries its styles on the elements and loads nothing from the network', () => {
    expect(html).not.toMatch(/var\(|<link|<script|url\(/);
    const pictures = html.match(/<img[^>]*>/g);
    expect(pictures).toHaveLength(1);
    expect(pictures![0]).toMatch(/ src="cid:skyline" alt(="")? width="400" height="189" /);
    expect(html).toMatch(/<h1[^>]* style="/);
    expect([...html.replaceAll('<wbr>', '').matchAll(/https?:\/\/[^"<\s]+/g)].every(([address]) => address === LINK)).toBe(true);
  });

  it('keeps its buttons readable where only the bgcolor attribute works (GMX, WEB.DE)', () => {
    const buttons = html.match(/<td class="button"[^>]*>/g)!;
    expect(buttons).toHaveLength(2);
    for (const button of buttons) expect(button).toMatch(/ bgcolor="#[0-9a-f]{6}"/);
  });

  it('gives Outlook on Windows the button padding and the column width it cannot read from the CSS', () => {
    expect(html.match(/<td class="button"[^>]*mso-padding-alt: 12px 16px;/g)).toHaveLength(2);
    expect(html).toMatch(/<!--\[if mso\]><table[^>]* width="400"[^>]*><tr><td width="400"><!\[endif\]-->\s*<table class="column"/);
    expect(html).toMatch(/<\/table>\s*<!--\[if mso\]><\/td><\/tr><\/table><!\[endif\]-->/);
  });

  it('marks each language and hides the layout tables from a screen reader', () => {
    expect(html).toMatch(/<html lang="vi"/);
    expect(html).toMatch(/<td[^>]* lang="en"/);
    expect([...html.matchAll(/<table[^>]*>/g)].every(([table]) => table.includes('role="presentation"'))).toBe(true);
  });
});
