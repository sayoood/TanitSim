# Configurable REFe planning rate

[Watch four drives side by side](../evidence/TaniWorld-REFe-rates.mp4) · [See the Navigator settings](../evidence/REFe-nav-0-7-trt-graph-fast-ticks18-options.jpg) · [Compare runs and file hashes](../evidence/cadence-34.json)

## Choosing a mode

Start **Start TaniWorld.cmd** and **Start REFe.cmd** on the configured PC. While in Manual, choose **Cameras → C1 · Calibrated**. Under **Settings → REFe engine**, select **Native FP32** for baseline analysis, **TensorRT FP16** for mixed precision, or **FP16 + CUDA graph** for repeated execution on the GPU. **Bridge default** follows the selected bridge, which starts in native FP32 with the regular launcher. An optional **Warm up engine** button is available for TensorRT. [Engine setup](iteration-30.md).

Press **N**. For this comparison choose **Central Boulevard → Canal Passage**, **REFe · synchronized**, **FP16 + CUDA graph**, **Fast capture** and **Up to 1 GiB**. Set **Sync planner**, then choose **Drive & record**. The rate is also available in Simulation settings. It is locked during recording, replay and active trips. Live and shadow retain their existing schedules. The selection applies to this page.

- **10 Hz** is the original planner interval and default. Use it for baseline comparison.
- **5 Hz** holds the command for 200 ms. It completed this example with the smallest peak route deviation.
- **3⅓ Hz** holds it for 300 ms.
- **2.5 Hz** holds it for 400 ms. It was fastest on this short route. Longer holds can materially change steering, braking and collisions.

All four options preserve 60 Hz simulation, 20 Hz recorded state and 10 Hz camera capture. In synchronized mode the simulation waits for a new plan before advancing. **Fast capture** processes the next interval in one batch, checking contacts every physics step. **Display steps** animates those steps after inference returns. Both use a fresh four-camera packet, ego motion and route command at each chosen decision instant. Intermediate camera frames go to recording without invoking the planner.

## PC results on one 101 m straight route

Each run used all four 960 × 512 calibrated inputs and the same FP16 vision engine with FP32 driving head. Timings start at the Drive & record click and end after saving. Chrome startup, initial world load, starting the bridge, ZIP export and Replay are excluded. The initial inference and clip rotations are included. Each row is a separate trial. The numerator is simulated time.

| Planner | Decisions | JPEGs | Simulated / wall s | Capture speed | Reply median / p95 ms | Replies later than interval |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [10 Hz](../evidence/REFe-nav-0-7-trt-graph-fast-ticks6.json) | 249 | 996 | 24.82 / 65.61 | 0.378× | 197.3 / 207.1 | 249 |
| [5 Hz](../evidence/REFe-nav-0-7-trt-graph-fast-ticks12.json) | 116 | 924 | 23.08 / 34.65 | 0.666× | 201.5 / 210.2 | 68 |
| [3⅓ Hz](../evidence/REFe-nav-0-7-trt-graph-fast-ticks18.json) | 79 | 940 | 23.45 / 26.96 | 0.870× | 201.2 / 238.2 | 4 |
| [2.5 Hz](../evidence/REFe-nav-0-7-trt-graph-fast-ticks24.json) | 60 | 952 | 23.72 / 19.63 | **1.208×** | 188.3 / 202.2 | 1 |

The comparison uses linear interpolation for percentiles from raw replies. The browser logs use discrete order statistics. At 2.5 Hz one reply took 1,136.7 ms. None of the 504 replies across all runs met 100 ms. The 1.208× figure is average synchronized dataset generation speed on one scene. It does not establish a sustained wall-clock driving loop, live deadlines or 10 Hz inference.

| Planner | Peak route error | Speed at gate | Peak deceleration | Strong braking events |
| --- | ---: | ---: | ---: | ---: |
| 10 Hz | 1.187 m | 6.99 m/s | 9.71 m/s² | 3 |
| 5 Hz | 0.430 m | 8.26 m/s | 9.65 m/s² | 2 |
| 3⅓ Hz | 0.973 m | 8.01 m/s | 9.67 m/s² | 2 |
| 2.5 Hz | 1.325 m | 6.23 m/s | 9.25 m/s² | 2 |

All four runs crossed the gate in motion. There was no commanded destination stop. No contacts or emergency clamps occurred. The 10 Hz trial had two center or median margin alerts. Hard braking occurred at all rates. The different trajectories show why rate must be recorded with the model configuration. Each run used only straight commands. Earlier [FP32 comparisons](iteration-31.md) and [the alternate-command mismatch](iteration-33.md) remain relevant. No zero-loss conclusion follows from destination success.

## Reproduction and review

Run `node tools/trip-refe.mjs 0 7 410 --fast --disk --engine=trt-graph --ticks=24` with the project CUDA interpreter in TANI_PYTHON, the configured engine installed and the ordinary bridge closed. Repeat with 18, 12 and 6. Then run [the route verifier](../tools/cadence-proof.mjs) followed by [the film encoder](../tools/cadence-film.mjs) using Node. The film aligns actual front images by simulation tick. The last image holds with an explicit label once a run finishes. The rate above each pane is the planner rate. The speed multiplier reports how fast the run was captured. BRAKE indicates an applied brake input above 0.05.

Replay accepts all three matching ZIPs together. For the 2.5 Hz run use [part 1](../evidence/REFe-nav-0-7-trt-graph-fast-ticks24-1.zip), [part 2](../evidence/REFe-nav-0-7-trt-graph-fast-ticks24-2.zip) and [part 3](../evidence/REFe-nav-0-7-trt-graph-fast-ticks24-3.zip). Press **I** to see the engine, planner rate and camera frequency.

The verifier imported each session in reverse file order. Reapplying every command at 60 Hz reproduced 1,904 state samples over 5,704 physics ticks. The maximum pose discrepancy was less than 10⁻¹³. Review found that an edited recording could conceal a missed request. The importer now checks timing, held controls, prior-part responses, steering rate, pedal application and offline endings. Manual cancellation while paused remains valid. These checks detect inconsistencies. They do not authenticate the recording. The regression suite passed 145 tests.

[Installed UI check](../evidence/installed-34.json) · [Installed Replay](../evidence/installed-route-34.jpg). A separate browser session loaded the installed project on G with the REFe bridge intentionally stopped. The local availability probes failed as expected. All four rate options remained selectable in Manual, the new control was disabled in live and shadow, and the Navigator action fit the tested windows down to 1280 × 720. The three 2.5 Hz ZIPs opened in order 3, 1, 2 and the inspector identified both clocks.
