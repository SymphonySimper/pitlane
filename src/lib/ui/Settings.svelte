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
	<label class="row">
		Volume
		<input
			type="range"
			min="0"
			max="1"
			step="0.05"
			value={settings.volume}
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
	<label class="row">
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
	<dl>
		<dt>Drive</dt>
		<dd>WASD, arrows or gamepad</dd>
		<dt>Brake</dt>
		<dd>S, Down or Space</dd>
		<dt>Drift</dt>
		<dd>Tap the brake while turning</dd>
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
	<button class="primary" onclick={close}>Done</button>
</Dialog>

<style>
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}

	input {
		accent-color: var(--red);
	}

	input[type='checkbox'] {
		width: 1.3rem;
		height: 1.3rem;
	}

	input[type='text'] {
		min-width: 0;
		padding: 0.5rem 0.9rem;
		border: 0;
		border-radius: 0.75rem;
		background: var(--field);
	}

	input::placeholder {
		color: #a9b1c4;
	}

	dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.2rem 1rem;
		margin: 0;
		color: var(--soft);
	}

	dd {
		margin: 0;
		color: var(--ink);
	}
</style>
