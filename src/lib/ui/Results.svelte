<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { teamColor } from '#lib/sim/config.ts';
	import { formatTime, type ResultRow } from '#lib/sim/race.ts';
	import Digits from './Digits.svelte';
	import Dialog from './Dialog.svelte';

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
					<td class="rank">{k + 1}</td>
					<td><i style:background={teamColor(r.team)}></i></td>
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
		padding: 0 0.55rem 0.15rem;
		font-size: 0.72rem;
		font-weight: 600;
		letter-spacing: 0.07em;
		text-transform: uppercase;
		color: var(--muted);
	}

	th,
	td {
		text-align: right;
	}

	td {
		padding: 0.22rem 0.55rem;
		background: rgb(255 255 255 / 0.035);
		line-height: 1.35;
	}

	tr:nth-child(even) td {
		background: rgb(255 255 255 / 0.06);
	}

	tr td:first-child {
		border-radius: 0.5rem 0 0 0.5rem;
	}

	tr td:last-child {
		border-radius: 0 0.5rem 0.5rem 0;
	}

	.rank {
		color: var(--soft);
		font-weight: 600;
	}

	tr:nth-child(1) .rank {
		color: var(--gold);
	}

	tr:nth-child(2) .rank {
		color: #d9e0f0;
	}

	tr:nth-child(3) .rank {
		color: #e8ac78;
	}

	th:nth-child(1) {
		width: 2.3rem;
	}

	th:nth-child(2) {
		width: 1.5rem;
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

	td i {
		display: block;
		width: 0.45rem;
		height: 1.05rem;
		border-radius: 0.2rem;
		box-shadow: 0 0 0 1px rgb(255 255 255 / 0.15);
	}

	.human td.name {
		color: var(--gold);
		font-weight: 600;
	}

	.fastest {
		color: #d79bff;
		font-weight: 600;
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
			font-size: 0.72rem;
		}

		th {
			padding: 0 0.35rem 0.05rem;
			font-size: 0.64rem;
		}

		td {
			padding: 0.08rem 0.35rem;
			line-height: 1.25;
		}

		th:nth-child(1) {
			width: 1.6rem;
		}

		th:nth-child(2) {
			width: 1rem;
		}

		th:nth-child(4),
		th:nth-child(5) {
			width: 4.8rem;
		}

		td i {
			height: 0.72rem;
		}

		.buttons {
			gap: 0.35rem;
		}

		.buttons button {
			min-height: 2.1rem;
			padding: 0.3rem 0.55rem;
			font-size: 0.76rem;
		}

		.buttons .primary {
			font-size: 0.82rem;
		}
	}
</style>
