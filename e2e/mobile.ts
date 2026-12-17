// Phones play in landscape with an on-screen stick and pedals; upright screens get the rotate gate.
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
			brake: race.input.brake as number,
			steer: race.input.steer as number,
			item: race.player.item as number
		};
	});

// Down to the smallest phone, pause and respawn are centred at the top, everything is on screen, and
// nothing overlaps: neither what there is to read nor what there is to touch.
for (const [w, h] of [
	[844, 390],
	[568, 320],
	[740, 360]
] as const) {
	await page.setViewportSize({ width: w, height: h });
	await page.waitForTimeout(400);
	const places = await page.evaluate(() => {
		const parts = {
			system: '.system',
			order: '.tower',
			corner: '.corner',
			dash: '.dash',
			item: '.item',
			steer: '.steer',
			brake: '[aria-label="Brake"]',
			gas: '[aria-label="Gas"]'
		};
		return Object.entries(parts).map(([name, selector]) => {
			const { left, right, top, bottom } = document
				.querySelector(selector)!
				.getBoundingClientRect();
			return { name, left, right, top, bottom };
		});
	});
	const { left, right, top } = places[0]!;
	assert.ok(Math.abs((left + right) / 2 - w / 2) <= 0.5 && top < 20, `${w}x${h}: pause top centre`);
	for (const [i, p] of places.entries()) {
		assert.ok(
			p.left >= 0 && p.top >= 0 && p.right <= w && p.bottom <= h,
			`${w}x${h}: ${p.name} is on screen`
		);
		for (const q of places.slice(i + 1))
			assert.ok(
				p.right <= q.left || q.right <= p.left || p.bottom <= q.top || q.bottom <= p.top,
				`${w}x${h}: ${p.name} and ${q.name} do not overlap`
			);
	}
	await page.screenshot({ path: `${out}/mobile-race-${w}x${h}.png` });
}

// Hold Gas: car moves.
const gas = { ...(await center(page, 'Gas')), id: 1 };
await send('touchStart', [gas]);
await page.waitForTimeout(1100);
let s = await state(page);
assert.ok(s.speed > 5, `gas moves the car (${s.speed})`);
assert.equal(s.throttle, 1, 'gas is held');

// A second finger steers from wherever it lands, as hard as it slides. The sim counts left as positive.
const thumb = (dx: number) => ({
	id: 2,
	x: 150 + dx,
	y: 240,
	radiusX: 1,
	radiusY: 1,
	force: 1
});
const steered = async (points: Point[], type: 'touchStart' | 'touchMove' = 'touchMove') => {
	await send(type, points);
	await page.waitForTimeout(150);
	return (await state(page)).steer;
};
assert.equal(await steered([gas, thumb(0)], 'touchStart'), 0, 'landing does not steer');
const ring = (await page.locator('.ring').boundingBox())!;
assert.ok(
	Math.abs(ring.x + ring.width / 2 - 150) < 1 && Math.abs(ring.y + ring.height / 2 - 240) < 1,
	'the stick comes to the thumb'
);
const half = await steered([gas, thumb(-25)]);
assert.ok(half > 0.3 && half < 0.7, `half way left steers half left (${half})`);
assert.equal(await steered([gas, thumb(-80)]), 1, 'full left');
await page.screenshot({ path: `${out}/mobile-steer.png` });
const right = await steered([gas, thumb(25)]);
assert.ok(right < -0.3 && right > -0.7, `half way right steers half right (${right})`);

// A third finger in the same area doesn't take the stick, nor let go of it.
const stray = { ...thumb(60), id: 4, y: 300 };
assert.equal(await steered([gas, thumb(25), stray], 'touchStart'), right, 'the first thumb steers');
await send('touchEnd', [stray]);
await page.waitForTimeout(150);
assert.equal((await state(page)).steer, right, 'and still does when the other lifts');

// Braking in a turn leaves the steering alone: that is how a drift starts.
const tapBrake = { ...(await center(page, 'Brake')), id: 5 };
assert.equal(
	await steered([gas, thumb(25), tapBrake], 'touchStart'),
	right,
	'braking still steers'
);
assert.equal((await state(page)).brake, 1, 'brake is held');
await page.screenshot({ path: `${out}/mobile-drift.png` });
await send('touchEnd', [tapBrake]);
await page.waitForTimeout(150);
assert.equal((await state(page)).brake, 0, 'brake released');

// Lifting the steering finger keeps Gas held, and the stick goes home.
await send('touchEnd', [thumb(25)]);
await page.waitForTimeout(150);
s = await state(page);
assert.equal(s.steer, 0, 'steering released');
assert.equal(s.throttle, 1, 'gas still held');
assert.notEqual((await page.locator('.ring').boundingBox())!.x, ring.x, 'the stick is back home');

// With Gas held, a second finger taps the powerup above it.
await page.evaluate(() => ((globalThis as any).pitlane.race.player.item = 2));
await page.waitForFunction(() => (globalThis as any).pitlane.hud.item === 2);
const item = { ...(await center(page, 'Use Puddle')), id: 3 };
await send('touchStart', [gas, item]);
await page.waitForTimeout(50);
await send('touchEnd', [item]);
await page.waitForTimeout(200);
s = await state(page);
assert.equal(s.item, 0, 'tapping the powerup uses it while Gas is held');
assert.equal(s.throttle, 1, 'gas still held after the item tap');

// Lifting the last finger releases Gas.
await send('touchEnd', []);
await page.waitForTimeout(200);
assert.equal((await state(page)).throttle, 0, 'gas released');

// Brake, and then hold it to reverse.
const brake = { ...(await center(page, 'Brake')), id: 5 };
await send('touchStart', [brake]);
await page.waitForFunction(() => (globalThis as any).pitlane.hud.gear === 'R', undefined, {
	timeout: 10000
});
await send('touchEnd', []);
await page.waitForTimeout(150);
assert.equal((await state(page)).brake, 0, 'and lets go');

// Pause and resume with touch.
const pause = await center(page, 'Pause');
await send('touchStart', [pause]);
await send('touchEnd', []);
await page.waitForFunction(() => (globalThis as any).pitlane.paused === true);
await page.screenshot({ path: `${out}/mobile-pause.png` });
// The camera and full screen live here on a phone. The camera changes behind the menu.
await page.getByRole('button', { name: 'Change camera' }).click();
assert.equal(
	await page.evaluate(() => (globalThis as any).pitlane.engine.chase.view),
	1,
	'far camera'
);
assert.equal(await page.getByRole('button', { name: 'Full screen' }).count(), 1);
for (let k = 0; k < 2; k++) await page.getByRole('button', { name: 'Change camera' }).click();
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
