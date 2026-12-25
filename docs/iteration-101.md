# Tanit Garage · Hill starts

[Open TaniWorld](http://127.0.0.1:4173/) · [Choose a ramp](../evidence/grade101-installed-menu.jpg) · [Recorded descent](../evidence/grade101-installed.zip) · [Earlier lighting comparison](garage-compare.html)

Choose **Garage** and a connecting ramp. Set **Starting point** to **Approach**, **On the slope** or **Exit transition**. These start 0, 13 or 32 horizontal metres along the 40 m route. In manual mode hold S or Space to brake. Release it and watch the signed grade and rollback indicator. Press W to apply power. X changes direction at rest.

The dialog defaults to **Gravity & rollback**. **Reference · level forces** retains the original response. Older recordings, direct simulator calls and Gym episodes without the new options keep the original behaviour. Select Comfort or Sport in the suspension controls to show the pitch response on the cameras.

## Verified drive

A [Chrome test](../tools/grade101.mjs) on the installed build used the parking pilot and the Q4 from P3 to P2, then explicitly selected manual control for the hold tests. [Results](../evidence/grade101-installed.json) · [Descent](../evidence/grade101-installed-drive.jpg) · [Replay](../evidence/grade101-installed-replay.jpg) · [Rolling back](../evidence/grade101-installed-rollback.jpg).

| Measurement | Result |
| --- | ---: |
| Simulated time | 18 s, 1,080 physics ticks |
| Camera data | 110 images and 110 corresponding maps, two 640 × 360 cameras at 3 Hz |
| State frames and label rows | 397 frames and 181 rows at 10 Hz including the initial sample |
| Contact events | 0 |
| Maximum sampled speed | 2.73 m/s |
| Odometer | 40.265 m |
| Distance to landing centre | 1.03 cm |
| Speed after 1.5 s of keyboard braking from rest on 14.6% uphill | 0 m/s |
| One second after releasing the brake | −1.2875 m/s with gravity, 0 m/s in reference mode |

The 28 m ramp rises 3.65 m with two 3 m transitions and 14.6% constant grade in between. The [longitudinal model](../src/grade.js) projects gravity as −g sin(grade) and uses the normal force for rolling resistance and the optional grip budget. This follows the force convention in the [MathWorks Vehicle Body reference](https://www.mathworks.com/help/sdl/ref/vehiclebody.html). Speed is along the surface. The simulation projects displacement onto the horizontal map. Brake force opposes motion up to the stopping threshold. Drive and gravity can oppose each other while stopped. The suspension uses acceleration relative to free fall along the slope for pitch. Inputs to the external parking stack add grade_rad and gravity_ms2. Exported operational labels add grade_accel_ms2.

The grade model uses the tangent at the vehicle centre and a combined grip bound. It omits individual tire slip, cross-slope sliding, hydraulic delays and automatic hill hold. Test parameters are illustrative. No physical Q4 measurements were used to fit this response.

## TanitRL Gym

Choose **Replay → Play TanitRL hill start · P2 to P1** to rebuild [62 decisions](../evidence/rl101-ramp.json) from a saved policy rollout. The last of 742 ticks arrived 2.95 cm from the landing centre. [Final view](../evidence/grade101-installed-gym.jpg). The previous P3 to P2 trace still reproduces all 1,097 ticks and its original reward.

In Python, `TanitEnv("parking", task=14, rampPhysics=True, rampStart=13, grip=.33, repeat=12)` reproduces the initial terrain. The experiment also uses targetSpeed=2.7 and horizon=155. Gym accepts rampStart from 0 to 34 m on the four ramp tasks. The observation remains 31 floats.

[Training](../tools/hills101.py) ran the cross-entropy method on 336 episodes of tasks 11 and 13. The parameter search extended the earlier four-parameter speed policy with two terms proportional to the sine of the grade, one per direction. The six weights are fixed during evaluation. Both policies take a new action every 12 ticks. [Study data](../evidence/rl101-study.json) · [60 Hz sweep](../tools/hill-sweep101.mjs) · [Results](../evidence/hill-sweep101.json)

| Trial set | Controller | Reached target | Over requested speed | Over 10 km/h |
| --- | --- | ---: | ---: | ---: |
| 24 held-out combinations | Prior | 19 | 12 | 4 |
| 24 held-out combinations | Trained with grade | 24 | 4 | 0 |
| 432 combinations | Prior | 371 | 192 | 48 |
| 432 combinations | Trained with grade | 432 | 135 | 0 |

All sets used zero steering, no contacts, the same straight geometry and no other moving vehicles. The 432 cases combine two ramp tasks, four requested speeds from 1.8 to 2.75 m/s, three grip levels and 18 starting positions. Five prior policy runs timed out in the 24-case set. The learned policy exceeded the requested speed by up to 0.064 m/s in the sweep. The peak one-tick acceleration change divided by the tick duration reached 294 m/s³. A bare change in pedal position can produce a large transient. Success only checks pose, clearance and settling. These are state-feedback results for speed regulation. They establish no camera-based parking ability or REFe performance.

The [regressions](../tests/grade101.test.mjs) cover reference behaviour, force signs, tire force limits, pitch load, rejected starts, both car profiles and replay. All 402 JavaScript tests and the Python Gymnasium integration checks passed on the installed build.

## Compute status

At 12:29 UTC on 21 December 2026 a bounded read-only check on the Spark found shared mode and an active AlpamayoFWSP lease with 81% GPU use. The remote constitution hash matched the supplied file. No GPU work, lease, service, transfer or file change was initiated there. The PC ran these simulations. [FP32 timings](iteration-99.md) remain separate.
