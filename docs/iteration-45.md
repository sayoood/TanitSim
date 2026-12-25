# REFe at night on the snowy boulevard

[Watch all four recorded cameras](../evidence/TaniWorld-REFe-winter.mp4) · [Open the destination view](../evidence/REFe-nav-winter-serial45-0-7-trt-graph-fast-ticks24.jpg) · [See the settings](../evidence/REFe-nav-winter-serial45-0-7-trt-graph-fast-ticks24-options.jpg)

The film uses all 796 camera images from a real closed-loop mixed-precision drive in TaniWorld. The controller received four 960 × 512 C1 JPEGs per decision. Cameras ran at 10 Hz of simulated time, the planner at 2.5 Hz and physics at 60 Hz. The film shows each set once in simulated time. The 199 samples span 0 through 19.8 s inclusive. The challenge was the 101 m straight from Central Boulevard to Canal Passage at 22:18, with snow 73%, clouds 92% and fog 29%. No control correction was applied.

**The car missed the destination.** At the line the car was 2.75 m right of the intended lane centre. The allowed position error is 2.25 m. The trip ended Off route after sustained position error. The dashboard can show 0 m remaining in this case because remaining distance measures progress along the route. A distance of zero alone cannot qualify as a successful drive.

## Reducing display work

The simulation pauses its own clock while a synchronized prediction is outstanding. The old loop redrew the entire scene every 175 ms while waiting. The [updated loop](../src/main.js) redraws once to replace the last sensor image with the selected display view. It remembers the pending request and continues refreshing the instruments. Camera switches, sensor changes, quality settings, resizing, weather changes and visibility changes can request another draw. No camera or prediction is reused for another decision. The controller deadline and integration frequency are unchanged.

The [delay fixture](../tools/wait-frame.mjs) substitutes a local delayed response. During 1.1 seconds with no input, [v44](../evidence/wait-frame-44.json) performed six additional draws and [v45](../evidence/wait-frame-45.json) performed none. Both stayed at tick zero with four images and resumed at tick six. This checks responsiveness separately from engine performance.

| Measured outcome | [Previous graph drive](../evidence/REFe-nav-winter-serial44-0-7-trt-graph-fast-ticks24.json) | [Revised graph drive](../evidence/REFe-nav-winter-serial45-0-7-trt-graph-fast-ticks24.json) |
| --- | ---: | ---: |
| Duplicate display draws during 50 requests | 107 | 0 |
| First display for each request | 50 | 50 |
| Wall seconds through save | 33.96 | 31.73 |
| Simulated seconds per wall second | 0.581 | 0.624 |
| Median request latency | 269.6 ms | 220.8 ms |
| Requests within 100 ms | 0 | 0 |
| Images and recorded states | 792 and 395 | 796 and 397 |
| Right of target at the crossing | 2.86 m | 2.75 m |
| Contacts and emergency clamps | 0 and 0 | 0 and 0 |

The [paired audit](../evidence/night-audit-45.json) used every recorded command to reproduce each trajectory, the crossing and termination. Both recordings reopened in Replay. These are separate trials and have different durations. They establish the reduction in repeated display draws. Timings include the machine's load and the cost of the transport, graphics and encoding. They do not measure an isolated model speedup.

The first 192 JPEGs matched between the two runs. At tick 288, with the same pose, 51 front, 120 left, 25 right and 16 rear pixels differed on decode. The largest channel differences were 2, 2, 1 and 1 out of 255. The control changed at that tick. The first changed pose sample was tick 291. Separate browser executions have shown small image discrepancies previously. The source of this discrepancy is unresolved.

## Effect of reducing precision

The [precision audit](../evidence/route-audit-45-winter.json) evaluated all 50 revised observations with native FP32 and with TensorRT FP16 vision plus a CUDA graph and FP32 planner. The mixed replay reproduced all 50 archived choices, trajectories and actuator triples. Against the native model it matched 48 choices, zero raw outputs and zero actuator triples. Steering direction and throttle versus brake agreed on all 50 observations.

| Physics tick | Observed difference |
| ---: | --- |
| 648 | Mixed selected 24, native selected 50. Maximum waypoint separation was 0.456 m. |
| 1080 | Last decision before the destination. Maximum waypoint separation was 3.67 mm. |
| 1086 | The actual vehicle passed the destination plane outside the lane tolerance. |
| 1104 | Mixed selected 25, native selected 14. The largest waypoint separation of 1.343 m came after crossing. |

The optional FP32 review threshold of 0.0001 would have selected 16 of 50 recorded observations, including both ID mismatches. The remaining 34 had up to 37.35 mm waypoint error. That estimate assumes fixed observations. It gives no guarantee of exact outputs or arrival in a new run.

## Independent native drive

A [separate FP32 run](../evidence/REFe-nav-winter-serial45-0-7-reference-fast-ticks24.json) drove and recorded the same route with the same settings. It crossed 3.00 m to the right of the target and also ended Off route. Native FP32 therefore reproduces the failure at this operating point. These drives cannot distinguish the effects of winter imagery, the 400 ms plan hold, lane selection, the controller and the checkpoint itself. The test did not relax the destination tolerance or change the model.

The [native reconstruction](../evidence/night-native-45.json) verified 788 images, 393 states, 50 predictions and no contacts or emergency clamps. The initial four JPEGs matched the graph run. The first applied controls and subsequent poses differed. Comparing trajectories from the entire closed-loop drives would mix different inputs with different precision. The previous section uses the same observed images for both engines. Median request latency was 1,343.8 ms and the native trip achieved 0.230× real time. The revised graph run achieved 0.624×. Neither sustains ten decisions per wall second.

## Reproduce the experiment

Choose **C1 · Calibrated**, Central Boulevard to Canal Passage, **REFe · synchronized**, **Fast capture**, a 2.5 Hz planner, Standard JPEGs and a 1 GiB recording limit. Set the weather and time as above. The [browser runner](../tools/trip-refe.mjs) launches a temporary bridge on the local PC with the verified C1 checkpoint. Close only your own existing bridge before running this harness to avoid port contention. Select the configured bridge Python environment with TANI_PYTHON. The packed TensorRT plan is required for the graph test.

```text
node tools/wait-frame.mjs --before --disk
node tools/wait-frame.mjs --disk
node tools/trip-refe.mjs 0 7 410 --snow-night --revision=44 --fast --disk --engine=trt-graph --ticks=24
node tools/trip-refe.mjs 0 7 410 --snow-night --revision=45 --fast --disk --engine=trt-graph --ticks=24
node tools/trip-refe.mjs 0 7 410 --snow-night --revision=45 --fast --disk --engine=reference --ticks=24
node tools/night-audit.mjs --audit
node tools/night-audit.mjs --native
node tools/trip-refe.mjs 0 7 410 --snow-night --revision=45 --fast --disk --engine=trt-graph --ticks=6
node tools/night-audit.mjs --cadence
python -B tools/route-audit.py winter45
node tools/night-film.mjs
```

These commands regenerate the named recordings and reports in an iteration 45 checkout. The earlier display logic comes from the [archived modules](../tools/display-44.json). The [film writer](../tools/night-film.mjs) uses FFmpeg, with the original camera images placed in four quadrants and labels outside the sensor areas. The independent review assigns 80/100 with prior endurance evidence and 72.5/100 without it. Visibility, repeated vehicle finishes, sensor reproducibility and driving performance remain open.

## Changing the planner cadence

At [10 simulated Hz](../evidence/REFe-nav-winter-serial45-0-7-trt-graph-fast-ticks6.json) the graph drive reached the same destination. It passed the line 0.735 m left of centre at 9.30 m/s with no contacts or emergency clamps. The [reconstruction](../evidence/night-10Hz-45.json) checks 208 predictions, 832 JPEGs and 416 states across three parts. The median reply took 203.3 ms and the 95th percentile took 212.6 ms. None met 100 ms. The drive through save took 66.245 s for 20.767 s of simulation, or 0.313× real time. This single straight drive gives no success rate for winter or turns.

[Part one](../evidence/REFe-nav-winter-serial45-0-7-trt-graph-fast-ticks6-1.zip) · [Part two](../evidence/REFe-nav-winter-serial45-0-7-trt-graph-fast-ticks6-2.zip) · [Part three](../evidence/REFe-nav-winter-serial45-0-7-trt-graph-fast-ticks6-3.zip)
