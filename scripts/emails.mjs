#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Email from 'email-templates';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EMAILS_DIR = path.join(ROOT, 'src/backend/emails');
const APP_STYLES_FILE = path.join(ROOT, 'src/frontend/src/styles.css');
export const TEMPLATES_FILE = path.join(ROOT, 'src/backend/src/mail/mail-templates.generated.ts');

const TEMPLATES = { verifyEmail: 'verify-email' };
const PLACEHOLDERS = { link: '{{link}}', hours: '{{hours}}' };
const EXAMPLE = { link: `https://omnicourses.example/verify-email#${'example-'.repeat(5)}abc`, hours: 24 };

function lightTokens(styles) {
  const root = /^:root \{\n([\s\S]*?)^\}/m.exec(styles)[1];
  return new Map([...root.matchAll(/^ *(--[\w-]+): (.*);$/gm)].map(([, name, value]) => [name, value]));
}

export function withTokens(css, tokens) {
  return css.replace(/var\((--[\w-]+)\)/g, (_, name) => {
    if (!tokens.has(name)) throw new Error(`${name} is not in the light :root of the app's styles.css`);
    return withTokens(tokens.get(name), tokens);
  });
}

const emailCss = () => withTokens(fs.readFileSync(path.join(EMAILS_DIR, 'email.css'), 'utf8'), lightTokens(fs.readFileSync(APP_STYLES_FILE, 'utf8')));

const renderer = (options) =>
  new Email({ views: { root: EMAILS_DIR }, juiceResources: { applyStyleTags: true, removeStyleTags: true }, send: false, preview: false, ...options });

export async function generatedTemplates() {
  const email = renderer();
  const css = emailCss();
  const entries = Object.entries(TEMPLATES).map(async ([name, folder]) => {
    const { subject, text, html } = await email.renderAll(folder, { ...PLACEHOLDERS, css });
    return `  ${name}: {\n    subject: ${JSON.stringify(subject)},\n    text: ${JSON.stringify(text)},\n    html: ${JSON.stringify(html)},\n  },\n`;
  });
  return `export const MAIL_TEMPLATES = {\n${(await Promise.all(entries)).join('')}};\n`;
}

async function preview() {
  const email = renderer({ preview: true, message: { from: 'OmniCourse <no-reply@example.com>', to: 'student@example.com' } });
  for (const template of Object.values(TEMPLATES)) await email.send({ template, locals: { ...EXAMPLE, css: emailCss(), pretty: false } });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--preview')) await preview();
  else fs.writeFileSync(TEMPLATES_FILE, await generatedTemplates());
}
