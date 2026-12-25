# When the Q4 stops halfway through a turn

[Watch the turn from the driver's controls](../evidence/TaniWorld-exit86.mp4) · [See the stopped Q4](../evidence/stop86-8340.jpg) · [See the curb warning](../evidence/stop86-8478.jpg)

Save active recordings and reload [TaniWorld](http://127.0.0.1:4173/). Press **K** in Manual to select the keyboard.

| HUD message | Driver action |
|---|---|
| Stopped in Drive | Check the crossing. Release the brake and use **↑** or **W** to move. Steer as the car moves. |
| Brake held | Release **↓**, **S** and **Space**. Braking takes priority over acceleration. |
| Side street curb | Release the accelerator, brake to rest, tap **X** and check for **R**. Follow the steering cue. Check behind you and use **↑** or **W** to back up. |
| Hold Z to align wheels | While stopped in reverse, release steering and accelerator and hold **Z** until the reverse prompt appears. Release **Z**. |
| Reverse | Stop before tapping **X** to return to Drive. |

The screenshot showed 0 km/h, Drive and 0.05 km elapsed, with no warning. We reproduced a matching pose without contact at Central Boulevard. A tighter turn at the same point can physically pin the front or rear tyre against the curb. The original keystrokes are unknown, so the picture alone cannot establish which occurred.

## What changed in 0.86.1

In a manual keyboard turn on a short side street, the [HUD](../src/junction-stop.js) now shows the accelerator key after two stationary simulation seconds. Steering alone and a held brake get specific cues. A contact at that stop keeps priority until movement, even after the usual transient warning would expire. The prompt describes the controls. It cannot grant right of way or check the traffic behind you. It sends no driving command and adds nothing to the camera frames.

## Evidence

Chrome sent real keyboard events to the local server with the simulation clock stepped at 60 Hz. In the [filmed run](../evidence/exit86.json), the Q4 had stopped 53.33 m into the trip. The prompt remained visible for two seconds in the clip until the accelerator was pressed at 2 min 19 s. The Q4 travelled another **38.27 m**, reached **44.4 km/h**, finished the turn at **89.64°** and stopped on the side street. No contacts or emergency clamps occurred. The film includes the browser HUD and plays at 15 samples per simulated second. The FPS field is blank in this fixed-clock test.

A separate [input regression](../evidence/stop86.json) kept the original accelerator sequence, including full throttle through the end of the unobstructed turn. It also checked the two curb recoveries. All 527 sampled poses and control states across the three runs matched the [previous release](../evidence/arrows86.json). Both contact cases reversed 2.12 m with no second contact. Only the marked render ticks in the input regression refresh the HUD. The film refreshes it at every captured frame.

Run `node tools/review-stop86.mjs` to recheck the archived keyboard telemetry and video hash. The [new tests](../tests/junction-stop.test.mjs) cover the two-second delay, manual mode, reverse, brake priority, reset, geometry and contact persistence. Both the staged and installed builds passed all 338 tests. The [night lamp and REFe report](iteration-86.md) applies unchanged to the rendering path.
