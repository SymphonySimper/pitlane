// Render every mock-up to out/. From the repo root: node mockups/render.mjs [frame…]
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const here = import.meta.dirname;
const only = process.argv.slice(2);
const wanted = (id) => !only.length || only.includes(id);
const find = 'command -v chromium || command -v google-chrome-stable || command -v google-chrome';
const executablePath = process.env.CHROMIUM ?? execFileSync('sh', ['-c', find]).toString().trim();

mkdirSync(`${here}/out`, { recursive: true });
const browser = await chromium.launch({ executablePath, args: ['--mute-audio'] });
const page = await browser.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('requestfailed', (r) => problems.push(`failed: ${r.url()}`));

/** Open the page on one view (a frame's id, or the contact sheet) and save it at its own size. */
async function shot(view, width, height) {
	if (!wanted(view)) return;
	await page.setViewportSize({ width, height });
	await page.goto(`file://${here}/index.html?view=${view}`);
	await page.evaluate(async () => {
		await document.fonts.load('600 20px Fredoka');
		await Promise.all(
			[...document.querySelectorAll('image')].map((i) => i.decode?.().catch(() => {}))
		);
	});
	if (!(await page.evaluate(() => document.fonts.check('600 20px Fredoka'))))
		problems.push(`${view}: Fredoka did not load`);
	await page.screenshot({ path: `${here}/out/v6-${view}.png`, fullPage: !/^(pc|m)-/.test(view) });
}

await shot('pc-1', 1600, 900);
await shot('m-1', 844, 390);
await shot('overview-mobile', 2000, 1000);

await browser.close();
for (const p of problems) console.error(p);
process.exit(problems.length ? 1 : 0);
