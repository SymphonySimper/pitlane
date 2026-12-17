# Pitlane

Bouncy cartoon racing you play in the browser with your friends. Up to 12 cars on four tracks, with bots
filling the grid:

| Track                    | Biome                                                          | Length |
| ------------------------ | -------------------------------------------------------------- | ------ |
| Clover Hills (`meadow`)  | Hedges, rolling hills, a lake and hot-air balloons             | 3.4 km |
| Cactus Canyon (`desert`) | Dunes, red mesas, cactus and an oasis                          | 2.4 km |
| Frosty Pass (`snow`)     | Snowbanks, pine forest, snowmen and a frozen lake              | 2.7 km |
| Coconut Cove (`tropic`)  | A palm island in the sea, with a beach, a lagoon and a volcano | 3.1 km |

Play it at **<https://pitlane.p1a.in>** (give it a minute if it was asleep).

Built with three.js (WebGL 2), SvelteKit 3 and a small Node server. The first visit downloads about 1 MB.

## Playing

Open the page, type a name and pick your colours, then:

- **Race the bots**: you against the bots, on the track, laps and number of bots you set.
- **Race friends**: make a private room and send your friends its link, such as `pitlane.p1a.in/?room=KART`,
  or just the four letters. There is also an open lobby that anyone can walk into. The first one in leads:
  they pick the track, laps and bots, and start the race. Anyone who joins during a race is on the grid for
  the next one. Thirty seconds after the race is decided everyone goes back to the lobby, unless the leader
  starts another first.

| Key                           | Action                                                    |
| ----------------------------- | --------------------------------------------------------- |
| W / S, Up / Down, or triggers | Throttle and brake. Hold brake at a standstill to reverse |
| A / D, Left / Right, or stick | Steer                                                     |
| Tap the brake while turning   | Drift: a tighter turn, until you straighten up            |
| Let go of the throttle        | Turn a little tighter, to save a corner taken too fast    |
| C                             | Camera: chase, far chase or cockpit                       |
| R                             | Back on track                                             |
| Tab                           | Full or short timing list                                 |
| Esc                           | Pause menu                                                |
| M                             | Mute                                                      |
| F                             | Full screen                                               |

It needs a keyboard or a gamepad. The render scale drops by itself on a slow GPU. If it still isn't
smooth, turn on **Low graphics** under "Settings and controls".

Options go after `?` in the URL, for example `?join&name=Sam`: `solo`, `spectate` (bots only), `room=CODE`,
`join` (the open lobby) or `join=ADDRESS`, `server=ADDRESS`, `name=`, `team=`, `track=`, `laps=`, `bots=`,
`volume=0..1`, `mute`, `quality=low`, and `stats` (frame rate).

## Hosting a race for friends

```sh
just install   # once
just serve     # build, then serve the game and run the game server on port 7777
```

One port serves both the page and the races (a WebSocket at `/ws`).

**On a LAN**, friends open `http://<your-ip>:7777` and press **Race friends**, or the link to your room.

**Over the internet**, put it behind anything that gives you HTTPS and passes WebSockets on:

- **Tailscale Funnel**, from your own machine without port forwarding (not tested yet, so try it before
  race night): `tailscale funnel 7777`
- **A small VPS** with Caddy: `race.example.com { reverse_proxy 127.0.0.1:7777 }`

`build/` is a static site, so it can also live on any static host. Players then type the server's address
(for example `wss://race.example.com`) into "Game server" under "Settings and controls".

`just server --autostart=2 --laps=3 --bots=6` starts a race by itself once two players are in the open
lobby.

## Deploying

`main` is for work, `release` is what's live. Pushing to `release` deploys to [Render](https://render.com),
once CI has passed on it. The settings are in `render.yaml`, and CI starts the deploy through the
`RENDER_DEPLOY_HOOK` secret:

```sh
just release   # move release up to the main that is on GitHub
```

The free plan sleeps after 15 minutes without players, and the next visitor waits about a minute for it to
wake up. A deploy restarts the server, which ends any race that is on. Rooms live in memory, so it ends
those too, but their links keep working: the first one back opens the room again. A server holds up to 8
rooms at a time (`MAX_ROOMS` in `server/main.ts`).

## Development

```sh
just dev       # hot reload on http://localhost:5173 (run `just server` too for online races)
just check     # types, formatting, unit tests
just e2e       # a whole online session in headless browsers, against a running `just serve`
just layout    # fails if anything in the menu, lobby or HUD moves by itself
just shots     # screenshots of every track in e2e/out/
just perf      # uncapped frame rates
just models    # rebuild the car, props and tracks with Baku (`ba` on PATH)
```

The recipes enter the flake's dev shell for you. The e2e scripts use the Chromium on your PATH, or the one
in `CHROMIUM`.

## Layout

| Path                                                 | What                                                                                                        |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `src/lib/sim/`                                       | The race itself, no rendering: physics, track, bots, timing, network messages. Shared by browser and server |
| `server/main.ts`, `static.ts`                        | Connections and the race loop; serves `build/`                                                              |
| `server/room.ts`                                     | A room: its lobby, leader, bots and race timing                                                             |
| `src/lib/game/engine.ts`                             | Renderer and main loop                                                                                      |
| `src/lib/game/carView.ts`                            | Instanced cars and their bounce: springs, eyes, antenna, flames                                             |
| `src/lib/game/trackView.ts`, `world.ts`, `biomes.ts` | Track and scenery, sky and light, the mood of each biome                                                    |
| `src/lib/game/materials.ts`                          | Toon materials, looked up by the names in the models                                                        |
| `src/lib/game/{camera,audio,input,net}.ts`           | Cameras, sound, keys and gamepad, connection                                                                |
| `src/lib/app.svelte.ts`                              | App state: ties the engine, the connection and the UI together                                              |
| `src/lib/ui/`                                        | Menu, HUD, pause, results                                                                                   |
| `static/`                                            | Models, tracks, textures and sounds, all generated by `tools/`                                              |
| `tools/baku/`                                        | Baku scripts: car, props, and tracks (`tracks.js` lays them out)                                            |

## License

[MIT](LICENSE)
