# 69 · Central Boulevard right turn and rolling traffic wheels

[Watch the same keyboard turn in both builds](../evidence/TaniWorld-keyboard69.mp4) · [Compare the wheels in motion](../evidence/TaniWorld-wheels69.mp4) · [Inspect the automated review](../evidence/review69.json)

![The Q4 coasting to a false stop in 0.68 and driving through in 0.69](../evidence/keyboard69-pair.jpg)

Save any recording before reloading **TaniWorld 0.69.0**. At a genuine obstacle, stop, tap **X** to select reverse and hold **W** to back out. After stopping, tap **X** to return to Drive. **R** restarts the location outside a recording.

## What held the Q4 still

The first crossing on Central Boulevard has a road running east and west. Vehicles could travel through it, but the ego contact check still used the boulevard's 7.6 m half-width plus a 1.9 m margin. As soon as the turning car's outer corner reached that boundary, the simulator rejected its new pose, reset its speed and logged a road edge. This happened over clear asphalt. Releasing the throttle could also clear the old HUD message on the next step.

The new check uses the union of the roads, including the curved sidewalk outlines from the rendered junction. A separating-axis test checks the rotated footprint against the curb and parking area. The existing traffic and pedestrian checks still run. The two eastern Promenade links keep their separate contact model. The two Central arms and the other two west arms are short roads for manual exploration. They end at marked gates 125.5 m from the intersection centre. They have no through connection or new Navigator destination. The map, distance hint and barrier now show that limit. The keyboard recovery hint persists for up to 3.5 seconds after a stop.

## Browser verification

Both trials used the Q4, the production keyboard handler, the default traffic and pedestrian population, and the same simulation clock at 60 Hz. Chrome delivered key-down and key-up events. Each run began from the normal start at Central Boulevard, with an initial 3.5 s wait. These are reproductions based on the screenshot. The original input log was unavailable.

| Input | First false contact in 0.68 | Final east position in 0.68 | Final east position in installed 0.69 | Contacts in 0.69 |
|---|---:|---:|---:|---:|
| W and D | Tick 587 | 6.98 m | 84.14 m | 0 |
| Up and Right | Tick 519 | 7.05 m | 70.16 m | 0 |

The arrow-key run stresses the boundary at high speed. Neither test scores safe driving or autonomous planning. The 8-second comparison uses W and D and shows ticks 420 through 898 at 30 frames per second. It pairs the archived source modules with the installed build. Both follow the same input sequence. The later deliberate contact at the actual gate was a separate check. The Q4 stopped with its centre at 122.85 m and reversed 4.13 m using X and W.

[Archived run](../evidence/keyboard69-before.json) · [Staging run](../evidence/keyboard69-after.json) · [Installed run](../evidence/keyboard69-installed.json) · [Exit frame](../evidence/keyboard69-exit.jpg)

Additional tests exercised all four ego profiles on all four short roads. At each end the vehicle could reverse. A stopped car on a branch received a following gap without an emergency clamp. A separate earlier departure put pedestrian 1003 in the exit crosswalk and correctly triggered pedestrian contact. The two keyboard trials and the automated review passed on the installed build. The full suite passed 282 of 282 tests. The 12 review checks are automated regression checks. They do not measure subjective photorealism.

## Wheels and body finish

![The scanned and rebuilt station wagon front wheel](../evidence/wheels69-pair.jpg)

In six traffic models the tires and rims were part of the same mesh as the paint. The deformed highlights on the stationary rims moved with the panels. The new meshes cut the old wheels out at the surveyed arches and model a tire shoulder, tread grooves, rim barrel, spokes, lugs, hub, disc and steered caliper. Each vehicle shares geometry and uses four instances per part. Within 22 m the renderer uses the detailed mesh. A simpler mesh retains wheel rotation farther away. The door shading now uses a local average across the two sides of the scan, with reduced weight near sharp creases.

At each 60 Hz step the simulator projects body displacement onto the midpoint heading. The rear travel for a wheel at lateral coordinate x is the signed travel minus x times the wrapped yaw change. Each front wheel also travels laterally in proportion to the wheelbase and yaw change. The visible steering angles share a turn centre. This is a rolling approximation. It does not model tire deformation or suspension. Steering is rate limited. A new track starts with a new travel history. The frame field **cars[].roll** stores front left, front right, rear left and rear right travel in metres and virtual centre steering in radians. Constant-speed bridge traffic uses its simulation clock. The parked cars keep a fixed phase.

Measurements of the lower tire arcs vary by axle, especially on the station wagon. Each vehicle uses one fitted radius, with up to 35 mm of permitted deviation from the survey. This work applies to the five passenger models and the delivery van. The bus, box truck and Q4 use their existing assets. Choose **Original scan** in **Weather & time → Traffic vehicle finish** to view the unmodified traffic meshes.

[Survey](../evidence/wheel-fit69.json) · [Side views](../evidence/wheels69-side-fleet.jpg) · [Rear quarter views](../evidence/wheels69-corner-fleet.jpg) · [Wheel details](../evidence/wheels69-detail-fleet.jpg)

## Sensor and replay checks

| Check | Result |
|---|---|
| Installed legacy geometry vs archived build | 54/54 depth, instance and RGB hashes matched |
| Installed vs staging across both profiles | 108/108 depth and instance hashes, 106/108 RGB hashes matched |
| Hub region over three close views per model | 172,224/172,224 samples had nonzero depth and the expected owner |
| Replay from first to last and back | 21 frames, 44 camera samples, 288 visible wheel matrices restored exactly |
| Keyboard comparisons between staging and installed | All 431 sampled vehicle states matched, 14/240 JPEG frames matched byte for byte |

A decoded frame comparison gives a minimum PSNR of 78.52 dB across those 240 keyboard frames. Small RGB differences remain across Chrome processes. This result cannot establish equivalence for a perception model. The six-model camera study uses controlled poses and the wheel video uses a tracking camera at an imposed 2.16 m/s. Only the junction comparison uses live keyboard physics.

The 28 timed samples per setting on the RTX 4060 include synchronous rendering and JPEG encoding for one camera in this scene. The installed median changed from **11.65 to 11.80 ms**, and p95 from **14.30 to 15.70 ms**. Staging medians were 8.25 and 9.00 ms. These measurements vary with load and exclude REFe. No new model, precision or Spark job was involved. Sub-100 ms REFe and general closed-loop capability remain open.

[Archived camera data](../evidence/wheels69-reference.json) · [Staging camera data](../evidence/wheels69.json) · [Installed camera data](../evidence/wheels69-installed.json)

## Reproduction

Use the project dependencies, Chrome, Node, FFmpeg and FFprobe. Python with NumPy, SciPy and Pillow is needed only to repeat the optional mesh survey. The installed flag selects separate output names. For the release verification those runs loaded the G drive server and simulator modules.

```powershell
node --import ./tools/test-imports.mjs --test tests/*.test.mjs
node tools/turn69.mjs --disk --ref --film
node tools/turn69.mjs --disk --film
node tools/turn69.mjs --disk --film --installed
node tools/encode-turn69.mjs --installed
node tools/wheels69.mjs --disk --ref
node tools/wheels69.mjs --disk --film
node tools/wheels69.mjs --disk --installed
node tools/encode69.mjs
node tools/review69.mjs
```
