# Pop-up Road: Pitlane's design

Everything on screen is a paper toy standing on the race: cream card, navy ink edges, thick sides, a little
strip of road. This file says how it is built, so that new screens match. The code is the source of truth: if a
number here disagrees with it, trust the code and fix this file.

## Principles

1. **The race comes first.** HUD pieces are small and sit by the edges. The road, the car and the horizon stay
   clear.
2. **Two surfaces.** In a race, lettering and toys stand straight on the scene, with no panels. Everywhere else,
   things stand on a paper card.
3. **Ink holds it together.** Navy edges (`#1a2138`) go round cards, keys, toys and display lettering.
4. **Depth is solid.** Things have a visible side, like cardboard, rather than a glow or a gradient sheen.
5. **Colour means something.** Red starts or stops, blue is friends, green is on or Gas, gold is you, selected,
   active or done.
6. **One set of motifs:** the road strip with pink kerbs, the googly-eyed driver, the paper plane, hills and
   sky. Use these before inventing another.

Not this: dark glass panels, neon, thin grey outlines, real-motorsport graphics. Two earlier directions were
turned down and shouldn't come back: B (a dashboard with a mirror) and C (a TV timing tower).

## Tokens

They are in `:root` in [src/app.css](src/app.css).

| Token                       | Value     | For                                                                                      |
| --------------------------- | --------- | ---------------------------------------------------------------------------------------- |
| `--ink`                     | `#1a2138` | Text on paper, every edge                                                                |
| `--soft`                    | `#414b68` | Secondary text on paper                                                                  |
| `--muted`                   | `#5a6480` | The quietest text that is still readable                                                 |
| `--paper`                   | `#fff8e7` | Cards                                                                                    |
| `--paper-low`               | `#f5e9cb` | Groups, rows and wells inside a card                                                     |
| `--paper-side`              | `#dcc394` | The side of a card                                                                       |
| `--white`                   | `#fffefa` | Keys and fields                                                                          |
| `--sky`                     | `#a5dcf5` | Behind pictures                                                                          |
| `--gold`                    | `#ffd84d` | You, selected, focus on the scene                                                        |
| `--red`                     | `#e0262d` | The slider's knob, accents                                                               |
| `--blue`                    | `#2868de` | Focus on paper                                                                           |
| `--green`                   | `#2f9a62` | Switched on                                                                              |
| `--focus`                   | gold      | The focus ring. `.paper` sets it to blue                                                 |
| `--hud-left`, `--hud-right` | `2.25rem` | How far the HUD keeps from the sides. On touch, at least `0.9rem` and clear of the notch |

Drawings use a few colours of their own, written in the SVG: road `#f7f8fb`, its side `#33406a`, kerb
`#f07ab4`, road gold `#ffcf33`, red line `#ee3b42`, toy shading `#c3cfe2`, hills `#b4dd92` and `#8ccb63`. The
page behind everything is sky, `#58aede` to `#c4e9f8`.

### Type

Fredoka (variable) for everything. Body text is 500, keys 600, headings and numbers 700. Lines are 1.35 high.

| What                  | Desktop                             | Touch               |
| --------------------- | ----------------------------------- | ------------------- |
| `Pitlane` in the menu | `2.9rem`, `3.5rem` in a tall window | `2.1rem`            |
| Dialog title          | `1.8rem`                            | `1.5rem`            |
| Lap time              | `2.4rem`                            | `1.5rem`            |
| Speed                 | `2.5rem`                            | `1.75rem`           |
| Running order         | `1.1rem`                            | `0.875rem`          |
| Primary key           | `1.2rem`                            | about `1rem`        |
| Body and labels       | `0.8rem` to `1rem`                  | `0.74rem` to `1rem` |

- **`.outlined`** is display lettering: white with an ink edge behind the fill. Set the width with `--edge`
  (4px by default): 3 to 3.8px for small lettering, 5 to 8px for titles and big numbers. Use it on pictures and
  on the scene.
- On paper, use plain ink text, never outlined. Write labels in sentence case, not capitals.

### Edges, corners, depth

| Part            | Edge              | Corner                     | Depth                                                            |
| --------------- | ----------------- | -------------------------- | ---------------------------------------------------------------- |
| Card (`.paper`) | 3px (touch 2.5px) | `1.5rem` (touch `1.15rem`) | 4px of `--paper-side`, ink below it, one soft shadow (touch 3px) |
| Key (`button`)  | 2px               | `0.85rem`                  | 4px of `--side` inside, 2px of ink below                         |
| Field, checkbox | 2px               | `0.8rem`, `0.5rem`         | 3px shade inside the top: they are holes, not keys               |
| Title plate     | 2px               | `0.95rem`                  | none                                                             |
| Group on a card | none              | `0.85rem` to `1rem`        | none: `--paper-low` is enough                                    |

### Space

There is no strict scale. Gaps inside a card are `0.35rem` to `0.8rem`, and card padding is `0.4rem` to
`0.95rem`: tighter on touch, wider in a tall window. Leave at least 5px around anything that can be selected or
focused, or a scrolling parent cuts off its ring.

### Motion

- Keys sink 2px in 90ms. Switches and ticks take 120ms. A race message pops in over 260ms.
- Only the loading plane and the phone in the rotate prompt loop.
- `prefers-reduced-motion` turns all of these off. Any new motion needs the same.

### Focus

`:focus-visible` is a 3px ring in `--focus`: gold on the scene, blue on paper. Text fields show it on any focus.
Never remove it without putting something as clear in its place.

## Components

### Controls

- **Keys** are plain `<button>`s. Colour one by setting `--top` and `--side`, also for `:hover`; don't write new
  shadows. `.primary` is the red one: one for each screen.
- **Disabled** keys fade to 48% and lose their depth, but keep their size and place.
- **Radio keys** (drivers, tracks) show the choice with a gold ring edged in ink. It is a shadow, so nothing moves.
- **Text fields** are white wells. **Steppers** are two small keys round a number, on `--paper-low`.
- **Sliders** are a strip of road that fills with gold up to a white knob with a red dot. Set `--fill`, 0 to 1,
  as `Settings.svelte` does.
- **Checkboxes** and the **powerups switch** turn green. The switch also says On or Off.

### Cards

- **`.paper`** makes any element a card.
- **`Dialog`** is a card with a title plate and content that scrolls, over a blue dim (`rgb(22 40 78 / 0.55)`).
  It focuses the primary key. Pass `close` to get the close key and Esc.
- **`TitlePlate`** is the picture a title stands in: sky, hills and road. It is drawn at one size from the
  bottom right, so a wider plate shows more road rather than a bigger one.
- **`TrackScene`** is a track as a diorama. What there is to see stands on the right, clear of the name. A new
  track needs a scene here.
- **`Ticket`** is the room code as a gold ticket with perforated ends. It is the same size whatever it says.

### Cast

- **`Face`** is a driver: a round helmet with a crest and googly eyes, in team colours. Use it wherever a driver
  is listed. It is sized in `em`.
- **`Plane`** is the paper plane of the title, the loading screen and the rotate prompt. It is **not** the marker
  on the map.
- **`ItemIcon`** draws the seven powerups as flat two-tone toys without outlines, and the empty hand as a dashed
  ring.

### HUD

| Where         | What                                                                                                                                                                             |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Top left      | Running order: place, face, name, gap. You are gold. Tab switches between all cars and four; touch starts with four                                                              |
| Top right     | The map. Under it this lap's time, then `Lap 1/3` in gold and `Best`                                                                                                             |
| Bottom centre | Speed over a strip of road that the revs fill with gold, red for the last 14%. Gear in a gold disc                                                                               |
| Bottom right  | The powerup: icon, name and its key, with a soft shadow and no outline or panel                                                                                                  |
| Around you    | Arrows for cars close behind or alongside, in their team colour. They point where the car is relative to you and fade out by 15 m; cars ahead are already on screen and get none |

The short order is the top three and you, or the top four, so it is always four rows.

**The nearby arrows** (`Nearby.svelte`, fed by `nearbyCars` in `hud.ts`) sit on an ellipse around the player's
car, point the way the other car is from you (down for behind, sideways for alongside), and stay hidden until
the race is on.

**The map** (`MiniMap.svelte`) is the circuit as a toy road, like the strip under the speed: a shadow, ink
sides, pink and white kerbs and a white top. There is no land around it.

- Gold is how much of this lap is done.
- **You** are a larger white puck with an ink ring. It is the largest thing on the map. Other cars are smaller
  dots in their team colours.
- The outline comes from `race.track`, turned 8° and flattened to 76%.
- The road is an SVG of its own and is drawn once. Gold, the start line and the cars are in a second one.
- It redraws on `app.hud.seq`, not on the time or speed: those stop when you finish, and the map must not.

### Home page: the race comic

The home page (`Menu.svelte`, `comicArt.ts`) is one page of a race comic drawn on a fixed 1600×900 sheet (or
844×390 on touch), scaled to fit the window and kept inside `env(safe-area-inset-*)`.

- **The live track is the big panel.** The canvas keeps the full window box and is clipped to the panel's
  polygon; the engine renders the menu scene into the same stage-crop rectangle as the mock-up, with a
  matching camera aspect. This is why changing track, team or window size never resizes the canvas box.
- **The player's car breaks out of the panel.** A second transparent canvas above the page draws only the pole
  car (instance 0) with the same camera and lighting, so its front wing can cross the panel border onto the
  track strip without covering the rest of the page. Its clip allows the splash panel and the track strip
  directly below it, nothing else. It is hidden during a race.
- **No solo tagline bubble.** The bouncy-racing line is gone; the speech bubble is drawn only when there is
  real status text (connecting, online lobby or a notice).
- **Every control has a fixed box.** The status box, driver fields, lobby roster, copy-link key, track buttons,
  setup strip and action keys all sit at coordinates from `layoutFor`, with no layout shifts between states.
- **Who, where, how, go.** Solo: driver name and liveries in the top-right panel, tracks below the splash,
  Laps/Bots/Powerups along the bottom, and the red primary key in the yellow GO panel. Online: the room code
  and 12-seat roster replace the driver panel, the copy-link key sits beside the code, and Start race / Leave
  lobby replace the solo keys. Non-leaders see their setup disabled and dimmed.
- **Clarity over captions.** The art keeps the logo, sound effects, track names and the "Pick a track" tab;
  small decorative labels were removed so the chunky keys, gold-selected livery/track tiles and switch read as
  the things you can press. `.btn-label`, `.state` and the status block keep fixed boxes so changing labels or
  notices cannot move a glyph or icon.
- **Drawing:** `comicArt.ts` draws the panels, lettering, faces, tracks and halftone patterns as one inline SVG;
  the scenery's googly eyes look towards the selected track, and the car in the panel is in your team colour.

### Screens

| Screen          | What is particular to it                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------ |
| Menu            | One race-comic page: live track panel, driver or lobby cast, tracks, setup strip and GO panel                |
| Lobby           | The same page: the driver fields become twelve seats, the room code and Copy link key appear top-right       |
| Settings        | Groups on `--paper-low`. The controls help depends on the device                                             |
| Friends, invite | Plain dialogs                                                                                                |
| Pause           | Has the camera and full screen, which are not on screen in a race                                            |
| Results         | Medals for the first three, gold rows for people, purple for the fastest lap. On touch the keys stay in view |
| Rotate prompt   | Upright phones only. A toy phone tips over                                                                   |
| Loading         | The plane flies laps of a round road, on sky                                                                 |

## Touch controls

The left thumb steers and the right thumb has the pedals. [mockups/RESEARCH.md](mockups/RESEARCH.md) says why:
it is what players know, and braking on the other thumb leaves the steering alone, which is how a drift starts.

- **Stick:** lands anywhere in the lower left (40% by 58% of the screen) and goes home when let go. Sideways
  only: 46px is full lock and the first 4px do nothing. White ring, a gold arc on the side you steer to, white
  knob with a red arrow.
- **Gas and Brake:** see-through green and red slabs with white borders, gold while held. Gas is on the outside
  and a little larger. The area to touch is larger than the slab.
- **Powerup:** above Gas. All of it is the button.
- **Pause and Back on track:** top centre, away from both thumbs. Camera and full screen are in the pause menu.
- Capture every pointer, and let go of everything on cancel, blur or a hidden page. Use `tap()` from `tap.ts` for
  keys that must work while another finger is down.

A left-handed layout is drawn in the mock-ups but not built.

## Layout

**Nothing may move or resize because something else changed, not even by a pixel.**

- Reserve the room for every state: the status line always has two lines, the lobby is as tall as the driver
  fields, and the powerup is one size for all seven and the empty hand.
- Disable rather than remove. Put extra options in a `Dialog`.
- Use fixed columns and row heights for lists. Cut long names off with an ellipsis.
- Show numbers that change with `Digits`: Fredoka has no tabular figures. Use `pad` for numbers that grow. A
  time not known yet has as many dashes as it will have digits.
- Show state with colour, shadow or opacity, not with size, margin or weight that changes a width.
- Anything that can scroll has `scrollbar-gutter: stable both-edges`.
- Keep touch layouts inside `env(safe-area-inset-*)`, and use `dvh` with a `vh` fallback.

Layouts change on these, not on device names:

| Query                                   | For                             |
| --------------------------------------- | ------------------------------- |
| `(hover: none) and (pointer: coarse)`   | Phones and tablets              |
| the same with `(orientation: portrait)` | The rotate prompt               |
| `(min-height: 46rem)`                   | A roomier menu in a tall window |
| `(max-width: 45rem)`                    | A narrower running order        |

Sizes to check:

| Size                            | The menu                   |
| ------------------------------- | -------------------------- |
| 1600×900, 1280×600              | Fits without scrolling     |
| 700×420                         | Scrolls                    |
| 844×390, 740×360, 568×320 touch | Must fit without scrolling |

Dialogs may scroll at any size.

## Where things are

| Path                            | What                                                           |
| ------------------------------- | -------------------------------------------------------------- |
| `src/app.css`                   | Tokens, `.paper`, `.outlined`, keys, fields, focus, scrollbars |
| `src/lib/ui/`                   | Every component and screen named here                          |
| `src/routes/+page.svelte`       | Puts the screens together, and the loading screen              |
| `src/lib/hud.ts`                | What the HUD shows, read from the race                         |
| `mockups/hud/road.js`, `kit.js` | The HUD as drawings. `node mockups/render.mjs` renders them    |
| `mockups/out/`                  | The rendered reference pictures                                |
| `e2e/out/`                      | Screenshots from the checks, not committed                     |

`static/` is generated: never edit it by hand.

## Checks

Run `just check` always. The others need `just serve` running:

| Recipe        | Run it after                                                                 |
| ------------- | ---------------------------------------------------------------------------- |
| `just layout` | Any change in `ui/`. Fails if anything moves                                 |
| `just mobile` | Touch, menu or HUD changes: fit, overlaps and real multi-finger input        |
| `just shots`  | Any visual change. Look at the pictures                                      |
| `just e2e`    | Changes to the lobby, the results or the race flow                           |
| `just perf`   | HUD changes. Compare before and after a few times: results vary between runs |

The tests find things by role and name, such as `Race the bots`, `Gas` or `Back on track`. Changing a label means
changing them too.
