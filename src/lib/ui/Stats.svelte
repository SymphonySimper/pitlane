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
		display: grid;
		place-items: center;
		width: 23rem;
		height: 1.2rem;
		overflow: hidden;
		padding: 0.16rem 0.65rem;
		border: 1px solid rgb(255 255 255 / 0.1);
		border-radius: 999px;
		background: rgb(16 21 35 / 0.85);
		font-size: 0.78rem;
		line-height: 1;
		white-space: nowrap;
		pointer-events: none;
	}

	@media (hover: none) and (pointer: coarse) {
		output {
			top: 46%;
			right: 0.35rem;
			left: auto;
			translate: none;
			width: 7.5rem;
			height: 0.9rem;
			padding: 0 0.4rem;
			font-size: 0.55rem;
		}
	}
</style>
