import type { Mail } from './mail.service.js';

type MailContent = Omit<Mail, 'to'>;

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeHtml = (text: string): string => text.replace(/[&<>"]/g, (character) => HTML_ESCAPES[character]!);

const UNBROKEN_CHARACTERS = 10;
const PIECES = new RegExp(`.{1,${UNBROKEN_CHARACTERS}}`, 'gsu');
const breakable = (text: string): string => (text.match(PIECES) ?? []).map(escapeHtml).join('<wbr>');

export function fillTemplate({ subject, text, html }: MailContent, values: Record<string, string>): MailContent {
  const valueOf = (name: string): string => {
    const value = values[name];
    if (value === undefined) throw new Error(`The mail template needs a value for ${name}`);
    return value;
  };
  return {
    subject,
    text: text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => valueOf(name)),
    html: html.replace(/\{\{(\w+)(:breakable)?\}\}/g, (_, name: string, mayBreak?: string) => (mayBreak ? breakable : escapeHtml)(valueOf(name))),
  };
}
