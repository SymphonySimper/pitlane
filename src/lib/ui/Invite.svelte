<script lang="ts">
	// For someone who followed a link to a room and has never played: who are you?
	import { app } from '#lib/app.svelte.ts';
	import Dialog from './Dialog.svelte';
	import DriverFields from './DriverFields.svelte';

	const close = () => (app.invite = '');
</script>

<Dialog title="Join room {app.invite}" {close}>
	<form
		onsubmit={(e) => {
			e.preventDefault();
			app.join(app.invite);
		}}
	>
		<DriverFields focus />
		<button class="primary">Join</button>
		<button type="button" onclick={close}>Not now</button>
	</form>
</Dialog>

<style>
	form {
		display: grid;
		gap: 0.75rem;
	}

	@media (hover: none) and (pointer: coarse) {
		form {
			gap: 0.55rem;
		}

		form > button {
			min-height: 2.35rem;
			padding-block: 0.25rem 0.45rem;
		}

		form > .primary {
			font-size: 1.05rem;
		}
	}
</style>
