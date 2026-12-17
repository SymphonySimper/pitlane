<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { saveSettings, settings } from '#lib/settings.svelte.ts';
	import Dialog from './Dialog.svelte';

	const { close }: { close: () => void } = $props();

	function setQuality(low: boolean) {
		settings.quality = low ? 'low' : 'auto';
		saveSettings();
		app.engine?.setQuality(settings.quality);
	}
</script>

<Dialog title="Settings" {close}>
	<div class="group">
		<span class="label">Sound &amp; graphics</span>
		<label class="row">
			Volume
			<input
				type="range"
				min="0"
				max="1"
				step="0.05"
				value={settings.volume}
				style:--fill={settings.volume}
				oninput={(e) => app.setVolume(Number(e.currentTarget.value), false)}
			/>
		</label>
		<label class="row">
			Mute
			<input
				type="checkbox"
				checked={settings.muted}
				onchange={(e) => app.setVolume(settings.volume, e.currentTarget.checked)}
			/>
		</label>
		<label class="row">
			Low graphics (no shadows)
			<input
				type="checkbox"
				checked={settings.quality === 'low'}
				onchange={(e) => setQuality(e.currentTarget.checked)}
			/>
		</label>
	</div>
	<div class="group">
		<span class="label">Online</span>
		<label class="row server">
			Game server
			<input
				type="text"
				placeholder="this site"
				disabled={app.online}
				spellcheck="false"
				bind:value={settings.server}
				onchange={saveSettings}
			/>
		</label>
	</div>
	<div class="group">
		<span class="label">Controls</span>
		<dl class="keys">
			<dt>Drive</dt>
			<dd>WASD, arrows or gamepad</dd>
			<dt>Brake</dt>
			<dd>S, Down or Space</dd>
			<dt>Drift</dt>
			<dd>Tap the brake while turning</dd>
			<dt>Use powerup</dt>
			<dd>E or gamepad B</dd>
			<dt>Camera</dt>
			<dd>C</dd>
			<dt>Back on track</dt>
			<dd>R</dd>
			<dt>Timing list</dt>
			<dd>Tab</dd>
			<dt>Pause</dt>
			<dd>Esc</dd>
			<dt>Mute</dt>
			<dd>M</dd>
			<dt>Full screen</dt>
			<dd>F</dd>
		</dl>
		<dl class="touch-help">
			<dt>Drive</dt>
			<dd>Left thumb steers, right thumb has Gas and Brake</dd>
			<dt>Drift</dt>
			<dd>Tap Brake while turning</dd>
			<dt>Reverse</dt>
			<dd>Hold Brake once you have stopped</dd>
			<dt>Use powerup</dt>
			<dd>Tap it, above Gas</dd>
			<dt>Pause, back on track</dt>
			<dd>Buttons at the top of the screen</dd>
			<dt>Camera, full screen</dt>
			<dd>In the pause menu</dd>
		</dl>
	</div>
	<button
		type="button"
		class="fullscreen"
		disabled={!app.canFullscreen}
		onclick={() => app.toggleFullscreen()}
	>
		Full screen
	</button>
	<button class="primary" onclick={close}>Done</button>
</Dialog>

<style>
	.group {
		display: grid;
		gap: 0.45rem;
		padding: 0.55rem 0.8rem 0.7rem;
		border-radius: 1rem;
		background: var(--paper-low);
	}

	.label {
		font-size: 1.05rem;
		font-weight: 700;
	}

	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		font-size: 0.95rem;
	}

	.row.server {
		align-items: center;
	}

	.server input {
		width: 11.5rem;
	}

	input[type='range'] {
		width: 11.5rem;
	}

	dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.22rem 1rem;
		margin: 0;
		font-size: 0.88rem;
	}

	dt {
		color: var(--soft);
	}

	dd {
		margin: 0;
		font-weight: 600;
	}

	.touch-help {
		display: none;
	}

	.fullscreen {
		min-height: 2.35rem;
	}

	@media (hover: none) and (pointer: coarse) {
		.keys {
			display: none;
		}

		.touch-help {
			display: grid;
		}

		.group {
			gap: 0.35rem;
			padding: 0.4rem 0.65rem 0.55rem;
		}

		.row,
		dl {
			font-size: 0.82rem;
		}

		.server input,
		input[type='range'] {
			width: 9.5rem;
		}

		.server input {
			padding-block: 0.3rem;
			font-size: 1rem;
		}

		.fullscreen {
			min-height: 2.15rem;
			padding: 0.35rem;
			font-size: 0.85rem;
		}

		.primary {
			min-height: 2.5rem;
			padding: 0.45rem;
			font-size: 1rem;
		}
	}
</style>
