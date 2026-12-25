# Why two right turns diverged at Market

[Q4 with and without camera braking](../evidence/TaniWorld-q4-58-turn.mp4) · [A6 launch comparison](../evidence/TaniWorld-repeat58.mp4) · [Original quick fixes and six tests](iteration-54.md) · [Low-speed correction](iteration-56.md) · [Camera brake method](iteration-57.md) · [Follow-up curb investigation](iteration-59.md)

**None of the four runs passed the complete turn.** The Q4 stopped and restarted correctly once with camera braking enabled. All three unassisted drives crossed on red and hit vehicles. The assisted Q4 stopped at a reported curb contact. We investigated the accuracy of this last contact separately.

## Driving with the revised controller

All four runs used route 9 → 8, Short horizon + DDC, Near + far side signals and the calibrated four-camera rig. Each fresh launch passed the optional stationary check before driving. The browser waited for a response after each set of four 960 × 512 JPEGs. The clock advanced six 60 Hz simulation ticks per response. Only the assisted Q4 run could override either pedal. Steering came from REFe throughout.

| Car and setting | Stop line | End of test | Replies | Median / p95 | Simulation speed |
| --- | --- | --- | ---: | --- | ---: |
| A6 launch A | Red at tick 571 | Vehicle 350 at 54.07 m | 113 | 193.7 / 204.0 ms | 0.323× |
| A6 launch B | Red at tick 574 | Vehicle 350 at 54.23 m | 113 | 189.8 / 199.2 ms | 0.327× |
| Q4 alone | Red at tick 582 | Vehicle 351 at 58.01 m | 123 | 198.5 / 207.3 ms | 0.299× |
| Q4 with camera brake | Green at tick 1187 | Promenade curb at 54.99 m | 348 | 185.6 / 203.4 ms | 0.369× |

The assisted Q4 started braking at tick 450, held 3.55 m before the line and released on green at tick 972. It remained below 0.1 m/s on red for 5.5 seconds. The brake changed 87 pedal commands. At 12.9 seconds the camera showed a pedestrian crossing while REFe requested about 11% throttle. The brake applied about 8% braking. Two emergency traffic clamps occurred in the unassisted Q4 run and none in the other drives. The first Q4 image and trajectory differences preceded intervention, so the pair cannot measure the causal effect of the brake alone.

[A6 hashes and outcomes](../evidence/repeat58.json) · [Q4 controls and interventions](../evidence/q4-58-turn.json) · [Q4 Navigator settings](../evidence/Assist58Check-q4-pane-side-boulevard-serial58-9-8-trt-graph-fast-ticks6-options.jpg)

None of 697 replies met 100 ms. The videos use recorded front camera images at 10 Hz in simulation time and hold the final frame after each drive terminates. The table gives browser response times. Simulation speed includes the recording save. The PC runs Chrome using ANGLE D3D11 on an RTX 4060, with TensorRT mixed precision vision, CUDA graphs and an FP32 planner. A ran from staging and B used the installation. Both Q4 runs used the installation. The Spark status check found an active shared GPU workload. This iteration launched no remote job and created no remote files, services or leases.

## Where the A6 launches diverged

* The first camera set, the winning path and all controls agreed. The front, right and rear images first changed at tick 6, or 0.10 s. Ego motion, navigation, calibration and simulated actors still agreed at that tick.
* Path coordinates, steering and throttle first differed at tick 6. The first sampled scene difference was tick 9. The winning index first changed at tick 48. Only 5 of 452 individual JPEGs and 87 of 113 proposal indices matched across the drives. Each launch received 113 right commands.
* At 9.4 s the camera still saw red, speed was about 24 km/h and the brake was released. The collisions occurred at ticks 673 and 677. Reintegrating the saved commands and reopening both ZIPs succeeded separately for each run.

### One observation with all input combinations

At tick 6 only 120 of 1,966,080 decoded pixels differed. All channel differences were at most 1 on an 8-bit scale. Keeping ego motion and navigation fixed, the [offline experiment](../tools/sensitivity58.py) substituted every combination of three differing views and processed all four images per query. Both mixed-precision end cases reproduced their recorded path, score, DDC, winner and controls exactly. Each engine independently repeated its own results in reverse order.

| Images from launch B in an otherwise unchanged A packet | Different pixels | Maximum predicted XY shift, mixed | Maximum predicted XY shift, native FP32 |
| --- | ---: | ---: | ---: |
| Front | 62 | 0.578 mm | 0.0315 mm |
| Right | 25 | 0.162 mm | 0.0076 mm |
| Rear | 33 | 0.738 mm | 0.0039 mm |
| Front, right and rear | 120 | 0.483 mm | 0.0309 mm |

The left JPEG was identical. Each column measures the largest Euclidean change across predicted waypoints against A within that engine. Changes need not add linearly. Between engines, the 8/8 winners agreed on proposal 52 but 0/8 control triples matched exactly. The largest mixed versus native waypoint error was 2.734 mm. This sample establishes sensitivity at an early moving observation. It cannot establish an overall accuracy rate, a cause of contact or zero loss. [All eight combinations and controls](../evidence/sensitivity58.json)

## Display behaviour and isolated rendering

During an unpaused, synchronized wait, the browser holds the already displayed view, avoids rewriting the frozen instruments and updates the SYNC label only when necessary. New camera captures and explicit view or resize events still repaint. The next observation always renders fresh sensor images. Calibration, sampling rate and input precision stayed unchanged.

The [browser test](../evidence/hold58.json) used a delayed recorded reply. There was one visible paint while waiting at tick zero, one on switching to Drone and one on resizing. The reply arrived while paused. Resuming issued a fresh four-camera request at tick 6. Manual takeover then resumed the ordinary clock. Paused rendering follows the normal interactive display path.

The separate [fixed-input test](../tools/drive58.mjs) fed the same 110 archived commands from build 0.57 to a private browser tab. It checked the tick, navigation command and ego coordinates and hashed every newly captured JPEG. This measures rendering with recorded commands. It yields no new REFe decisions. All rows below used ten preparatory sets and a simulated response delay of 185 ms.

| Display behaviour | JPEG differences against direct render | Differences against older live archive |
| --- | ---: | ---: |
| [Previous build](../evidence/drive58-warm-slow.json) | 150 / 440 | 155 / 440 |
| [Suppress only waiting dashboard redraw](../evidence/drive58-quiet.json) | 141 / 440 | 150 / 440 |
| [Avoid repeated SYNC writes and wait-time FPS counter](../evidence/drive58-stable.json) | 30 / 440 | 73 / 440 |
| [Early return experiment](../evidence/drive58-suspend.json) | 1 / 440 | 45 / 440 |
| [Build 0.58 display hold](../evidence/drive58-hold.json) | 4 / 440 | 48 / 440 |
| [Repeat including last response and impact](../evidence/drive58-terminal.json) | 0 / 440 | 46 / 440 |

These counts come from individual trials with separate browser launches. The early experiments ended after collecting the last camera set at tick 654. The final pass also applied the last response and verified contact at tick 658 after 54.2154 m. The direct reference was [a fresh render of fixed poses](../evidence/motion58-a.json). Across seven passes including [paced](../evidence/motion58-b.json) and [animation-frame](../evidence/motion58-c.json) variants, all direct JPEGs agreed. Five of those passes measured lossless RGBA and matched on that too. The evidence supports lower variation in the controlled test and leaves the source of residual pixel variation unresolved.

## Comparing future recordings

Run from the project directory with Node. Supply all numbered ZIP parts for the first recording, a double dash and all parts for the second.

```powershell
$a = Get-ChildItem evidence/Check58-sportback-*-9-8-trt-graph-*.zip
$b = Get-ChildItem evidence/Check58-sportback-*-9-8-repeat-trt-graph-*.zip
node tools/compare-drives.mjs $a.FullName -- $b.FullName
```

[The comparator](../tools/compare-drives.mjs) uses Replay validation, checks the session starts at tick zero, aligns by simulator tick, compares rig, configuration and recorded engine attributes and verifies the controller on saved paths. It counts missing samples separately. A null first difference means the field agreed across the samples. In review mode it checks the actual backend per decision. Identical samples refer only to the compared fields and end record, excluding wall time and session IDs.

Build 0.58 passed 229 automated tests. Independent CPU review scored the display hold 8/10 and the measurement work 8.5/10. The reviewer rehashed the four A6 ZIPs and checked pixel counts and saved deltas. We corrected unmeasured totals to null, tested the final response, added per-decision backend comparisons, and extended the sensitivity script to search all parts and reject failed reverse repeats.
