<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { teamColor } from '#lib/sim/config.ts';
	import { ITEM_NAMES } from '#lib/sim/items.ts';
	import { Phase, formatTime } from '#lib/sim/race.ts';
	import Digits from './Digits.svelte';
	import ItemIcon from './ItemIcon.svelte';
	import MiniMap from './MiniMap.svelte';

	/** One line on what each powerup does, under its name in the slot. */
	const HINTS: Record<number, string> = {
		1: 'A burst of speed',
		2: 'Drop behind you',
		3: 'Blocks one hit',
		4: 'Hop over trouble',
		5: 'Big and mighty',
		6: 'Honk cars aside',
		7: 'Hook the car ahead'
	};

	const hud = $derived(app.hud);
	/** The results list says it all, and better. */
	const tidy = $derived(app.results !== null);
	/** The short list is always four rows, so it never changes height: the top three and you, or the top four. */
	const rows = $derived.by(() => {
		if (app.timing) return app.tower;
		const k = app.tower.findIndex((r) => r.followed);
		return app.tower.filter((_, i) => i < 3 || i === Math.max(k, 3));
	});
</script>

{#if !tidy}
	<ol class="tower" aria-label="Running order">
		<!-- Keyed by place: an overtake changes what the rows say, not where they are. -->
		{#each rows as row, k (k)}
			<li class:player={row.player}>
				<b><Digits value={app.tower.indexOf(row) + 1} pad={2} /></b>
				<i style:background={teamColor(row.team)}></i>
				<span>{row.name}</span>
				<small><Digits value={row.gap} /></small>
			</li>
		{/each}
	</ol>

	<div class="times">
		<strong>
			{#if hud.finished}Finished{:else}Lap <Digits value="{hud.lap}/{hud.laps}" />{/if}
		</strong>
		<span class="now"><Digits value={formatTime(hud.current)} /></span>
		<span>Last</span><span><Digits value={formatTime(hud.last)} /></span>
		<span>Best</span><span><Digits value={formatTime(hud.best)} /></span>
	</div>

	<MiniMap />
{/if}

<div class="dash">
	<span class="gear">{hud.gear}</span>
	<span class="speed"><Digits value={hud.speed} pad={3} /><small>km/h</small></span>
	<span class="revs"><i style:transform="scaleX({hud.revs})"></i></span>
</div>

<!-- The powerup in hand. Always the same size, whatever it says, and only there in a race with powerups. -->
{#if hud.items}
	<div class="item" class:held={hud.item !== 0} data-item={hud.item}>
		<span class="icon"><ItemIcon item={hud.item} /></span>
		<span class="what">
			<strong>{hud.item ? ITEM_NAMES[hud.item] : 'No item'}</strong>
			<small>{hud.item ? HINTS[hud.item] : 'Drive into a box'}</small>
		</span>
		<button
			type="button"
			disabled={hud.item === 0}
			aria-label="Use {hud.item ? ITEM_NAMES[hud.item] : 'item'}"
			onclick={() => app.useItem()}
		>
			<kbd>E</kbd>
		</button>
	</div>
{/if}

{#if hud.phase === Phase.LIGHTS}
	<div class="lights" aria-hidden="true">
		{#each { length: 5 }, k}<i class:on={k < hud.lights}></i>{/each}
	</div>
{/if}

{#if app.message.text && !tidy}
	{#key app.message.id}
		<p class="message" role="status">{app.message.text}</p>
	{/key}
{/if}

{#if hud.phase === Phase.LOADING}
	<p class="status">Waiting for drivers…</p>
{:else if hud.spectating && hud.phase !== Phase.OVER}
	<p class="status">Watching {hud.spectating}</p>
{/if}

<style>
	.tower,
	.times,
	.dash,
	.item {
		position: fixed;
		padding: 0.6rem 0.8rem;
		border-radius: 1rem;
		background: var(--panel);
		pointer-events: none;
	}

	.tower {
		top: 1rem;
		left: 1rem;
		width: 15.5rem;
	}

	.tower li {
		display: grid;
		grid-template-columns: 1.4rem 0.4rem minmax(0, 1fr) 4.2rem;
		align-items: center;
		gap: 0.5rem;
		line-height: 1.6;
	}

	.tower b {
		text-align: right;
		font-weight: 600;
	}

	.tower i {
		height: 1.1rem;
		border-radius: 0.2rem;
	}

	.tower span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.tower small {
		color: var(--soft);
		font-size: 0.9rem;
		text-align: right;
		white-space: nowrap;
	}

	.tower .player {
		color: var(--gold);
	}

	.times {
		top: 1rem;
		right: 1rem;
		display: grid;
		grid-template-columns: auto 1fr;
		width: 11rem;
		gap: 0 1rem;
	}

	.times strong {
		grid-column: 1 / -1;
		font-size: 1.7rem;
		font-weight: 600;
	}

	.times .now {
		grid-column: 1 / -1;
		font-size: 1.3rem;
	}

	.times span:nth-child(odd) {
		color: var(--soft);
	}

	.times span:nth-child(even) {
		text-align: right;
	}

	.times .now:nth-child(even) {
		text-align: left;
	}

	.dash {
		right: 1rem;
		bottom: 1rem;
		display: grid;
		grid-template-columns: 2.6rem 1fr;
		align-items: baseline;
		gap: 0 1rem;
		width: 14rem;
		font-weight: 600;
	}

	.gear {
		font-size: 3.4rem;
		line-height: 1;
		color: var(--gold);
	}

	.speed {
		font-size: 3rem;
		line-height: 1;
		text-align: right;
	}

	.speed small {
		margin-left: 0.35rem;
		font-size: 1rem;
		color: var(--soft);
	}

	.revs {
		grid-column: 1 / -1;
		height: 0.7rem;
		margin-top: 0.5rem;
		border-radius: 0.35rem;
		background: var(--field);
		overflow: hidden;
	}

	.revs i {
		display: block;
		height: 100%;
		transform-origin: left;
		background: linear-gradient(90deg, #2fbf4a, #ffcc1a 60%, var(--red));
	}

	.item {
		right: 1rem;
		bottom: 7.4rem; /* clears the dash, whose height never changes */
		display: grid;
		grid-template-columns: 2.5rem minmax(0, 1fr) 2.2rem;
		align-items: center;
		gap: 0.6rem;
		width: 14.5rem;
		height: 4.3rem;
		pointer-events: none;
	}

	.item .icon {
		width: 2.5rem;
		height: 2.5rem;
		padding: 0.3rem;
		border-radius: 0.7rem;
		background: var(--field);
		color: #8f98ad;
	}

	.item .what {
		display: grid;
		gap: 0.05rem;
		min-width: 0;
	}

	.item strong {
		font-size: 1.2rem;
		font-weight: 600;
		line-height: 1.15;
		color: var(--soft);
	}

	.item small {
		overflow: hidden;
		font-size: 0.78rem;
		line-height: 1.2;
		color: var(--soft);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.item.held {
		box-shadow: inset 0 0 0 2px rgb(255 216 77 / 0.7);
	}

	.item.held strong {
		color: var(--ink);
	}

	.item.held .icon {
		background: rgb(255 255 255 / 0.16);
		color: var(--ink);
	}

	.item[data-item='1'] .icon {
		color: #ffb02e;
	}

	.item[data-item='2'] .icon {
		color: #6cc6ff;
	}

	.item[data-item='3'] .icon {
		color: #9fe8ff;
	}

	.item[data-item='4'] .icon {
		color: #7ee081;
	}

	.item[data-item='5'] .icon {
		color: #c79bff;
	}

	.item[data-item='6'] .icon {
		color: #ff7a6e;
	}

	.item[data-item='7'] .icon {
		color: #ff8fb3;
	}

	.item button {
		display: grid;
		place-items: center;
		width: 2.2rem;
		height: 2.2rem;
		padding: 0;
		pointer-events: auto;
	}

	.item kbd {
		font: inherit;
		font-weight: 700;
	}

	.item button:disabled {
		opacity: 0.35;
	}

	.lights {
		position: fixed;
		top: 4rem;
		left: 50%;
		translate: -50%;
		display: flex;
		gap: 0.8rem;
		padding: 0.8rem 1rem;
		border-radius: 3rem;
		background: #141826;
	}

	.lights i {
		width: 3.2rem;
		height: 3.2rem;
		border-radius: 50%;
		background: #343a4c;
	}

	.lights .on {
		background: #ff2a1f;
	}

	.message,
	.status {
		position: fixed;
		left: 0;
		right: 0;
		text-align: center;
		pointer-events: none;
		text-shadow:
			0 3px 0 #141826,
			0 0 12px rgb(20 24 38 / 0.7);
	}

	.message {
		top: 24%;
		font-size: 3rem;
		font-weight: 700;
		animation: pop 260ms cubic-bezier(0.2, 1.8, 0.4, 1);
	}

	.status {
		bottom: 7rem;
		font-size: 1.5rem;
	}

	@keyframes pop {
		from {
			transform: scale(0.6);
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.message {
			animation: none;
		}
	}

	@media (max-width: 45rem) {
		.tower {
			width: 13rem;
			font-size: 0.85rem;
		}
	}
</style>
