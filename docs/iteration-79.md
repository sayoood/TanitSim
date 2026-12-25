# 79 · Recovering a tight keyboard turn

[Compare the tight angle on both builds](../evidence/TaniWorld-pin79.mp4) · [Watch the standard right turn and reverse](../evidence/TaniWorld-keys79.mp4) · [Inspect the checks](../evidence/review79.json) · [See the village and REFe tests](iteration-78.md)

## Driving the Q4 from the crossing

Save an active recording. Reload TaniWorld at [127.0.0.1](http://127.0.0.1:4173) to load 0.79. Use K to select keyboard control if a wheel or gamepad is selected. With the crossing clear, press W or Up to drive and use D or Right to steer.

1. If a tire hits the curb, release throttle and steering. Once stopped, tap **X**. Check for **R** on the gear indicator.
2. Follow the [prompt](../evidence/pin79-installed-hud8478.jpg). If it shows **Hold Z**, keep the car stopped and hold **Z** until the [back-up prompt](../evidence/pin79-installed-hud8512.jpg) appears. Release Z. If it suggests holding A or D, follow that direction instead.
3. Check behind. Use **W** briefly to reverse. **S** or Down brakes. Tap **X** at rest to return to Drive.

Z is an optional low-speed steering control for a specific Q4 tire stop at a short side street. It supplies no power, never shifts gears, and leaves collision detection and traffic active. A or D overrides the hold. It checks clearance against the static sidewalk only. The driver needs to check moving traffic. Controller, wheel, gamepad and REFe inputs are unchanged.

## Reconstruction and mechanism

The screenshot shows a stationary Q4 in Drive on the Central Boulevard zebra at 02:19. The original key log was unavailable. The [existing reproduction](iteration-72.md) stops at 53.33 m. Correcting a false curb overlap and [retaining the steering angle](iteration-73.md) handled the known cases. With the same starting pose, pressing D for 20 ticks instead of 22 changed which tire hit. The held angle led to a second contact while reversing. The front tire could also hit the paving while steering toward full lock.

The [keyboard handler](../src/keyboard.js) looks for an intermediate angle only when neither the held angle nor either full-lock arc clears. The stationary tire sweep uses increments of at most 0.005 rad and stops at the first contact. The search checks 90 points on a 2.25 m reverse arc. It tests the midpoint of a contiguous group of feasible angles. Holding Z in reverse requests this angle through the usual rate-limited steering actuator. No position or speed is assigned directly. If no checked arc is available, the interface asks for a clearance check. The sampled test is a maneuvering aid with finite resolution.

## Evidence

The [Chrome keyboard exercise](../tools/pin79.mjs) sent identical keystrokes to [0.78](../evidence/pin79-before.json) and [installed 0.79](../evidence/pin79-installed.json) in normal traffic. The Q4 contacted the tile at tick 8421. While it was stationary in reverse, the front wheel angle went from 19.24° to 23.62° in the new build. There was zero translation during alignment. The earlier build did not recognize Z.

| Measured outcome | 0.78 | 0.79 |
|---|---:|---:|
| Reverse travel in the first second | 0.036 m | 2.118 m |
| Contact onsets through return to Drive | 3 | 1 |
| Emergency traffic clamps | 0 | 0 |
| Final gear and speed | D, 0 | D, 0 |

The new comparison plays at one-third simulation speed. The distance shown in the film continues accumulating while the car brakes. Total travel to rest was 2.98 m. The [original keyboard checks](../evidence/key79-installed.json) repeated the 33.08 m clear right turn and 2.12 m tighter reversal, matching all 355 sampled states again.

The [timing sweep](../tools/sweep79.mjs) disabled other traffic and varied steering onset across 56 ticks and duration across 34 ticks. Of 1,904 trials, 275 had no contact during the approach window, 171 met the regular sidewalk boundary and 1,458 reached the profiled tire check. In [0.78](../evidence/sweep78.json) one trial stayed pinned. In [0.79](../evidence/sweep79.json) all 1,629 contact cases backed away more than 2 m without a second contact. Only one required Z. These trials held W through the approach, whereas the browser trial released W five ticks before contact. The two distances before the fix differed slightly.

All 309 tests passed on staging and G. The [new tests](../tests/pin79.test.mjs) include retry after a failed reverse, driver override, rate limits and preservation of the recorded command. Run `node tools/review79.mjs --media` to check the logs and both video hashes. Tests cover a specific family of turns with Q4 dimensions. Broad coverage of other vehicles, moving obstructions, and arbitrary junction geometries remains open.
