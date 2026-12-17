<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { formatTime, type ResultRow } from '#lib/sim/race.ts';
	import Digits from './Digits.svelte';
	import Dialog from './Dialog.svelte';
	import Face from './Face.svelte';

	const { results }: { results: ResultRow[] } = $props();

	const winner = $derived(results[0]?.time ?? -1);
	const best = $derived(Math.min(...results.filter((r) => r.best > 0).map((r) => r.best)));
</script>

<Dialog title="Results">
	<table>
		<thead>
			<tr><th></th><th></th><th>Driver</th><th>Time</th><th>Best lap</th></tr>
		</thead>
		<tbody>
			{#each results as r, k (k)}
				<tr class:human={r.human}>
					<td class="rank"><b>{k + 1}</b></td>
					<td class="face"><Face team={r.team} /></td>
					<td class="name">{r.name}</td>
					<td>
						{#if r.status}{r.status}{:else}<Digits
								value={k === 0 ? formatTime(r.time) : `+${(r.time - winner).toFixed(3)}`}
							/>{/if}
					</td>
					<td class:fastest={r.best === best}><Digits value={formatTime(r.best)} /></td>
				</tr>
			{/each}
		</tbody>
	</table>
	<!-- Everything keeps its place when the lead passes to someone else: buttons are disabled, not removed. -->
	<div class="buttons">
		<button class="primary" disabled={app.online && !app.isLeader} onclick={() => app.restart()}>
			Race again
		</button>
		{#if app.online}
			<button disabled={!app.isLeader} onclick={() => app.toLobby()}>Lobby</button>
		{/if}
		<button onclick={() => app.leave()}>{app.online ? 'Leave' : 'Menu'}</button>
	</div>
	{#if app.online}
		<p>{app.isLeader ? 'You pick what happens next.' : `Waiting for ${app.leaderName}…`}</p>
	{/if}
</Dialog>

<style>
	table {
		table-layout: fixed;
		width: min(33rem, calc(100vw - 4.8rem));
		border-spacing: 0 0.16rem;
		font-size: 1.04rem;
	}

	th {
		padding: 0 0.55rem 0.1rem;
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--soft);
	}

	th,
	td {
		text-align: right;
	}

	td {
		height: 1.85rem;
		padding: 0 0.55rem;
		background: var(--paper-low);
		line-height: 1.35;
	}

	tr td:first-child {
		border-radius: 0.6rem 0 0 0.6rem;
	}

	tr td:last-child {
		border-radius: 0 0.6rem 0.6rem 0;
	}

	td.rank {
		padding: 0 0 0 0.35rem;
	}

	/* The first three have a medal. */
	.rank b {
		display: grid;
		place-items: center;
		width: 1.5rem;
		height: 1.5rem;
		border: 2px solid transparent;
		border-radius: 50%;
		font-size: 0.92em;
		font-weight: 700;
		line-height: 1;
	}

	tr:nth-child(-n + 3) .rank b {
		border-color: var(--ink);
		background: var(--gold);
	}

	tr:nth-child(2) .rank b {
		background: #d5deec;
	}

	tr:nth-child(3) .rank b {
		background: #eda765;
	}

	th:nth-child(1) {
		width: 2.2rem;
	}

	th:nth-child(2) {
		width: 1.8rem;
	}

	th:nth-child(4),
	th:nth-child(5) {
		width: 6.9rem;
	}

	th:nth-child(3),
	td.name {
		overflow: hidden;
		text-align: left;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	td.face {
		padding: 0 0 0 0.3rem;
		font-size: 0.98rem;
	}

	.human td {
		background: #ffe594;
	}

	.human td.name {
		font-weight: 700;
	}

	td.fastest {
		color: #6f27c4;
		font-weight: 700;
	}

	.buttons {
		display: flex;
		justify-content: center;
		gap: 0.65rem;
	}

	.buttons button {
		min-height: 2.55rem;
	}

	.buttons .primary {
		font-size: 1.05rem;
	}

	@media (hover: none) and (pointer: coarse) {
		table {
			width: min(33rem, calc(100vw - 3.6rem));
			border-spacing: 0 0.08rem;
			font-size: 0.8rem;
		}

		th {
			padding: 0 0.35rem;
			font-size: 0.72rem;
		}

		td {
			height: 1.15rem;
			padding: 0 0.35rem;
			line-height: 1.25;
		}

		.rank b {
			width: 1.1rem;
			height: 1.1rem;
			border-width: 1.5px;
		}

		td.face {
			font-size: 0.72rem;
		}

		th:nth-child(1) {
			width: 1.5rem;
		}

		th:nth-child(2) {
			width: 1.4rem;
		}

		th:nth-child(4),
		th:nth-child(5) {
			width: 4.8rem;
		}

		/* Always in reach, however many cars there are above. */
		.buttons {
			position: sticky;
			bottom: -0.35rem;
			margin-bottom: -0.35rem;
			padding: 0.35rem 0;
			background: var(--paper);
			gap: 0.35rem;
		}

		.buttons button {
			min-height: 2.1rem;
			padding: 0.3rem 0.55rem;
			font-size: 0.85rem;
		}

		.buttons .primary {
			font-size: 0.92rem;
		}
	}
</style>
