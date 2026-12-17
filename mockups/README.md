# HUD mock-up: Pop-up Road

Open [index.html](index.html) in a browser. It shows the chosen HUD for desktop (1600x900) and for a phone in
landscape (844x390). They are drawings, not working controls.

The race comes first: every piece is small and sits by an edge, so the road, the car and the horizon stay
clear.

| Where         | Desktop                                         | Phone                                   |
| ------------- | ----------------------------------------------- | --------------------------------------- |
| Top left      | Running order, five drivers                     | Running order, three drivers            |
| Top centre    |                                                 | Pause and respawn                       |
| Top right     | Map, then this lap's time, the lap and best lap | The same                                |
| Bottom centre | Speed, gear and revs                            | The same                                |
| Bottom right  | Powerup                                         | Gas, Brake and, above them, the powerup |
| Bottom left   |                                                 | Steering stick                          |

- **The map** is Coconut Cove as a toy road, made like the strip under the speed: kerbs, a white top and thick
  sides. Gold is how much of this lap you have done. You are the white puck with an ink ring; the other cars
  are smaller dots in their colours.
- **On a phone** the left thumb steers with a stick that comes to wherever the thumb lands. The right thumb has
  Gas, Brake and, above them, the powerup. Brake while steering drifts, and holding it at a standstill
  reverses. A left-handed setting swaps the sides. The touch areas are larger than the drawings.
  [RESEARCH.md](RESEARCH.md) says why.
- The stick's ring and the pedals' edges are plain white. Yellow is for what is active. Boost has no outline, only a soft
  shadow.
- Pause and respawn are the only buttons during a race. Camera and full screen move to the pause menu.
- Text and controls on the phone keep inside the safe area of a phone with a notch: 47 px at the sides.

## Files

- `index.html`: the gallery. `?view=pc-1` (or `m-1`, `m-1-mirrored`, `overview-mobile`) shows one picture.
- `hud/road.js`: the design, drawn as SVG.
- `hud/kit.js`: what it is built from (drivers, rocket, icons, race data, where the thumbs go). `hud/defs.js`
  has the shadow and the chequered pattern, `hud/track.js` the outline of Coconut Cove.
- `assets/`: stills from the game and the font.
- `out/`: the rendered pictures, `v6-pc-1.png`, `v6-m-1.png` and `v6-overview-mobile.png`. Make them again with
  `node mockups/render.mjs`, or only some with `node mockups/render.mjs pc-1 m-1`.
