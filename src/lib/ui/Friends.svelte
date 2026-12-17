<script lang="ts">
	// "Race friends": a new room, a friend's room, or the lobby that is open to everyone.
	import { app } from '#lib/app.svelte.ts';
	import { NEW_ROOM, OPEN_ROOM } from '#lib/sim/protocol.ts';
	import Dialog from './Dialog.svelte';

	const { close }: { close: () => void } = $props();

	// The last room, to go back in after losing the connection.
	let code = $state(app.room);

	/** Just the letters, also when someone pastes the whole link. */
	const letters = (text: string) =>
		(
			/[?&]room=([a-z]{4})/i.exec(text)?.[1] ?? text.replace(/[^a-z]/gi, '').slice(0, 4)
		).toUpperCase();

	function go(room: string) {
		close();
		app.join(room);
	}
</script>

<Dialog title="Race friends" {close}>
	<button class="primary" onclick={() => go(NEW_ROOM)}>New private room</button>
	<div class="or"><span>or join a room</span></div>
	<form
		onsubmit={(e) => {
			e.preventDefault();
			if (code.length === 4) go(code);
		}}
	>
		<input
			type="text"
			aria-label="Room code"
			placeholder="Room code"
			autocomplete="off"
			spellcheck="false"
			bind:value={() => code, (v) => (code = letters(v))}
		/>
		<button disabled={code.length !== 4}>Join</button>
	</form>
	<button onclick={() => go(OPEN_ROOM)}>Open lobby</button>
	<p>
		A private room is only for those who have its link or code. Anyone can walk into the open lobby.
	</p>
	<button onclick={close}>Back</button>
</Dialog>

<style>
	form {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 0.65rem;
	}

	input {
		text-align: center;
		text-transform: uppercase;
		letter-spacing: 0.18em;
		font-weight: 700;
	}

	.or {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		color: var(--soft);
		font-size: 0.88rem;
		font-weight: 600;
	}

	.or::before,
	.or::after {
		content: '';
		flex: 1;
		height: 3px;
		background: repeating-linear-gradient(90deg, #cdb88a 0 8px, transparent 8px 14px);
	}

	p {
		max-width: 21rem;
		font-size: 0.86rem;
	}

	@media (hover: none) and (pointer: coarse) {
		button,
		input {
			min-height: 2.1rem;
			padding-block: 0.2rem 0.4rem;
		}

		input {
			padding-block: 0.25rem;
		}

		.primary {
			font-size: 1.05rem;
		}

		p {
			font-size: 0.78rem;
			line-height: 1.2;
		}
	}
</style>
