# 72 · Restarting the Q4 from the crossing

[Watch both builds with the same keys](../evidence/TaniWorld-standing72.mp4) · [See the stopped position](../evidence/standing72-installed-8340.jpg) · [Inspect tire clearance](../evidence/clearance72.json) · [Compare the logs](../evidence/review72.json)

![The previous Q4 stops and the updated Q4 continues on the same keystrokes](../evidence/standing72.jpg)

**Save an active recording and reload TaniWorld 0.72.0.** The Q4 uses the new corner check automatically. W or Up applies power, and D or Right steers right. For an actual contact, release the accelerator, straighten the steering and check behind the car. At rest tap X and use W to reverse. Stop and tap X again for Drive. P resumes an explicitly paused simulation.

## Reproduction on Central Boulevard

The screenshot shows the Q4 across the zebra with Drive selected, zero speed and a green light at 02:19. The original key log was unavailable. I reconstructed a nearby position by driving the Q4 from the default start, stopping it on the crossing and leaving the simulation running with default traffic. The clock reached 02:19 at 53.33 m trip distance, x = 7.119 m east, z = −51.107 m and heading 54.22°. Starting there, the old build stayed stuck with the accelerator held for the rest of the test.

The [Chrome test](../tools/standing72.mjs) delivered W, D and S to the application keyboard handler. It advanced the simulation at 60 ticks per simulated second, with no repositioning, guard overrides, pauses or traffic edits. The comparison starts 0.6 s before the restart and ends four seconds after it. Inputs and initial state match across the two runs.

| Measurement | [0.71](../evidence/standing72-old.json) | [Installed 0.72](../evidence/standing72-installed.json) |
|---|---:|---:|
| Accelerator requested after restart | 100% | 100% |
| Distance travelled in 4 s | 0.35 m | 33.08 m |
| Final speed | 0.00 m/s | 16.27 m/s |
| Final east position | 7.40 m | 39.17 m |
| Contact onsets | 1 | 0 |
| Emergency traffic clamps | 0 | 0 |

This deliberately tight full-power test goes above the displayed 50 km/h limit. It exercises keyboard control and collision detection. It does not evaluate REFe, safe driving, pedestrian yielding or traffic law compliance. This reproduction demonstrates a mechanism that fits the screenshot. Different approach angles can lead to real tire contact.

## What blocked the car

The [earlier road-boundary fix](iteration-69.md) allowed the car to enter the side road. A second problem remained at the rounded corner. The collision code treated the Q4's entire width, including mirrors, as a rectangle down to ground level. A corner of this rectangle overlapped the sidewalk ahead of the actual wheel. The simulator rejected the next pose, set speed to zero and tried the same blocked advance again.

The [geometry review](../tools/clearance72.mjs) uses the recorded pose at the first rejection, the rendered pavement outline and the tire profiles derived from the Q4 model. It runs separately from the simulator's contact routines. At tick 8365 the front-right corner of the rectangular envelope was over paving. The closest tire was **428 mm clear** of its edge. Along the corrected path the smallest distance in 74 samples at 30 Hz was **9.6 mm**, at tick 8396. These are geometric measurements on a rigid simulated vehicle. The minimum between sampled times and the behavior of a loaded tire in real driving may differ.

## What changed

- [Short street contact](../src/side-streets.js) checks the four measured rolling tire profiles, with front steering rotation, against each rounded corner. The Q4 body clears this model's 151 mm high tile. This applies to both corners of the four short roads. The normal full body envelope remains at gates, parking, upright signal supports and the straight sidewalk beyond the corner tile. Other vehicle models retain their previous checks.
- [Steering and contact response](../src/sim.js) restores the prior clear steering angle when a rejected steering movement would push a tire into the corner at rest. The HUD identifies the tire on a profiled contact. Genuine collisions still stop the vehicle and remain in the impact log. The separate Q4 Promenade setting still governs the two through-road entrances.
- [Tests](../tests/standing72.test.mjs) include a path with tire clearance, earlier full steering that hits the front-right tire, reverse recovery, mirror symmetry, steering at rest, solid signal posts, straight curbs, parking areas and road closures. Tire compliance and crossing a curb under power are outside the contact model.

## Installed verification

All 290 tests passed in staging and in the G drive installation. The local server on port 4173 returned matching SHA-256 digests for the installed build file, main application, simulator, short street and turnaround logic, railway module and enamel map. The [live browser test](../evidence/roll72-installed.json) also exercised [W + D](../evidence/roll72-installed-w-exit.jpg) and [Up + Right](../evidence/roll72-installed-ArrowUp-exit.jpg) with the normal browser clock and a pause at speed. Both runs reached 26.17 m east with zero contacts.

All logged states in [staging](../evidence/standing72-stage.json) matched the installed stop-and-restart run. Of 139 corresponding JPEG frames, 15 were byte-identical. FFmpeg reported mean SSIM 0.9999994 and minimum 0.999997 across all 139 pairs. This measures repeatability only. The [encoder](../tools/encode72.mjs) checks each JPEG digest and the complete timestamp sequence before creating the 30 fps video. No inference mode changed. See the [previous PC measurements](iteration-70.md) for REFe latency and numerical differences.

### Reproduce

Run these commands from the project with Chrome, the Node dependencies, FFmpeg and ffprobe available. The comparison uses the [archived modules](../tools/display-71.json). The installed flag labels a run launched from the installation. Browser commands write their own local evidence.

```powershell
node --test tests/*.test.mjs
node tools/standing72.mjs --disk --ref
node tools/standing72.mjs --disk
node tools/standing72.mjs --disk --installed
node tools/roll72.mjs --disk --installed
node tools/clearance72.mjs
node tools/encode72.mjs --installed
```
