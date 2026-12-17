// Three browsers through a whole online session: lobby, race by keyboard, late joiner, results, rematch,
// leader leaving, back to the lobby. Takes about two and a half minutes.
//   node e2e/online.ts [url]     the server must be empty
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { finish, open, out, stats } from './browser.ts';

const step = (s: string) => console.log(`- ${s}`);

/** Drive along the racing line with real key events, like a player holding and tapping keys. */
const drive = (page: Page) =>
	page.evaluate(() => {
		const held = new Set<string>();
		const key = (code: string, on: boolean) => {
			if (held.has(code) === on) return;
			if (on) held.add(code);
			else held.delete(code);
			window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code }));
		};
		setInterval(() => {
			const race = (globalThis as any).pitlane.race;
			const car = race?.player;
			if (!car) return;
			const s = car.trackS;
			const v = car.speed();
			const ahead = s + 8 + v * 0.45;
			const to = race.track.pointAt(ahead, race.track.racingOffsetAt(ahead));
			const dx = to.x - car.x;
			const dy = to.y - car.y;
			const side = (dx * car.leftX + dy * car.leftY) / Math.hypot(dx, dy);
			key('KeyA', side > 0.04);
			key('KeyD', side < -0.04);
			const limit =
				Math.min(race.track.speedAt(s + v * 0.3), race.track.speedAt(s + v * 0.9)) * 0.85;
			key('KeyW', v < limit);
			key('KeyS', v > limit * 1.1);
		}, 25);
	});

const cars = (page: Page) =>
	page.evaluate(() => {
		const race = (globalThis as any).pitlane.race;
		return race.cars.map((c: any) => ({
			name: c.name as string,
			local: c.isLocal as boolean,
			x: c.x as number,
			y: c.y as number,
			v: c.speed() as number,
			distance: c.distance as number
		})) as { name: string; local: boolean; x: number; y: number; v: number; distance: number }[];
	});

const a = await open('laps=1&bots=4&track=desert&name=Ada', 1280, 720);
await a.getByRole('button', { name: 'Race friends' }).click();
await a.getByText('You lead the lobby').waitFor();
step('Ada opened the lobby');

const b = await open('join&name=Bo&team=3', 1280, 720);
await b.getByText('Waiting for Ada to start').waitFor();
assert.equal(await a.locator('.roster .taken').count(), 2);
assert.ok(await b.getByRole('button', { name: 'Start race' }).isDisabled());
await a.screenshot({ path: `${out}/lobby.png` });
step('Bo joined, and only Ada can start');

await a.getByRole('button', { name: 'Start race' }).click();
await Promise.all(
	[a, b].map((p) => p.waitForFunction(() => (globalThis as any).pitlane.hud.phase === 2))
);
await Promise.all([drive(a), drive(b)]);
step('green light for both');

const c = await open('join&name=Cy&team=5', 1280, 720);
await c.getByText('A race is on').waitFor();
step('Cy came late and waits in the lobby');

await a.waitForTimeout(18000);
const [va, vb] = await Promise.all([cars(a), cars(b)]);
for (const name of ['Ada', 'Bo']) {
	const own = (name === 'Ada' ? va : vb).find((k) => k.name === name)!;
	const seen = (name === 'Ada' ? vb : va).find((k) => k.name === name)!;
	const off = Math.hypot(own.x - seen.x, own.y - seen.y);
	step(
		`${name}: ${own.distance.toFixed(0)} m in, ${(own.v * 3.6).toFixed(0)} km/h, ` +
			`seen ${off.toFixed(1)} m (${((off / Math.max(own.v, 1)) * 1000).toFixed(0)} ms) from the truth`
	);
	assert.ok(own.distance > 200, `${name} is not getting anywhere`);
	assert.ok(off < 5 + own.v * 0.3, `${name} is out of step`);
}
await Promise.all([
	a.screenshot({ path: `${out}/ada.png` }),
	b.screenshot({ path: `${out}/bo.png` })
]);
await b.keyboard.press('KeyC');
await b.keyboard.press('KeyC');
await b.waitForTimeout(1500);
await b.screenshot({ path: `${out}/cockpit.png` });
step(`Ada ${await stats(a)}; Bo ${await stats(b)}`);

const results = (p: Page) => p.getByRole('dialog').locator('tbody').innerText();
await Promise.all([a, b].map((p) => p.getByRole('dialog').waitFor({ timeout: 120000 })));
await a.waitForTimeout(500);
await a.screenshot({ path: `${out}/results.png` });
assert.equal(await results(a), await results(b));
assert.match(await results(a), /Ada/);
console.log(await results(a));
step('both see the same results');

await a.getByRole('button', { name: 'Race again' }).click();
await Promise.all(
	[a, b, c].map((p) => p.waitForFunction(() => (globalThis as any).pitlane.hud.phase === 2))
);
assert.equal((await cars(c)).length, 7);
step('rematch, with Cy on the grid');

await a.context().close();
await b.waitForFunction(() => (globalThis as any).pitlane.isLeader);
await c.waitForTimeout(500);
assert.match(await c.getByRole('list', { name: 'Running order' }).innerText(), /OUT/);
step('Ada left: shown as out, and Bo leads');

await b.keyboard.press('Escape');
await b.getByRole('button', { name: 'Everyone to the lobby' }).click();
await Promise.all([b, c].map((p) => p.getByText(/You lead|Waiting for Bo/).waitFor()));
step('Bo took everyone to the lobby');

await b.getByRole('button', { name: 'Leave lobby' }).click();
await b.getByRole('button', { name: 'Race friends' }).waitFor();
await c.getByText('You lead the lobby').waitFor();
step('Bo left, Cy leads');
await finish();
