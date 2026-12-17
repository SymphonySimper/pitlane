// How fast the game can go: a 12-car race with the frame rate uncapped, at 1080p, per track and quality.
// Also the main-thread time per frame with the CPU slowed 6x, as on a cheap laptop.
// Compare script times: once those are short, frames queue up for the GPU and come in bursts, which the 99%
// figure shows and a display's own rate never would.
//   node e2e/perf.ts [url]
import { chromium } from 'playwright-core';
import { base, executablePath, gpuArgs, racing } from './browser.ts';

const browser = await chromium.launch({
	executablePath,
	args: [...gpuArgs, '--disable-gpu-vsync', '--disable-frame-rate-limit']
});

for (const [track, quality, slow] of [
	['meadow', 'auto', 1],
	['desert', 'auto', 1],
	['snow', 'auto', 1],
	['tropic', 'auto', 1],
	['tropic', 'low', 1],
	['tropic', 'auto', 6]
] as const) {
	const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
	const page = await context.newPage();
	await page.goto(`${base}/?mute&stats&spectate&track=${track}&laps=3&bots=11&quality=${quality}`);
	await racing(page);
	const cdp = await context.newCDPSession(page);
	await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
	await page.waitForTimeout(5000);
	await cdp.send('Performance.enable');
	const read = async () => {
		const { metrics } = await cdp.send('Performance.getMetrics');
		return Object.fromEntries(metrics.map((m) => [m.name, m.value]));
	};
	const before = (await read()).ScriptDuration!;
	const t = await page.evaluate(
		() =>
			new Promise<{ frames: number; ms: number; p99: number; heap: number }>((done) => {
				const gaps: number[] = [];
				const start = performance.now();
				let last = start;
				const frame = () => {
					const now = performance.now();
					gaps.push(now - last);
					last = now;
					if (now - start < 8000) return void requestAnimationFrame(frame);
					gaps.sort((a, b) => a - b);
					done({
						frames: gaps.length,
						ms: now - start,
						p99: gaps[Math.floor(gaps.length * 0.99)]!,
						heap: (performance as any).memory?.usedJSHeapSize ?? 0
					});
				};
				requestAnimationFrame(frame);
			})
	);
	const script = ((await read()).ScriptDuration! - before) * 1000;
	const scale = await page.evaluate(() => (globalThis as any).pitlane.engine.stats().scale);
	console.log(
		`${track.padEnd(7)} ${quality.padEnd(4)} cpu/${slow}: ${((t.frames / t.ms) * 1000).toFixed(0)} fps, ` +
			`99% of frames under ${t.p99.toFixed(1)} ms, script ${(script / t.frames).toFixed(2)} ms/frame, ` +
			`heap ${(t.heap / 1e6).toFixed(0)} MB, render scale ${scale}`
	);
	await context.close();
}
await browser.close();
