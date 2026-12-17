// A headless, muted Chromium on the real GPU. Set CHROMIUM to pick the browser.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium, type Browser, type Page } from 'playwright-core';

export const base = process.argv[2] ?? 'http://localhost:7777';
export const out = `${import.meta.dirname}/out`;
mkdirSync(out, { recursive: true });

const find = 'command -v chromium || command -v google-chrome-stable || command -v google-chrome';
export const executablePath =
	process.env.CHROMIUM ?? execFileSync('sh', ['-c', find]).toString().trim();
export const gpuArgs = ['--mute-audio', '--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'];

let browser: Browser | undefined;

/** Errors any page logged. */
export const errors: string[] = [];

/** Open the game in its own profile, so each page has its own settings. Pass `touch` for a phone. */
export async function open(
	query: string,
	width = 1600,
	height = 900,
	init?: () => void,
	touch = false
): Promise<Page> {
	browser ??= await chromium.launch({ executablePath, args: gpuArgs });
	const context = await browser.newContext({
		viewport: { width, height },
		...(touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : {})
	});
	if (init) await context.addInitScript(init);
	const page = await context.newPage();
	page.on('console', (m) => {
		if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 400));
	});
	page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
	await page.goto(`${base}/?mute&stats&${query}`);
	await page.waitForFunction(() => 'pitlane' in globalThis);
	return page;
}

/** Wait for the green light. */
export const racing = (page: Page) =>
	page.waitForFunction(() => (globalThis as any).pitlane?.hud.phase === 2);

export const stats = (page: Page) => page.locator('output').last().textContent();

/** Close up and report: exits 1 if any page logged an error. */
export async function finish(): Promise<never> {
	await browser?.close();
	for (const e of new Set(errors)) console.log(`[page error] ${e}`);
	console.log(errors.length ? 'FAILED' : 'OK');
	process.exit(errors.length ? 1 : 0);
}
