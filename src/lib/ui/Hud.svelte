<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { teamColor } from '#lib/sim/config.ts';
	import { ITEM_NAMES } from '#lib/sim/items.ts';
	import { Phase, formatTime } from '#lib/sim/race.ts';
	import Digits from './Digits.svelte';
	import ItemIcon from './ItemIcon.svelte';
	import MiniMap from './MiniMap.svelte';
	import TouchControls from './TouchControls.svelte';
	import { tap } from './tap.ts';

	const itemTap = tap(() => app.useItem());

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
		<span class="row-label">Last</span><span class="row-value">
			<Digits value={formatTime(hud.last)} />
		</span>
		<span class="row-label">Best</span><span class="row-value">
			<Digits value={formatTime(hud.best)} />
		</span>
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
			{...itemTap}
		>
			<kbd>E</kbd>
			<span class="tap" aria-hidden="true">Use</span>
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

{#if !app.paused && app.results === null}
	<TouchControls driving={!hud.spectating} />
{/if}

<style>
	.tower,
	.times,
	.dash,
	.item {
		position: fixed;
		padding: 0.55rem 0.72rem;
		border-radius: 0.95rem;
		border: 1px solid var(--panel-edge);
		background: linear-gradient(180deg, rgb(27 34 55 / 0.88), rgb(13 18 31 / 0.84));
		box-shadow:
			0 8px 22px rgb(3 6 14 / 0.28),
			inset 0 1px 0 rgb(255 255 255 / 0.08);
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
		color: var(--soft);
		font-weight: 600;
		text-align: right;
	}

	.tower li:first-child b {
		color: var(--gold);
	}

	.tower i {
		height: 1rem;
		border-radius: 0.24rem;
		box-shadow: 0 0 0 1px rgb(255 255 255 / 0.16);
	}

	.tower span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.tower small {
		color: var(--soft);
		font-size: 0.88rem;
		text-align: right;
		white-space: nowrap;
	}

	.tower .player {
		color: var(--gold);
	}

	.tower .player span {
		font-weight: 600;
	}

	.times {
		top: 1rem;
		right: 1rem;
		display: grid;
		grid-template-columns: auto 1fr;
		width: 11rem;
		gap: 0 0.8rem;
	}

	.times strong {
		grid-column: 1 / -1;
		color: var(--soft);
		font-size: 0.98rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		line-height: 1.35;
		text-transform: uppercase;
	}

	.times .now {
		grid-column: 1 / -1;
		color: var(--ink);
		font-size: 1.65rem;
		font-weight: 600;
		line-height: 1.25;
	}

	.times .row-label {
		color: var(--muted);
		font-size: 0.82rem;
		line-height: 1.45;
	}

	.times .row-value {
		font-size: 0.9rem;
		line-height: 1.45;
		text-align: right;
	}

	.dash {
		right: 1rem;
		bottom: 1rem;
		display: grid;
		grid-template-columns: 2.6rem 1fr;
		align-items: baseline;
		gap: 0 0.85rem;
		width: 14rem;
		font-weight: 600;
	}

	.gear {
		font-size: 3.2rem;
		line-height: 1;
		color: var(--gold);
		text-shadow: 0 2px 0 rgb(0 0 0 / 0.25);
	}

	.speed {
		font-size: 2.85rem;
		line-height: 1;
		text-align: right;
	}

	.speed small {
		margin-left: 0.3rem;
		font-size: 0.95rem;
		color: var(--soft);
		letter-spacing: 0.02em;
	}

	.revs {
		grid-column: 1 / -1;
		height: 0.62rem;
		margin-top: 0.5rem;
		border-radius: 999px;
		background: rgb(0 0 0 / 0.28);
		box-shadow: inset 0 1px 2px rgb(0 0 0 / 0.3);
		overflow: hidden;
	}

	.revs i {
		display: block;
		height: 100%;
		border-radius: 999px;
		transform-origin: left;
		background: linear-gradient(90deg, #2fbf4a, #ffcc1a 60%, var(--red));
	}

	.item {
		right: 1rem;
		bottom: 7.3rem; /* clears the dash, whose height never changes */
		display: grid;
		grid-template-columns: 2.5rem minmax(0, 1fr) 2.2rem;
		align-items: center;
		gap: 0.6rem;
		width: 14.5rem;
		height: 4.25rem;
		pointer-events: none;
	}

	.item .icon {
		width: 2.5rem;
		height: 2.5rem;
		padding: 0.3rem;
		border-radius: 0.7rem;
		background: rgb(255 255 255 / 0.08);
		box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.08);
		color: #8f98ad;
	}

	.item .what {
		display: grid;
		gap: 0.05rem;
		min-width: 0;
	}

	.item strong {
		font-size: 1.16rem;
		font-weight: 600;
		line-height: 1.15;
		color: var(--soft);
	}

	.item small {
		overflow: hidden;
		font-size: 0.76rem;
		line-height: 1.2;
		color: var(--soft);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.item.held {
		border-color: rgb(255 216 77 / 0.42);
		box-shadow:
			0 8px 22px rgb(3 6 14 / 0.28),
			inset 0 0 0 1px rgb(255 216 77 / 0.26),
			0 0 20px rgb(255 216 77 / 0.12);
	}

	.item.held strong {
		color: var(--ink);
	}

	.item.held .icon {
		background: rgb(255 255 255 / 0.15);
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
		border-radius: 0.65rem;
		pointer-events: auto;
	}

	.item kbd {
		padding: 0.12rem 0.34rem;
		border: 1px solid rgb(255 255 255 / 0.14);
		border-radius: 0.38rem;
		background: rgb(0 0 0 / 0.24);
		box-shadow: inset 0 -2px 0 rgb(0 0 0 / 0.22);
		font: inherit;
		font-size: 0.86rem;
		font-weight: 700;
		line-height: 1.15;
	}

	.item .tap {
		display: none;
		font-size: 0.74rem;
		font-weight: 700;
		letter-spacing: 0.02em;
		text-transform: uppercase;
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
		padding: 0.75rem 0.95rem;
		border: 1px solid rgb(255 255 255 / 0.12);
		border-radius: 3rem;
		background: linear-gradient(180deg, #1d243a, #111624);
		box-shadow:
			0 12px 30px rgb(0 0 0 / 0.35),
			inset 0 1px 0 rgb(255 255 255 / 0.1);
	}

	.lights i {
		width: 3.1rem;
		height: 3.1rem;
		border-radius: 50%;
		background: #343a4c;
		box-shadow: inset 0 2px 4px rgb(0 0 0 / 0.35);
	}

	.lights .on {
		background: radial-gradient(circle at 36% 30%, #ff8a7e, #ff2a1f 58%, #b8130b);
		box-shadow:
			0 0 18px rgb(255 42 31 / 0.55),
			inset 0 2px 4px rgb(255 255 255 / 0.2);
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
			0 0 14px rgb(20 24 38 / 0.72);
	}

	.message {
		top: 24%;
		padding-inline: 1rem;
		font-size: clamp(2rem, 6vh, 3.2rem);
		font-weight: 700;
		letter-spacing: -0.01em;
		animation: pop 260ms cubic-bezier(0.2, 1.8, 0.4, 1);
	}

	.status {
		bottom: 7rem;
		font-size: 1.35rem;
		font-weight: 600;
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

	/* Phone landscape: compact corner panels, leaving the thumbs free. */
	@media (hover: none) and (pointer: coarse) {
		.tower,
		.times,
		.dash,
		.item {
			padding: 0.32rem 0.45rem;
			border-radius: 0.75rem;
		}

		.tower {
			top: calc(0.4rem + env(safe-area-inset-top));
			left: calc(0.5rem + env(safe-area-inset-left));
			width: 11.7rem;
			font-size: 0.67rem;
		}

		.tower li {
			grid-template-columns: 1.05rem 0.3rem minmax(0, 1fr) 3rem;
			gap: 0.3rem;
			line-height: 1.28;
		}

		.tower i {
			height: 0.72rem;
			border-radius: 0.18rem;
		}

		.tower small {
			font-size: 0.61rem;
		}

		.times {
			top: calc(0.4rem + env(safe-area-inset-top));
			right: calc(0.5rem + env(safe-area-inset-right));
			width: 8.4rem;
			gap: 0 0.45rem;
		}

		.times strong {
			font-size: 0.76rem;
			line-height: 1.3;
		}

		.times .now {
			font-size: 1.12rem;
			line-height: 1.2;
		}

		.times .row-label {
			font-size: 0.62rem;
			line-height: 1.35;
		}

		.times .row-value {
			font-size: 0.68rem;
			line-height: 1.35;
		}

		.dash {
			left: 50%;
			right: auto;
			translate: -50%;
			bottom: calc(0.45rem + env(safe-area-inset-bottom));
			width: 8.8rem;
			gap: 0 0.42rem;
			grid-template-columns: 1.55rem 1fr;
		}

		.gear {
			font-size: 1.75rem;
		}

		.speed {
			font-size: 1.7rem;
		}

		.speed small {
			margin-left: 0.18rem;
			font-size: 0.6rem;
		}

		.revs {
			height: 0.36rem;
			margin-top: 0.28rem;
		}

		.item {
			top: calc(6.2rem + env(safe-area-inset-top));
			right: calc(0.5rem + env(safe-area-inset-right));
			bottom: auto;
			grid-template-columns: 1.9rem minmax(0, 1fr) 2.4rem;
			gap: 0.4rem;
			width: 10.5rem;
			height: 3.05rem;
		}

		.item .icon {
			width: 1.9rem;
			height: 1.9rem;
			padding: 0.24rem;
			border-radius: 0.55rem;
		}

		.item strong {
			font-size: 0.9rem;
		}

		.item small {
			font-size: 0.61rem;
		}

		.item button {
			position: absolute;
			inset: 0;
			display: block;
			width: auto;
			height: auto;
			padding: 0;
			border: 0;
			border-radius: inherit;
			background: transparent;
			box-shadow: none;
		}

		.item button:hover,
		.item button:active {
			background: transparent;
			box-shadow: none;
			filter: none;
			transform: none;
		}

		.item kbd {
			display: none;
		}

		.item .tap {
			position: absolute;
			top: 50%;
			right: 0.8rem;
			display: block;
			translate: 0 -50%;
		}

		.lights {
			top: 44%;
			gap: 0.42rem;
			padding: 0.4rem 0.65rem;
		}

		.lights i {
			width: 1.5rem;
			height: 1.5rem;
		}

		.message {
			top: 44%;
			font-size: clamp(1.5rem, 7vmin, 2.4rem);
		}

		.status {
			bottom: calc(5.6rem + env(safe-area-inset-bottom));
			font-size: 0.95rem;
		}
	}
</style>
