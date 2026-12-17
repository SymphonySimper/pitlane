# Agent notes

Cartoon racer for the browser: three.js for the game, SvelteKit 3 for the UI, a Node WebSocket server for
online races. Read `README.md` for how it plays and how the code is laid out.

- Use the `just` recipes, which enter the flake's dev shell. Run `just check` before committing, and
  `just e2e` after touching the server, the protocol or the race flow.
- Write commits in the Linux kernel's style: `area: summary`, then a blank line and a body.
  - The area is the part touched: `sim`, `server`, `game`, `ui`, `e2e`, `tools`, `build`, `ci`, `deploy` or
    `docs`; two at most (`server, sim: …`).
  - The summary is imperative ("add", not "added"), starts in lower case, has no full stop and keeps the
    whole line within 72 characters.
  - The body is wrapped at 72 characters and says why, not only what. Trailers such as `Co-Authored-By` go
    last. Agents never add `Signed-off-by`: only a person can sign off.
  - One logical change per commit, and `just check` passes on each.
- Pushing to `release` deploys to the public site. Only do it when asked, with `just release`.
- `src/lib/sim/` runs in the browser and in Node: no DOM, no three.js, no Svelte. Node runs the TypeScript
  directly, so write erasable syntax only (no enums, no parameter properties) and import with `.ts`
  extensions.
- The sim ticks at a fixed 120 Hz and the renderer interpolates between ticks. Give anything springy the
  fixed tick, never the frame time.
- Each player simulates their own car. The server (peer 1) runs the bots, times the race and decides when it
  is over. Everything a client sends is untrusted: check it in `server/room.ts` or `protocol.ts`.
- Powerups work the same way: each machine decides what its own cars pick up and what hits them (boxes and
  puddles are local, effects ride in snapshots as bits in `Car.snapshot`). Only using an item is announced
  (`item` message, checked by `Race.checkItem` on the host, relayed by the room). Bots run on the server, so
  their uses come from there. Rules and odds are in `sim/items.ts`, effect numbers in `sim/physics.ts`; hits
  stay cheap (a slide, never a spin) and a race with powerups off must stay exactly as it was.
- Rooms live in the server's memory only, and know nothing of each other. A code opens its room if nobody is
  in it yet, so links survive a restart. Keep it that way: there is no database.
- Layout shifts are never allowed, not even by a pixel. Nothing may move or resize because something else
  changed: reserve the space for every state, disable buttons rather than removing them, open extra options
  in a `Dialog`, keep `scrollbar-gutter: stable` on anything that can scroll, and show changing numbers with
  `ui/Digits.svelte` (the font has no tabular figures). Run `just layout` after touching `ui/`.
- The handling is arcade, like Trackmania: steering sets the turn rate directly, grip always wins and the car
  can't spin. Braking in a corner starts a drift, and letting go of the throttle tightens the line a
  little (less than a drift does, so drifting stays worth it). The numbers are in `sim/physics.ts`; the tests drive it with
  a clumsy keyboard player, so keep those passing.
- The cars are lively but not wobbly: one small bounce, then settled.
- It must run smoothly on weak laptops. Cars are instanced (one draw per part), scenery is instanced per
  500 m chunk, nothing is allocated per frame in the hot loops. Make
  instanced meshes with `instances()` and `shared(material, true)` in `game/materials.ts`: one material drawn
  in two ways makes three.js look its shader up again for every mesh. Check `just perf` before and after.
- three.js is loaded lazily, after the menu shows. Keep it out of `app.svelte.ts` and `ui/` (type imports
  are fine).
- The look is cartoon: two-tone toon shading, small painted textures, calm colours rather than neon. Tracks
  are playful places, not real circuits. Look at `just shots` after any visual change.
- Everything in `static/` is generated. Edit `tools/`, then run `just models`, `just textures` or
  `just sfx`. A new track is an entry in `tools/baku/tracks.js`, its id in `sim/config.ts` and maybe a biome
  in `game/biomes.ts`. The item boxes are `tools/baku/items.js` (`"only": "items"` rebuilds just them).
- GLSL `smoothstep(edge0, edge1, x)` needs `edge0 < edge1`; the other way round is undefined and some
  drivers draw nothing.
- Never play audio in test runs: start Chromium with `--mute-audio` or open the page with `?mute`. Keep
  sounds quiet (volume starts at 35%).
- `?stats` shows the frame rate and exposes the app as `globalThis.pitlane`, which the e2e scripts use.
- Gotcha: headless Chromium without a GPU falls back to software rendering. `e2e/browser.ts` has the flags
  that use the real one.
