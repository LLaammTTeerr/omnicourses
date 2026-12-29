import type { Mail } from './mail.service.js';

type MailContent = Omit<Mail, 'to'>;

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeHtml = (text: string): string => text.replace(/[&<>"]/g, (character) => HTML_ESCAPES[character]!);

export function fillTemplate({ subject, text, html }: MailContent, values: Record<string, string>): MailContent {
  const fill = (template: string, write: (value: string) => string) =>
    template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
      const value = values[name];
      if (value === undefined) throw new Error(`The mail template needs a value for ${name}`);
      return write(value);
    });
  return { subject, text: fill(text, (value) => value), html: fill(html, escapeHtml) };
}
