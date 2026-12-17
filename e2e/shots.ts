// Screenshots of the menu and a bot race on every track, saved to e2e/out/.
//   node e2e/shots.ts [url]
import { finish, open, out, stats } from './browser.ts';

const menu = await open('');
await menu.waitForTimeout(3500);
await menu.screenshot({ path: `${out}/menu.png` });
console.log('menu', await stats(menu));
await menu.close();

for (const track of ['meadow', 'desert', 'snow', 'tropic']) {
	const page = await open(`spectate&track=${track}&laps=1&bots=11`);
	await page.waitForTimeout(18000);
	await page.screenshot({ path: `${out}/${track}.png` });
	console.log(track, await stats(page));
	await page.close();
}
await finish();
