<script lang="ts">
	// `?stats`: frame rate, draw calls and render scale. Also hands the app to e2e/ as `pitlane`.
	import { app } from '#lib/app.svelte.ts';

	Object.assign(globalThis, { pitlane: app });
	let text = $state('');
	$effect(() => {
		const timer = setInterval(() => {
			const s = app.engine?.stats();
			if (s)
				text = `${s.fps.toFixed(0)} fps · ${s.calls} draws · ${(s.triangles / 1000).toFixed(0)}k tris · ${s.scale.toFixed(2)}x`;
		}, 500);
		return () => clearInterval(timer);
	});
</script>

<output>{text}</output>

<style>
	output {
		position: fixed;
		top: 0.3rem;
		left: 50%;
		translate: -50%;
		padding: 0.1rem 0.6rem;
		border-radius: 0.5rem;
		background: var(--panel);
		font-size: 0.85rem;
	}
</style>
