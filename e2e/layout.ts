// No layout shifts, ever: use every control in several window sizes and fail if anything moves by so much
// as a pixel. The browser's own layout-shift entries cover the whole session, from the first paint on.
//   node e2e/layout.ts [url]     the server must be empty
import type { Page } from 'playwright-core';
import { errors, finish, open, out } from './browser.ts';

const SIZES = [
	[1600, 900],
	[1280, 600],
	[700, 420],
	[740, 360, true]
] as const;

/** Where every box in the menu is. Elements that stay on screen must keep theirs. */
const mark = (page: Page) =>
	page.evaluate(() => {
		const boxes = new Map<Element, number[]>();
		const scroll = document.querySelector('main')?.scrollTop ?? 0;
		for (const el of document.querySelectorAll('main, main *')) {
			const r = el.getBoundingClientRect();
			const y = el.matches('main') ? r.y : r.y + scroll;
			// Inline text is as wide as what it says: only its place counts.
			const size = getComputedStyle(el).display === 'inline' ? [] : [r.width, r.height];
			boxes.set(el, [r.x, y, ...size]);
		}
		(globalThis as any).boxes = boxes;
	});

const moved = (page: Page) =>
	page.evaluate(() => {
		const scroll = document.querySelector('main')?.scrollTop ?? 0;
		const list: string[] = [];
		for (const [el, was] of (globalThis as any).boxes as Map<Element, number[]>) {
			if (!el.isConnected) continue;
			const r = el.getBoundingClientRect();
			const y = el.matches('main') ? r.y : r.y + scroll;
			const size = getComputedStyle(el).display === 'inline' ? [] : [r.width, r.height];
			const now = [r.x, y, ...size];
			// Layout works in 1/64 pixel. Less than that is rounding, as drawings have in a scrolled panel.
			if (now.length !== was.length || now.some((v, k) => Math.abs(v - was[k]!) > 0.01))
				list.push(
					`${el.tagName}.${el.className} "${el.textContent?.trim().slice(0, 20)}" ${was} -> ${now}`
				);
		}
		return list;
	});

async function steady(page: Page, what: string, act: () => Promise<unknown>): Promise<void> {
	await mark(page);
	await act();
	await page.waitForTimeout(350); // past the press animation
	for (const m of (await moved(page)).slice(0, 5)) errors.push(`${what}: ${m}`);
}

/** Shifts the browser saw since the last call, with the elements that moved. */
async function shifts(page: Page, what: string): Promise<void> {
	const seen = await page.evaluate(() => (globalThis as any).shifts.splice(0) as string[]);
	for (const s of seen.slice(0, 5)) errors.push(`${what}: layout shift ${s}`);
}

const watch = () => {
	const seen: string[] = ((globalThis as any).shifts = []);
	new PerformanceObserver((list) => {
		for (const e of list.getEntries() as any[])
			for (const s of e.sources) {
				// The same box before and after: only the glyph in it changed, such as a digit in its cell.
				const [was, now] = [s.previousRect, s.currentRect].map(
					(r) => `${r.x},${r.y} ${r.width}x${r.height}`
				);
				if (was !== now)
					seen.push(`${s.node?.nodeName}.${s.node?.className ?? ''} ${was} -> ${now}`);
			}
	}).observe({ type: 'layout-shift', buffered: true });
};

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

for (const [w, h, touch] of SIZES) {
	const size = `${w}x${h}${touch ? ' touch' : ''}`;
	const page = await open('track=desert&laps=2&bots=9', w, h, watch, touch);
	await page.locator('main').waitFor();
	await page.waitForTimeout(2500);
	await shifts(page, `${size} first load`);
	const overflow = await page.evaluate(() => {
		const m = document.querySelector('main')!;
		const cut = [...m.querySelectorAll('button, header p')].filter(
			(e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1
		);
		return { scrolls: m.scrollHeight > m.clientHeight, cut: cut.map((e) => e.textContent) };
	});
	console.log(
		`${size}: menu ${overflow.scrolls ? 'scrolls' : 'fits'}, cut off: ${overflow.cut.length}`
	);

	await steady(page, `${size} settings`, () => button(page, 'Settings and controls').click());
	await page.screenshot({ path: `${out}/settings-${size}.png` });
	await steady(page, `${size} low graphics`, () => page.getByLabel(/Low graphics/).click());
	await steady(page, `${size} low graphics off`, () => page.getByLabel(/Low graphics/).click());
	await steady(page, `${size} close settings`, () => page.keyboard.press('Escape'));
	for (const name of ['Clover Hills', 'Cactus Canyon', 'Frosty Pass', 'Coconut Cove'])
		await steady(page, `${size} ${name}`, () => page.getByRole('radio', { name }).click());
	for (const k of [1, 6, 10])
		await steady(page, `${size} colours ${k}`, () =>
			page.getByRole('radio', { name: `Colours ${k}`, exact: true }).click()
		);
	for (const name of ['Fewer laps', 'More laps', 'Fewer bots', 'More bots'])
		await steady(page, `${size} ${name}`, () => button(page, name).click());
	const powerups = page.getByRole('switch', { name: /Powerups/ });
	await steady(page, `${size} powerups off`, () => powerups.click());
	await steady(page, `${size} powerups on`, () => powerups.click());
	await steady(page, `${size} 50 laps`, () => page.getByLabel('Laps', { exact: true }).fill('50'));
	await steady(page, `${size} 1 lap`, () => page.getByLabel('Laps', { exact: true }).fill('1'));
	await steady(page, `${size} name`, () => page.getByLabel('Your name').fill('WWWWWWWWWWWWWWWW'));
	// A notice comes and goes.
	for (const notice of [
		'"a very long address that someone pasted in here by mistake, twice over" is not a server address.',
		'This game needs WebGL 2. Try another browser, or turn on hardware acceleration.',
		''
	])
		await steady(page, `${size} notice`, () =>
			page.evaluate((n) => ((globalThis as any).pitlane.notice = n), notice)
		);

	await steady(page, `${size} friends`, () => button(page, 'Race friends').click());
	await page.screenshot({ path: `${out}/friends-${size}.png` });
	await steady(page, `${size} room code`, () => page.getByLabel('Room code').fill('WWWW'));
	await steady(page, `${size} new room`, async () => {
		await button(page, 'New private room').click();
		await page.getByText(/^You lead/).waitFor();
	});
	await steady(page, `${size} copy the link`, async () => {
		await button(page, /Copy the link/).click();
		await page.getByText('Copied!').waitFor();
	});
	const code = new URL(page.url()).searchParams.get('room');
	const friend = await open(`room=${code}&team=3`, w, h, watch, touch);
	await friend.getByRole('dialog').waitFor();
	await friend.screenshot({ path: `${out}/invite-${size}.png` });
	await steady(friend, `${size} invited`, () =>
		friend.getByRole('dialog').getByLabel('Your name').fill('WWWWWWWWWWWWWWWW')
	);
	await steady(page, `${size} friend joins`, async () => {
		await button(friend, 'Join').click();
		await friend.getByText('to start the race').waitFor();
	});
	await page.screenshot({ path: `${out}/lobby-${size}.png` });
	await steady(friend, `${size} lead passes on`, async () => {
		await button(page, 'Leave lobby').click();
		await friend.getByText(/^You lead/).waitFor();
	});
	await shifts(friend, `${size} friend`);
	await friend.context().close();
	await shifts(page, `${size} menu`);

	// A whole race with bots and powerups: lights, HUD, item slot, timing list, pause, results.
	await button(page, 'Race the bots').click();
	await page.waitForFunction(() => (globalThis as any).pitlane.screen === 'race');
	await page.waitForTimeout(1000);
	await shifts(page, `${size} race starts`);
	await page.keyboard.down('KeyW');
	await page.waitForTimeout(5000);
	// The powerup slot, through every item and the empty hand: its box must stay exactly where it is.
	for (const item of [7, 5, 6, 4, 3, 2, 1, 0])
		await steady(page, `${size} item ${item}`, async () => {
			await page.evaluate((n) => ((globalThis as any).pitlane.race.player.item = n), item);
			await page.waitForTimeout(160);
		});
	// Use one: the slot empties, the car boosts, nothing moves.
	await steady(page, `${size} use item`, async () => {
		await page.evaluate(() => ((globalThis as any).pitlane.race.player.item = 1));
		await page.waitForTimeout(160);
		await page.keyboard.press('KeyE');
		await page.waitForTimeout(200);
	});
	await page.waitForTimeout(6600);
	await page.keyboard.press('Tab');
	await page.waitForTimeout(500);
	await page.evaluate(() => (globalThis as any).shifts.splice(0)); // the list was asked to fold
	await page.waitForTimeout(6000);
	await page.keyboard.up('KeyW');
	await page.screenshot({ path: `${out}/hud-${size}.png` });
	await shifts(page, `${size} HUD`);
	// Results that keep filling in while they show.
	await page.evaluate(() => {
		const { pitlane } = globalThis as any;
		const row = {
			name: 'WWWWWWWWWWWWWWWW',
			team: 1,
			time: 111.111,
			best: 55.111,
			status: '',
			human: false
		};
		pitlane.results = Array.from({ length: 10 }, (_, k) => ({
			...row,
			time: 111 + k,
			status: k > 4 ? 'Racing' : ''
		}));
	});
	await page.waitForTimeout(300);
	await shifts(page, `${size} results open`);
	await page.evaluate(() => {
		const { pitlane } = globalThis as any;
		pitlane.results = pitlane.results.map((r: object) => ({
			...r,
			name: 'i',
			time: 188.888,
			status: ''
		}));
	});
	await page.waitForTimeout(300);
	await page.screenshot({ path: `${out}/results-${size}.png` });
	await shifts(page, `${size} results`);
	await page.evaluate(() => ((globalThis as any).pitlane.results = null));
	await page.keyboard.press('Escape');
	await page.waitForTimeout(400);
	await page.screenshot({ path: `${out}/pause-${size}.png` });
	await button(page, 'Quit to menu').click();
	await page.waitForTimeout(2500);
	await shifts(page, `${size} back to the menu`);
	await page.context().close();
}
await finish();
