<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { hex, teamColors } from '#lib/sim/config.ts';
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
					<td>{k + 1}</td>
					<td><i style:background={hex(teamColors(r.team)[0])}></i></td>
					<td>{r.name}</td>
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
		width: min(33rem, calc(100vw - 6rem));
		border-spacing: 0 0.2rem;
		font-size: 1.1rem;
	}

	th {
		font-size: 0.9rem;
		font-weight: 500;
		color: var(--soft);
	}

	th,
	td {
		padding: 0 0.6rem;
		text-align: right;
	}

	th:nth-child(1) {
		width: 2.6rem;
	}

	th:nth-child(2) {
		width: 1.7rem;
	}

	th:nth-child(4),
	th:nth-child(5) {
		width: 7.5rem;
	}

	th:nth-child(3),
	td:nth-child(3) {
		overflow: hidden;
		text-align: left;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	td i {
		display: block;
		width: 0.45rem;
		height: 1.2rem;
		border-radius: 0.2rem;
	}

	.human td:nth-child(3) {
		color: var(--gold);
	}

	.fastest {
		color: #d79bff;
	}

	.buttons {
		display: flex;
		justify-content: center;
		gap: 0.75rem;
	}

	p {
		text-align: center;
		color: var(--soft);
	}
</style>
