// PA5 (#359): a read-only screenshot of the first group of Curriculum for TC-PA4-UC04-1 (#375), taken after the run
// with the run's account. It changes nothing. Usage: RUN=r1 node docs/test/evidence/pa5/a-pa5-uc04-1-shot.mjs
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { launch, newPage, signIn, goto } from '../b2/b-lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const RUN = process.env.RUN || 'r1';
const browser = await launch();
const page = await newPage(browser, { lang: 'en', height: 1000 });
await signIn(page, `pa5-${RUN}-ui-exp@example.com`);
await goto(page, '/explorer');
const group = page.locator('[data-test="group"]').first();
console.log(await group.locator('button.tile').evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim())));
await group.screenshot({ path: path.join(here, 'shots', `uc04-1-first-group-${RUN}.png`) });
await browser.close();
