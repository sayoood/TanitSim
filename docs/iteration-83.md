# 83 · Reversing after a glancing curb contact

[Compare the installed builds](../evidence/TaniWorld-roll83.mp4) · [Read the results](../evidence/summary83.json) · [See the earlier three keyboard turns](iteration-82.md)

## Driving the Q4

Save any recording in progress and reload [TaniWorld](http://127.0.0.1:4173/). Press **K** to switch to keyboard control if necessary.

* With the crossing clear, move forward before turning right. Steering too early can bring a tire against the rounded edge of the sidewalk.
* If you catch the curb, release steering and throttle. Brake to a complete stop with **↓** or **S**. Tap **X** and check for **R**.
* Follow the prompt. If it says **Hold Z**, keep the car stopped, hold **Z** until the reverse prompt appears and release Z. If it asks for **D** or **A**, hold that direction through the reverse maneuver instead.
* Check behind. Use **↑** or **W** briefly to reverse. Brake to rest and tap **X** again to return to Drive.

Alignment only steers. The driver applies power and checks the surrounding traffic.

## What changed

The earlier fix covered a Q4 that stopped directly against the curb. Some drivers keep accelerating briefly while reacting. A glancing front tire hit could leave the car rolling forward, with the returning steering wheel pointing into the curb on the reverse path. The earlier prompt expired after 12 cm of total travel, including forward motion. A forward roll also cancelled the stored wheel angle. Pressing Z in reverse could then do nothing.

The [keyboard handler](../src/keyboard.js) now tracks forward roll separately from retreat. At rest near the same curb contact it checks the reverse arc. The [status prompt](../src/main.js) stays available if the driver needs extra time. An explicit Z press in reverse can request another alignment. The steering actuator retains its limit of 1.55 rad/s. Steering input overrides the hold. A different collision, leaving the contact area or backing away ends the guidance. The underlying collision geometry, accelerator, brakes and REFe commands did not change.

## Matched browser test

The screenshot shows a stationary Q4 at the first Central Boulevard crossing at 02:19. The original key history is unavailable. This test varies the [earlier reconstruction](iteration-72.md) by beginning the initial turn three physics ticks later. It uses ordinary traffic and browser key events, with the same keys on both builds. A right arrow press starts 0.8 seconds after restarting. The accelerator stays down for 0.30 seconds after contact. The Q4 rolls forward 14.17 cm before stopping.

| Chrome observation | [0.82](../evidence/roll83-before.json) | [0.83](../evidence/roll83-after.json) |
|---|---:|---:|
| Reverse guidance after the roll | None | Hold Z |
| Road wheel angle after Z | 0° | 5.92° |
| Movement while aligning | 0 m | 0 m |
| Backward travel during first second of throttle | 0.0104 m | 2.1181 m |
| Total contact onsets | 2 | 1 |
| Emergency traffic clamps | 0 | 0 |
| Final gear at rest | D | D |

The [video](../evidence/TaniWorld-roll83.mp4) plays at half simulation speed. Captions describe the measured state. Each side uses the original drone canvas. The test stops after returning to Drive. The [through-turn test](../evidence/TaniWorld-crossing82.mp4) covers leaving the intersection without a collision.

## Timing variations

The [simulation sweep](../tools/sweep83.mjs) varied the start of the first steering input, the first brake application, and the timing and duration of the second right turn. Five of 25 approaches already touched a boundary before the restart and were excluded. The other 20 yielded 81 restart combinations each. All trials retained forward input for 18 ticks after contact. One group braked immediately afterward. The other coasted for one second before braking to rest.

| Isolated cases without traffic | Brake | Coast then brake |
|---|---:|---:|
| Trials | 1,620 | 1,620 |
| No contact during approach | 458 | 458 |
| Contact and reverse attempt | 1,162 | 1,162 |
| Additional contact before shifting, both builds | 23 | 83 |
| Additional contact after shifting, 0.82 | 41 | 31 |
| Additional contact after shifting, 0.83 | 0 | 0 |
| Previously failing cases using Z | 18 | 1 |
| Previously failing cases using right steering | 23 | 30 |

The test harness follows the prompt at rest and supplies steering for 50 ticks before reversing for 60 ticks. Each of the 2,324 contact trials on 0.83 backed away over 2 m. The 106 trials with repeated forward contact during the initial reaction remain in the results. They are separate from recontact while reversing. The comparison checks identical stopped poses and pre-shift contact counts.

## Retest with other road users

All 72 previously failing timing combinations were repeated with default traffic, starting again at 02:19. After braking to rest the driver waited an additional four simulated seconds before responding. Each trial backed away more than 2 m with no new contact or emergency traffic clamp. [Brake trials](../evidence/sweep83-traffic-brake.json) · [Coasting trials](../evidence/sweep83-traffic-coast.json)

The fixed-step tests use the same keyboard handler and vehicle integration as the application. The two instrumented Chrome builds also received actual browser events in the matched video case. The three prior [keyboard cases](../evidence/arrows83.json) matched all 527 earlier sampled motion states. Both the local and installed test suites passed 318 of 318 tests, including the [new regression cases](../tests/roll83.test.mjs).

Run `node tools/review83.mjs` to verify the evidence locally. The [checker](../tools/review83.mjs) compares the key history, steering limits, pre-alignment poses, contact onsets, reverse travel, traffic retests and video hash. This scope covers the Q4 and a family of keyboard maneuvers at one intersection. It gives no assurance that a moving obstacle will leave enough room behind the car. Guidance uses static curb geometry and the driver must check clearance.
