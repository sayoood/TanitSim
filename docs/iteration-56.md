# Low-speed REFe control and replay

[Watch Stone Lane](../evidence/TaniWorld-road56.mp4) · [Read the driving results](../evidence/road56.json) · [Watch the Market repeat](../evidence/TaniWorld-repeat55.mp4) · [Camera and compute investigation](iteration-55.md) · [All seven quick-fix comparisons](iteration-54.md)

**A small numerical change no longer generates a spurious throttle request at the Stone Lane start.** The new controller still failed the unmarked-road test. Its live mixed-precision drive covered 20.88 m in 30 s, crossed the road centre and had no contact. The 100 m distance and right-half requirements both failed.

## Use it

Close the previous REFe bridge window, reopen **Start REFe.cmd** and refresh the browser. Enable **Simulation settings → REFe control → Short horizon + DDC** before driving. This selects the revised tracker. Original remains the default. To reproduce the comparison, set **Weather & time → Main signals → Near + far side**. Use the calibrated C1 preset with standard JPEGs and select synchronized REFe at 10 Hz. The tests used the A6 Sportback. The startup car remains the Q4 exterior with the A6 cabin.

The corrected tracker uses the existing camera calibration, command order, controller signs and checkpoint. The camera check in Navigator is optional. It can flag variation before the first prediction. Subsequent camera frames can still differ across launches.

## Why the first pedal request changed

The short speed estimate uses points at 0.2 and 0.6 seconds. On the first unmarked-road input the split TensorRT path predicted −0.00238 mm of forward displacement and about 28 mm of lateral displacement. Native FP32 predicted +0.29043 mm forward. The earlier tracker used the entire chord whenever the forward component was positive. That small sign change turned mostly lateral noise into a forward speed request plus rolling resistance compensation.

The [revised tracker](../tools/tracking.py) caps requested speed at twice the supported forward displacement beyond 2 mm divided by 0.4 seconds. It keeps the original chord estimate whenever the cap is inactive. A smooth cubic transition blends resistance compensation from 0.025 to 0.075 m/s. These are engineering choices for simulation. They have no effect on proposal scoring, steering geometry or emergency brake authority. This change only applies to the experimental feedback mode.

| Same inputs | First feedback tracker | Revised tracker |
| --- | ---: | ---: |
| Native FP32 throttle at Stone Lane start | 0.066810 | 0 |
| TensorRT throttle at the same start | 0 | 0 |
| Matched pedal categories against native, split compute | 41/42 | 42/42 |
| Largest absolute control difference | 0.066810 | 0.000772 |
| Exact control triplets against native | 0/42 | 0/42 |
| Largest selected XY point difference | 22.64 mm | 22.64 mm |

[Original split comparison](../evidence/split55.json) · [Repeated comparison with native predictions and both control laws](../evidence/guard56.json)

These 42 observations come from seven earlier drives, six evenly spaced decisions per drive. All 42 selected proposal indices agreed in both tests. None of the raw tensor pairs matched. The one change was in the native reference **controller** output. Model predictions remain distinct. The sample includes the observation that motivated the fix and cannot establish generalization, zero loss or an improved driving score.

On all 1,621 original mixed-precision decisions the independent reviewer found identical controls under both tracker versions. On each saved path we separately varied the 0.6 s forward coordinate by ±1 mm. [Before](../evidence/chord55.json), one pedal request moved by over one percentage point. [After](../evidence/chord56.json), none did. This sensitivity check holds the rest of the trajectory and state fixed.

## Actual closed drive

Both recordings used four fresh, calibrated 960 × 512 images per response with TensorRT FP16 vision, CUDA graphs and an FP32 planner. The browser paused simulation time between synchronized actions. The comparison plays back real front camera frames at ten frames per simulation second. The pilot provided no driving input.

| Stone Lane in 30 simulated seconds | 0.54 | 0.56 installed |
| --- | ---: | ---: |
| Distance | 21.04 m | 20.88 m |
| Minimum signed right-half margin | −1.06 m | −0.94 m |
| Contacts / traffic clamps | 0 / 0 | 0 / 0 |
| Full brake / total replies | 0 / 300 | 0 / 300 |
| Median / p95 dispatch latency | 184.4 / 193.0 ms | 187.6 / 213.2 ms |
| Responses at or below 100 ms | 0 | 0 |
| Simulation seconds per wall second | 0.412 | 0.397 |

Both laws produced identical controls on all 300 recorded paths of each run. Image inputs and trajectories first differed between runs at tick 24. The 0.16 m distance difference cannot be attributed to the controller change. The installed run recorded 1,204 camera images including the terminal set. Four ZIP parts reopened together with 601 sampled states. Reintegrating the controls at 60 Hz reproduced the stored ego states with zero observed maximum difference. [Installed run](../evidence/REFe-nav-unmarked-sportback-pane-side-boulevard-serial56-5-6-trt-graph-fast-ticks6.json)

## Replay, validation and review

The new tag is `arc-ddc-v2`. Comparisons and archive readers retain `arc-ddc-v1` for 0.54 and 0.55. The older 0.9 support archives now reopen with 381 and 351 rows. Mixed or mismatched comparison tags are rejected. The bridge accepts a comparison version only on the two comparison routes.

* [Offline archive checks](../evidence/archive56.json) used the first four-camera exposure from the [0.54](../evidence/archive56-v54.json) and [0.56](../evidence/archive56-v56.json) recordings. Native predictions shared across three commands matched three independent evaluations per recording. This is native against native.
* [Local HTTP test](../evidence/http56.json) exercised both command routes with the real PC models. On the same launch the previous tracker returned 0.06681 versus zero throttle. The revised tracker returned zero in both cases. Six invalid packets were rejected as expected.
* 216 simulator tests, five CPU controller tests and two split-attention checks passed. Independent review scored this correction and compatibility 9/10. The reviewer confirmed the three replay fixes and did not find a driving improvement. The overall sub-100 ms and reliable closed-loop driving goals remain open.

To reproduce the checks, run `npm test`, `python tools/tracking-test.py`, `python tools/chord55.py --guard`, `node tools/archive56.mjs`, `node tools/road56.mjs` and `node tools/quick-film.mjs --guard56`. With the verified local engines and checkpoint, use `python tools/split-test55.py --guard` and `python tools/archive-http56.py`. The split design runs offline on the PC. The production bridge continues using the selected single-host mode.

