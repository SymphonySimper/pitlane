<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { ITEM_NAMES } from '#lib/sim/items.ts';
	import { Phase, formatTime } from '#lib/sim/race.ts';
	import Digits from './Digits.svelte';
	import Face from './Face.svelte';
	import ItemIcon from './ItemIcon.svelte';
	import MiniMap from './MiniMap.svelte';
	import Nearby from './Nearby.svelte';
	import TouchControls from './TouchControls.svelte';
	import { tap } from './tap.ts';

	const itemTap = tap(() => app.useItem());

	/** The strip of road under the speed. The revs fill it, and its end is the red line. */
	const STRIP = 'M-150 8C-80 14-40-4 14-4S110 2 160-34';
	const RED = 0.86;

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
	<Nearby />
	<ol class="tower outlined" aria-label="Running order">
		<!-- Keyed by place: an overtake changes what the rows say, not where they are. -->
		{#each rows as row, k (k)}
			<li class:player={row.player}>
				<b><Digits value={app.tower.indexOf(row) + 1} pad={2} /></b>
				<Face team={row.team} />
				<span>{row.name}</span>
				<small><Digits value={row.gap} /></small>
			</li>
		{/each}
	</ol>

	<div class="corner">
		<!-- It draws one race's track and cars: a race again needs a new one. -->
		{#key app.raceId}<MiniMap />{/key}
		<div class="times outlined">
			<span class="now"><Digits value={formatTime(hud.current)} /></span>
			<strong>
				{#if hud.finished}Finished{:else}Lap <Digits
						value="{hud.lap}/{hud.laps}"
						pad={String(hud.laps).length * 2 + 1}
					/>{/if}
			</strong>
			<span>Best</span>
			<!-- As many dashes as a lap time has digits, so it takes the same room. -->
			<b><Digits value={hud.best < 0 ? '-:--.---' : formatTime(hud.best)} /></b>
		</div>
	</div>
{/if}

<div class="dash">
	<svg viewBox="-186 -150 376 194" aria-hidden="true" fill="none" stroke-linecap="round">
		<path
			d={STRIP}
			transform="translate(0 22)"
			stroke="#0b1226"
			stroke-opacity="0.25"
			stroke-width="26"
		/>
		<path d={STRIP} transform="translate(0 11)" stroke="#1a2138" stroke-width="25" />
		<path d={STRIP} transform="translate(0 5.5)" stroke="#1a2138" stroke-width="25" />
		<path d={STRIP} transform="translate(0 7)" stroke="#33406a" stroke-width="20" />
		<path d={STRIP} stroke="#1a2138" stroke-width="25" />
		<path d={STRIP} stroke="#fff" stroke-width="20.5" />
		<path
			d={STRIP}
			stroke="#f07ab4"
			stroke-width="20.5"
			stroke-dasharray="13"
			stroke-linecap="butt"
		/>
		<path d={STRIP} stroke="#1a2138" stroke-width="15.6" />
		<path d={STRIP} stroke="#f7f8fb" stroke-width="13" />
		<g stroke-width="13">
			<path
				d={STRIP}
				pathLength="1"
				stroke="#f6a5a9"
				stroke-dasharray="{1 - RED} 1"
				stroke-dashoffset={-RED}
				stroke-linecap="butt"
			/>
			<path
				d={STRIP}
				pathLength="1"
				stroke="#ffcf33"
				stroke-dasharray="{Math.min(hud.revs, RED)} 2"
				stroke-linecap="butt"
			/>
			<path
				d={STRIP}
				pathLength="1"
				stroke="#ee3b42"
				stroke-dasharray="{Math.max(hud.revs - RED, 0)} 2"
				stroke-dashoffset={-RED}
				stroke-linecap="butt"
			/>
		</g>
		<circle cx="-148" cy="4" r="31" fill="#1a2138" />
		<circle cx="-148" r="27" fill="#f0a51c" stroke="#1a2138" stroke-width="6" />
		<circle cx="-150" cy="-3" r="23.5" fill="#ffcf33" />
	</svg>
	<span class="gear">{hud.gear}</span>
	<span class="speed outlined"><Digits value={hud.speed} pad={3} /></span>
	<small class="outlined">km/h</small>
</div>

<!-- The powerup in hand. Always the same size, whatever it says, and only there in a race with powerups. -->
{#if hud.items}
	<button
		class="item"
		type="button"
		data-item={hud.item}
		disabled={hud.item === 0}
		aria-label="Use {hud.item ? ITEM_NAMES[hud.item] : 'item'}"
		{...itemTap}
	>
		<span class="icon"><ItemIcon item={hud.item} /></span>
		<kbd>E</kbd>
		<strong>{hud.item ? ITEM_NAMES[hud.item] : 'No item'}</strong>
	</button>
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
	.corner,
	.dash {
		position: fixed;
		pointer-events: none;
	}

	.tower {
		--edge: 3.4px;
		top: 1.9rem;
		left: var(--hud-left);
		width: 15.5rem;
		font-size: 1.1rem;
		font-weight: 600;
	}

	.tower li {
		display: grid;
		grid-template-columns: 1.3em 1.35em minmax(0, 1fr) 4em;
		align-items: center;
		gap: 0.35em;
		height: 1.53em;
		line-height: 1.53;
	}

	.tower b {
		font-weight: 700;
		text-align: right;
	}

	.tower span {
		/* Room for the edge of the letters, which is cut off with the rest. */
		margin: 0 -0.15em;
		padding: 0 0.15em;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.tower small {
		font-size: 0.92em;
		text-align: right;
		white-space: nowrap;
	}

	.tower .player {
		color: var(--gold);
		font-weight: 700;
	}

	.corner {
		top: 0.5rem;
		right: var(--hud-right);
		display: grid;
		justify-items: end;
	}

	.times {
		--edge: 3.4px;
		display: grid;
		grid-template-columns: 4.9em auto 4.3em;
		justify-content: end;
		gap: 0 0.4em;
		font-size: 1.05rem;
		font-weight: 600;
		line-height: 1.4;
		white-space: nowrap;
	}

	.times .now {
		--edge: 5px;
		grid-column: 1 / -1;
		font-size: 2.4rem;
		font-weight: 700;
		line-height: 1.12;
		text-align: right;
	}

	.times strong {
		text-align: right;
		color: var(--gold);
		font-weight: 700;
	}

	.times b {
		text-align: right;
		font-weight: 700;
	}

	/* Sized by its own font: the strip is 376 units wide and the speed 112 high. */
	.dash {
		left: 50%;
		bottom: 1rem;
		translate: -50%;
		width: 3.357em;
		height: 1.732em;
		font-size: 2.5rem;
		font-weight: 700;
		line-height: 1;
	}

	.dash svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}

	.gear {
		position: absolute;
		left: 0;
		bottom: 0.395em;
		width: 1.545em;
		color: #1a2138;
		font-size: 0.44em;
		text-align: center;
	}

	.speed {
		--edge: 5px;
		position: absolute;
		right: 1.036em;
		bottom: 0.55em;
	}

	.dash small {
		--edge: 3.4px;
		position: absolute;
		left: 5.93em;
		bottom: 1.6em;
		font-size: 0.41em;
		font-weight: 600;
	}

	.item {
		position: fixed;
		right: var(--hud-right);
		bottom: 1.2rem;
		display: grid;
		grid-template: 1.9rem 1.4rem / 4.6rem 4.2rem;
		align-items: center;
		column-gap: 0.4rem;
		padding: 0;
		border: 0;
		background: none;
		box-shadow: none;
		filter: drop-shadow(0 2px 1.5px rgb(11 18 38 / 0.6));
		text-align: left;
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
	}

	.item:hover,
	.item:active {
		background: none;
		box-shadow: none;
		transform: none;
	}

	.item:disabled {
		opacity: 0.8;
		filter: drop-shadow(0 2px 1.5px rgb(11 18 38 / 0.6));
	}

	.item .icon {
		grid-row: 1 / -1;
		width: 4.6rem;
		height: 4.6rem;
		margin-block: -0.65rem;
	}

	.item:active:not(:disabled) .icon {
		transform: scale(0.92);
	}

	.item strong {
		color: #fff;
		font-size: 1.06rem;
		font-weight: 700;
		line-height: 1.2;
		white-space: nowrap;
	}

	.item kbd {
		display: grid;
		place-items: center;
		width: 1.45rem;
		height: 1.45rem;
		border-radius: 0.5rem;
		background: #fff;
		box-shadow: 0 4px 0 #b9c3d6;
		color: #1a2138;
		font: inherit;
		font-size: 0.9rem;
		font-weight: 700;
		line-height: 1;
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
			font-size: 0.9rem;
		}
	}

	/* Phone landscape: the same corners, smaller, with the bottom ones left to the thumbs. */
	@media (hover: none) and (pointer: coarse) {
		.tower {
			--edge: 3px;
			top: calc(0.75rem + env(safe-area-inset-top));
			width: 11.6rem;
			font-size: 0.875rem;
		}

		.tower li {
			height: 1.36em;
			line-height: 1.36;
		}

		.corner {
			top: calc(0.35rem + env(safe-area-inset-top));
		}

		.times {
			--edge: 3px;
			gap: 0 0.35em;
			font-size: 0.8125rem;
			line-height: 1.3;
		}

		.times .now {
			--edge: 3.8px;
			font-size: 1.5rem;
			line-height: 1.1;
		}

		.dash {
			bottom: calc(0.4rem + env(safe-area-inset-bottom));
			font-size: 1.75rem;
		}

		.speed {
			--edge: 3.8px;
		}

		.dash small {
			--edge: 3px;
			left: 5.06em;
			bottom: 1.36em;
			font-size: 0.48em;
		}

		/* The whole of it is the button, centred over Gas. */
		.item {
			right: calc(var(--hud-right) - 0.55rem);
			bottom: calc(5.85rem + env(safe-area-inset-bottom));
			grid-template: 3.6rem 1.3rem / 5rem;
			justify-items: center;
			align-content: center;
			height: 5.5rem;
		}

		.item .icon {
			grid-row: auto;
			width: 3.6rem;
			height: 3.6rem;
			margin: 0;
		}

		.item strong {
			font-size: 0.94rem;
		}

		.item kbd {
			display: none;
		}

		.lights {
			top: calc(3.6rem + env(safe-area-inset-top));
			gap: 0.42rem;
			padding: 0.4rem 0.65rem;
		}

		.lights i {
			width: 1.5rem;
			height: 1.5rem;
		}

		.message {
			top: 28%;
			font-size: clamp(1.5rem, 7vmin, 2.4rem);
		}

		.status {
			bottom: calc(5.6rem + env(safe-area-inset-bottom));
			font-size: 0.95rem;
		}
	}
</style>
