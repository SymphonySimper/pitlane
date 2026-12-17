# Research: mobile racing controls for Pitlane

Researched 2026-12-17 by three independent DeepSeek V4.1 Flash passes (market survey,
platform/ergonomics literature, one-stick vs split-layout comparison). Full raw notes were kept
out of the repo; the sources and findings are summarised here.

## Question

The mock-up put a single all-in-one joystick on the **right** thumb (up = gas, down = brake/reverse,
left/right = steer) with the power-up button on the left. Is that right, or should the steering
joystick be on the **left**?

## Verdict

**Put steering on the left by default and throttle/brake/actions on the right.** That is the
dominant convention in landscape mobile racing games and matches platform guidance. The
single right-stick scheme is non-standard and makes Pitlane's brake-tap drift a coupled diagonal
gesture. If a single-stick scheme is ever offered, it belongs on the left as an optional/accessibility
mode, not the default. Offer a mirrored/left-handed layout as a setting.

## Evidence

### 1. Landscape mobile racing games: steering left, pedals/actions right

| Game                                  | Documented layout                                                                                                                                 | Source                                                                                                                                |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **GRID Autosport** (Feral)            | Wheel Touch: steering wheel on the **left**, accelerate lower-right, brake upper-right. Mirrored Mode reverses sides.                             | [Feral FAQ](https://www.feralinteractive.com/en/faqs/gridautosport/latest/ios/)                                                       |
| **F1 Mobile Racing** (Codemasters/EA) | Default wheel configs: wheel **left**, brake pedals **right**. Reversed configs exist (including wheel-right config 6).                           | [Codemasters help](https://codemasters.helpshift.com/hc/en/3-f1-mobile-racing/faq/64-what-driving-controls-are-available/)            |
| **Real Racing 3**                     | Standard Wheel A: wheel **left**, brake **right**; "Wheel A (Flipped)" puts the wheel right. Tilt/auto-accelerate options common.                 | [Wikipedia controls](https://en.wikipedia.org/wiki/Real_Racing_3)                                                                     |
| **Horizon Chase**                     | Steering buttons **left**, accelerator **right**; nitro boost button.                                                                             | [148Apps review](https://www.148apps.com/racer/horizon-chase-review/)                                                                 |
| **Beach Buggy Racing**                | Third control scheme: virtual steering pad **bottom-left**, brakes **bottom-right**.                                                              | [TouchTapPlay guide](https://www.touchtapplay.com/beach-buggy-racing-cheats-tips-tricks-strategy-guide/)                              |
| **Disney Speedstorm** (mobile)        | Left hand steers; right hand handles drift, boosts, specials; auto-accelerates.                                                                   | [Laughing Place review](https://www.laughingplace.com/w/disney-entertainment/disney-speedstorm-mobile-review/)                        |
| **Asphalt 9**                         | Auto-accelerate in all modes; TouchDrive puts handbrake/drift left and nitro right; Tap-to-Steer holds screen sides (can force four-finger claw). | [Pocket Gamer](https://www.pocketgamer.com/asphalt-9-legends/asphalt-9-legends-cheats-and-tips-how-to-take-full-control-of-your-car/) |
| **Mario Kart Tour**                   | Always auto-accelerates; whole-screen swipe steers; item button bottom. No fixed steer side.                                                      | [iMore](https://www.imore.com/mario-kart-tour)                                                                                        |

Right-side steering appears mainly as an opt-in mirrored/flipped layout (GRID, F1 Mobile, Real
Racing 3), not the default. CSR Racing 2 is a drag racer with no steering and does not inform
placement. Exact layouts for CarX Drift Racing 2, Hot Lap League and Beach Buggy Racing 2 were not
sourced reliably and are marked unknown.

### 2. Platform guidance and ergonomics

- **Apple HIG — Game controls** expects movement on the left and camera/other input on the right;
  recommends a floating thumbstick that appears where the thumb lands; 44×44 pt minimum frequent
  targets; safe-area avoidance; visible press states.  
  <https://developer.apple.com/design/human-interface-guidelines/game-controls>
- **Microsoft Touch Adaptation Kit** assigns the **left** wheel to locomotion and the **right**
  wheel to camera + primary actions, with secondary actions around the right thumb.  
  <https://learn.microsoft.com/en-us/gaming/gdk/docs/features/common/game-streaming/building-touch-layouts/game-streaming-tak-designers-guide>
- **Xbox Accessibility Guideline 107** warns about holding accelerate for an entire race and points
  to auto-acceleration/toggle options; suggests generous target sizes and inactive gaps. On phones
  it suggests ~15 mm (~90 CSS px) targets for accessibility; 60–72 px visible with ≥72–90 px hit
  areas is a practical arcade target on an 844×390 viewport (1 mm ≈ 6 CSS px).  
  <https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/107>
- **Android** guidance: 48 dp minimum targets, avoid display cutouts, hide touch UI when a gamepad
  is active. <https://developer.android.com/develop/ui/views/layout/display-cutout>
- **iOS/Web safe areas** in landscape: use `viewport-fit=cover` and
  `env(safe-area-inset-left/right/top/bottom)`; keep controls inset from cutout, Home indicator and
  browser/Safari edge gestures. <https://webkit.org/blog/7929/designing-websites-for-iphone-x/>
- **Handedness**: no strong prevalence data for left-handed game modes, but mirrored/flipped
  layouts are normal in F1 Mobile and Real Racing 3; offer a mirror setting rather than defaulting
  to right-side steering.
- **HCI studies**:
  - Teather & MacKenzie on left/right control conventions and handedness options:
    <https://www.yorku.ca/mack/ie2014.html>
  - Soft joystick vs buttons study (analog stick good for continuous curves; buttons can be more
    precise for constrained paths): <https://www.yorku.ca/mack/hcii2022a.html>
  - Li et al. landscape two-thumb comfort zones: <https://arxiv.org/abs/2110.08753>
  - Parhi et al. target-size study: <https://www.microsoft.com/en-us/research/?p=155150>

### 3. Single-stick driving: real but niche

All-in-one stick examples exist:

- **MCL-64** browser F1 game — thumb anywhere, analog stick: left/right steer, up throttle, down
  brake/reverse; optional auto-throttle. Hobby project, no usability data.
  <https://jediconcepts.com/mcl64>
- **crush-stream** open-source driving game — default "Disc" is lower **left**; extra actions
  (boost/handbrake) on the right; drift is a separate right-thumb button, not a diagonal push.
  <https://github.com/aphix/crush-stream/blob/main/docs/CONTROLS.md>
- **InputConfig / SpecialEffect GameAccess** one-stick driving — accessibility adaptations; reverse
  is a tuned gesture, extra actions on separate buttons.
  <https://inputconfig.com/guides/one-stick-driving-setup>
  <https://gameaccess.info/how-to-play-racing-games-with-a-single-joystick>
- **Touch Racing Nitro** (2010) — reviewed one-finger racer; reviewer noted "takes getting used to"
  and hand occlusion. <https://www.pocketgamer.com/touch-racing-nitro/review>
- **Kart Drift** App Store copy — one-finger joystick controls speed/direction/brake.

These are niche or accessibility-driven. No reviewed mainstream racer was found using Pitlane's
exact diagonal "down while sideways = brake-tap drift" as its default. For Pitlane:

- All-in-one stick makes steering and braking share one thumb and one vector: pushing down while
  steering couples the axes (diagonal gate/clamping affects steering, or independent axes can
  trigger unintended throttle/brake). Brake-tap drift needs the steering angle to stay intact
  while brake is tapped.
- Reverse at standstill shares the same axis as braking, risking accidental reverse if thresholds
  are not tuned.
- A single stick does free the off-hand for the powerup, which is its real advantage.
- Putting the all-in-one stick on the left still leaves the diagonal-coupled drift problem. Move it
  left only if you keep it as an optional mode.

## Recommendation for Pitlane's mobile mock-ups

1. **Default layout:** left-thumb steering joystick (analog, preferably floating/relative inside a
   generous left activation zone with an idle home hint), right-thumb **Gas** and **Brake** pedals
   in the lower-right corner.
2. **Drift and reverse:** keep Pitlane's existing model — brake while steering starts a drift;
   hold brake at standstill reverses. Split thumbs keep steering independent from brake.
3. **Power-up:** because both thumbs are busy in a split layout, place the power-up button inside a
   thumb's reachable arc — ideally the right-thumb arc above the pedals (like a nitro button), large
   enough to hit, with inactive gaps. Mention optional auto-gas/toggle throttle as a future ergonomic
   option (avoids holding gas for a whole race per Xbox accessibility guidance).
4. **Left-handed / mirrored layout:** offer a mirror setting; do not make right-side steering the
   default. Gallery copy should mention the mirrored option.
5. **Sizing for 844×390:** steering base ~110–130 px visual with larger hidden activation zone;
   knob ≥55–60 px; primary pedals/power-up visible ~64–88 px with hit area ≥72–90 px where possible;
   system buttons ≥44 px; keep ≥10–12 px inactive gap around controls.
6. **Safe areas / browser:** design frames with safe-area insets in mind; keep controls inset from
   edges and out of the bottom centre (Home indicator/browser chrome). Implementation notes:
   `touch-action: none`, `overscroll-behavior: none`, per-pointer capture, release all on
   `pointercancel`/blur/visibility loss, `viewport-fit=cover` + `env(safe-area-inset-*)`, dynamic
   viewport units.
7. **No four-finger claw:** avoid schemes that need multiple simultaneous buttons under one thumb
   or screen-edge holds. Keep controls to the two bottom corners + optional right-arc powerup.

## Uncertainties

- No controlled study compares left-steer vs right-steer or single-stick vs split pedals in mobile
  racing specifically; the recommendation is based on broad convention, platform guidance, and
  Pitlane's documented input mechanics.
- Several racer control pages are from older releases; layouts are used as documented examples of
  convention, not live current-state claims.
- These are mock-ups, not playtested controls. A quick real-device playtest is the next useful check.
