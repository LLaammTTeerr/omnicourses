import { describe, expect, it } from 'vitest';
import { fillTemplate } from './mail-template.js';
import { MAIL_TEMPLATES } from './mail-templates.generated.js';

const LINK = 'https://omnicourse.example/verify-email#token';

describe('fillTemplate', () => {
  it('writes the values in both versions, escaped in the HTML only', () => {
    const mail = fillTemplate({ subject: 'S', text: '{{a}}', html: '<a href="{{a}}">{{a}}</a>' }, { a: 'x"&<$&' });
    expect(mail).toEqual({ subject: 'S', text: 'x"&<$&', html: '<a href="x&quot;&amp;&lt;$&amp;">x&quot;&amp;&lt;$&amp;</a>' });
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

  it('carries its styles on the elements and loads nothing from the network', () => {
    expect(html).not.toMatch(/var\(|<link|<script|url\(/);
    const pictures = html.match(/<img[^>]*>/g);
    expect(pictures).toHaveLength(1);
    expect(pictures![0]).toMatch(/ src="cid:skyline" alt(="")? width="400" height="189" /);
    expect(html).toMatch(/<h1[^>]* style="/);
    expect([...html.matchAll(/https?:\/\/[^"<\s]+/g)].every(([address]) => address === LINK)).toBe(true);
  });

  it('marks each language and hides the layout tables from a screen reader', () => {
    expect(html).toMatch(/<html lang="vi"/);
    expect(html).toMatch(/<td[^>]* lang="en"/);
    expect([...html.matchAll(/<table[^>]*>/g)].every(([table]) => table.includes('role="presentation"'))).toBe(true);
  });
});
