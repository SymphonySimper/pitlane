// Phones play in landscape with on-screen pedals and arrows; upright screens get the rotate gate.
//   node e2e/mobile.ts [url]
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { finish, open, out } from './browser.ts';

// Upright: the rotate prompt covers the page and makes the game behind it inert.
const portrait = await open('', 390, 844, undefined, true);
await portrait.waitForTimeout(2000);
assert.equal(
	await portrait.locator('.gate').evaluate((el) => getComputedStyle(el).display),
	'grid'
);
assert.equal(await portrait.locator('.app').evaluate((el) => (el as HTMLElement).inert), true);
await portrait.screenshot({ path: `${out}/mobile-portrait.png` });
await portrait.close();

// Landscape: the menu fits a small phone with no scrolling and nothing cut off.
for (const [w, h] of [
	[844, 390],
	[740, 360],
	[568, 320]
] as const) {
	const page = await open('track=desert&laps=1&bots=3', w, h, undefined, true);
	await page.locator('main').waitFor();
	await page.waitForTimeout(2000);
	const fit = await page.evaluate(() => {
		const m = document.querySelector('main')!;
		const cut = [...m.querySelectorAll('button, header p')].filter(
			(e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1
		);
		return {
			gate: getComputedStyle(document.querySelector('.gate')!).display,
			scrolls: m.scrollHeight > m.clientHeight + 1,
			cut: cut.length
		};
	});
	assert.equal(fit.gate, 'none', `${w}x${h}: gate hidden in landscape`);
	assert.equal(fit.scrolls, false, `${w}x${h}: menu fits`);
	assert.equal(fit.cut, 0, `${w}x${h}: nothing cut off`);
	await page.screenshot({ path: `${out}/mobile-menu-${w}x${h}.png` });
	await page.close();
}

// Start a solo race and drive it with real multi-finger touches.
const page = await open('track=desert&laps=1&bots=3&name=Ada', 740, 360, undefined, true);
await page.locator('main').waitFor();
await page.waitForTimeout(1500);
await page.getByRole('button', { name: 'Race the bots' }).click();
await page.waitForFunction(() => (globalThis as any).pitlane.screen === 'race');
await page.waitForFunction(() => (globalThis as any).pitlane.hud.phase === 2, undefined, {
	timeout: 20000
});
await page.waitForTimeout(500);
assert.equal(
	await page.locator('.touch').evaluate((el) => getComputedStyle(el).display),
	'block',
	'touch controls shown'
);
const cdp = await page.context().newCDPSession(page);
const center = async (target: Page, name: string) => {
	const box = (await target.getByRole('button', { name }).boundingBox())!;
	return {
		id: 0,
		x: box.x + box.width / 2,
		y: box.y + box.height / 2,
		radiusX: 1,
		radiusY: 1,
		force: 1
	};
};
type Point = {
	id: number;
	x: number;
	y: number;
	radiusX: number;
	radiusY: number;
	force: number;
};
const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]) =>
	cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
const state = (target: Page) =>
	target.evaluate(() => {
		const { race } = (globalThis as any).pitlane;
		return {
			speed: race.player.speed() as number,
			throttle: race.input.throttle as number,
			steer: race.input.steer as number,
			item: race.player.item as number
		};
	});

// Hold Gas: car moves.
const gas = { ...(await center(page, 'Gas')), id: 1 };
await send('touchStart', [gas]);
await page.waitForTimeout(1100);
let s = await state(page);
assert.ok(s.speed > 5, `gas moves the car (${s.speed})`);
assert.equal(s.throttle, 1, 'gas is held');

// A second finger steers, and sliding it from left to right switches arrows without lifting.
const left = { ...(await center(page, 'Steer left')), id: 2 };
await send('touchStart', [gas, left]);
await page.waitForTimeout(150);
assert.equal((await state(page)).steer, 1, 'left arrow steers left');
const right = { ...(await center(page, 'Steer right')), id: 2 };
await send('touchMove', [gas, right]);
await page.waitForTimeout(150);
assert.equal((await state(page)).steer, -1, 'sliding to the right arrow steers right');

// Lifting the steering finger keeps Gas held.
await send('touchEnd', [right]);
await page.waitForTimeout(150);
s = await state(page);
assert.equal(s.steer, 0, 'steering released');
assert.equal(s.throttle, 1, 'gas still held');

// With Gas held, a second finger taps the whole item slot to use the powerup.
await page.evaluate(() => ((globalThis as any).pitlane.race.player.item = 2));
await page.waitForFunction(() => (globalThis as any).pitlane.hud.item === 2);
const itemBox = (await page.locator('.item').boundingBox())!;
const item = {
	id: 3,
	x: itemBox.x + itemBox.width * 0.2,
	y: itemBox.y + itemBox.height / 2,
	radiusX: 1,
	radiusY: 1,
	force: 1
};
await send('touchStart', [gas, item]);
await page.waitForTimeout(50);
await send('touchEnd', [item]);
await page.waitForTimeout(200);
s = await state(page);
assert.equal(s.item, 0, 'tapping the item slot uses the powerup while Gas is held');
assert.equal(s.throttle, 1, 'gas still held after the item tap');

// Lifting the last finger releases Gas.
await send('touchEnd', []);
await page.waitForTimeout(200);
assert.equal((await state(page)).throttle, 0, 'gas released');

// Pause and resume with touch.
const pause = await center(page, 'Pause');
await send('touchStart', [pause]);
await send('touchEnd', []);
await page.waitForFunction(() => (globalThis as any).pitlane.paused === true);
await page.screenshot({ path: `${out}/mobile-pause.png` });
await page.getByRole('button', { name: 'Resume' }).click();
await page.waitForFunction(() => (globalThis as any).pitlane.paused === false);
await page.screenshot({ path: `${out}/mobile-race.png` });

// Turning the phone upright mid-race covers the game and pauses an offline race.
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForFunction(
	() => getComputedStyle(document.querySelector('.gate')!).display === 'grid'
);
await page.waitForFunction(() => (globalThis as any).pitlane.paused === true);
await page.screenshot({ path: `${out}/mobile-rotate-midrace.png` });
await page.setViewportSize({ width: 740, height: 360 });
await page.waitForFunction(
	() => getComputedStyle(document.querySelector('.gate')!).display === 'none'
);
await page.getByRole('button', { name: 'Resume' }).click();
await page.context().close();
await finish();
