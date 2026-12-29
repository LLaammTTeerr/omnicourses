#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Email from 'email-templates';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EMAILS_DIR = path.join(ROOT, 'src/backend/emails');
const APP_STYLES_FILE = path.join(ROOT, 'src/frontend/src/styles.css');
const SKYLINE_COMPONENT = path.join(ROOT, 'src/frontend/src/shell/SkylineEnd.vue');
const SKYLINE_FILE = path.join(EMAILS_DIR, 'skyline.png');
const SKYLINE = { width: 400, height: 189, sharpness: 2, opacity: 0.35, edgeFade: '6%' };
export const TEMPLATES_FILE = path.join(ROOT, 'src/backend/src/mail/mail-templates.generated.ts');

const TEMPLATES = { verifyEmail: 'verify-email' };
const PLACEHOLDERS = { link: '{{link}}', breakableLink: '{{link:breakable}}', hours: '{{hours}}' };
const EXAMPLE_LINK = `https://omnicourses.example/verify-email#${'Example'.repeat(6)}x`;
const EXAMPLE = { link: EXAMPLE_LINK, breakableLink: EXAMPLE_LINK, hours: 24 };
const PIXELS_PER_REM = 16;
const ELEMENTS_WITH_COLOUR_ATTRIBUTES = ['TABLE', 'TD'];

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

export const inPixels = (css) => css.replace(/([\d.]+)rem\b/g, (_, size) => `${size * PIXELS_PER_REM}px`);

const emailCss = () => inPixels(withTokens(fs.readFileSync(path.join(EMAILS_DIR, 'email.css'), 'utf8'), lightTokens(fs.readFileSync(APP_STYLES_FILE, 'utf8'))));

const renderer = (options) =>
  new Email({ views: { root: EMAILS_DIR }, juiceResources: { applyStyleTags: true, removeStyleTags: true, applyHeightAttributes: false }, juiceSettings: { tableElements: ELEMENTS_WITH_COLOUR_ATTRIBUTES }, send: false, preview: false, ...options });

export async function generatedTemplates() {
  const email = renderer();
  const css = emailCss();
  const entries = Object.entries(TEMPLATES).map(async ([name, folder]) => {
    const { subject, text, html } = await email.renderAll(folder, { ...PLACEHOLDERS, css });
    return `  ${name}: {\n    subject: ${JSON.stringify(subject)},\n    text: ${JSON.stringify(text)},\n    html: ${JSON.stringify(html)},\n  },\n`;
  });
  const skyline = fs.readFileSync(SKYLINE_FILE).toString('base64');
  return `export const SKYLINE_PNG = '${skyline}';

export const MAIL_TEMPLATES = {\n${(await Promise.all(entries)).join('')}};\n`;
}

async function drawSkyline() {
  const { chromium } = await import('@playwright/test');
  const component = fs.readFileSync(SKYLINE_COMPONENT, 'utf8');
  const city = /<svg class="city narrow"[\s\S]*?<\/svg>/.exec(component)[0];
  const colours = component.match(/^\.(?:far|mid|near|cut|mid-line) \{.*\}$/gm).join('\n');
  const css = withTokens(colours, lightTokens(fs.readFileSync(APP_STYLES_FILE, 'utf8')));
  const { width, height, sharpness, opacity, edgeFade } = SKYLINE;
  const fade = `linear-gradient(90deg, transparent, #000 ${edgeFade}, #000 calc(100% - ${edgeFade}), transparent)`;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: sharpness });
    await page.setContent(`<style>body { margin: 0; opacity: ${opacity}; mask: ${fade}; } svg { display: block; width: 100%; } ${css}</style>${city}`);
    await page.screenshot({ path: SKYLINE_FILE, omitBackground: true });
  } finally {
    await browser.close();
  }
}

async function preview() {
  const email = renderer({ preview: true, message: { from: 'OmniCourse <no-reply@example.com>', to: 'student@example.com', attachments: [{ filename: 'skyline.png', path: SKYLINE_FILE, cid: 'skyline' }] } });
  for (const template of Object.values(TEMPLATES)) await email.send({ template, locals: { ...EXAMPLE, css: emailCss(), pretty: false } });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--skyline')) await drawSkyline();
  if (process.argv.includes('--preview')) await preview();
  else fs.writeFileSync(TEMPLATES_FILE, await generatedTemplates());
}
