# TensorRT warm-up and precision tests

20 December 2026 · RTX 4060, 8 GB · Windows · C1 · TensorRT 10.16.1.11

## Set up a run

1. Open **Start TaniWorld.cmd** and **Start REFe.cmd**. Keep the two windows open. The ordinary REFe bridge defaults to native FP32. It also exposes two per-request FP16 choices on the configured PC.
2. While in Manual, choose **Cameras → C1 · Calibrated** or leave the default, which selects the pinhole C1 rig for REFe. Then open **Settings → REFe engine**. For a speed trial choose **FP16 + CUDA graph** and press **Warm up engine**. Repeat after changing rig. [Settings preview](../evidence/applied-trt-graph-settings.jpg).
3. For an auditable drive press **N** and choose **Central Boulevard → Canal Passage**, **REFe · synchronized**, the desired engine, **Fast capture** and **Up to 1 GiB**. Press **Drive & record**. In the matched run all three clips reopened together. [Run results](iteration-31.md).
4. For interactive evaluation use **Manual + shadow** to keep driving yourself. In **External · live**, the simulator brakes on stale commands. This is currently frequent. Choose **Live & shadow display** before recording. This setting changes the display budget only. Capture and simulation remain scheduled independently.

The selected engine remains active on the current page. **Bridge default** delegates to the available bridge. An explicit choice requires a matching reply. See the [mode table and installation requirements](iteration-29.md). The optional **Start REFe Preview.cmd** launcher uses a separate approximate BF16 path. It cannot run alongside the regular launcher on the same port.

## Warm-up

The new POST /prepare operation is restricted to the same loopback origin and TensorRT engine checks as the C1 driver. It transmits the four calibration records, accepts no JPEGs, uses blank input and a straight command, and checks for finite outputs. It returns engine identity only. No command enters the driving loop. The model still gets fresh data for every inference. The calibrated browser warm-up took 1,152 ms on the first attempt. On a distinct instrumented run, the first real observation after warm-up took 240.94 ms with direct TensorRT and 184.10 ms with graph replay. This does not guarantee a live deadline.

[Measured results](../evidence/runtime-30.json) cover 40 timed observations with two additional commands for each. Both modes reproduced all 120 raw digests, controls and selected paths from the earlier packed PC engine. Both differed from the native FP32 control vector on all 120 cases. One alternate right command at Orchard tick 1800 selected a different proposal. Measured direct latency was 178.70 ms median and 183.79 ms p95. Graph replay measured 177.88 and 181.82 ms. Graph replay was faster on 26 of 40 timed pairs. The median paired advantage was 0.54 ms. The two options are close in speed.

## Alternative engines

All tests retain the 24-block image network and native FP32 driving head. This table uses the same standard serial input path in the [offline harness](../tools/engine-test.py), separately from the warmed bridge above. Timings cover decoding through tracking, excluding HTTP, rendering and recording. Each row represents a separate run. The two size tests resample the four decoded 960 × 512 images on the GPU with area interpolation before the model. The exporter regenerates the positional grid and patch geometry. All four cameras still feed the model.

| Configuration | Median / p95 ms | ≤100 ms /40 | Matching native indices for recorded directions /40 | All indices /120 | Maximum selected XY change on recorded directions |
| --- | ---: | ---: | ---: | ---: | ---: |
| [960 × 512 L3](../evidence/pc25-trt-vision16-packed-l3.json) | 186.52 / 193.71 | 0 | 40 | 119 | 0.022 m |
| [960 × 512 L5](../evidence/pc25-trt-vision16-packed-l5.json) | 191.33 / 197.23 | 0 | 40 | 119 | 0.035 m |
| [720 × 384 L3](../evidence/pc25-trt-vision16-packed-g24x45-l3.json) | 111.39 / 121.97 | 0 | 24 | 76 | 2.424 m |
| [480 × 256 L3](../evidence/pc25-trt-vision16-packed-g16x30-l3.json) | 66.23 / 73.68 | 40 | 16 | 47 | 5.824 m |

L5 used the same exported ONNX and weights as L3. It took 195.08 s to build. Although the two builds selected the same 120 indices, all raw digests and control vectors differed. L5 was slower on 32 of 40 observations. The installed engine remains L3. Neither size experiment is selectable. The fastest changed the pedal action from acceleration to braking on the right command at tick 240 of an Orchard sample. Its lower latency fails the quality requirement. The size trials partly overlapped other PC work, so repeated isolated runs would be necessary for fine timing comparisons.

The [Spark study](iteration-27.md) remains the GB10 measurement. A new read-only status check at 11:46 Berlin time showed the same constitution SHA-256, SHARED mode and another project's active training lease. No new Spark job, unit, lease, service, transfer or deletion occurred during these PC experiments. The adjacent REFe Edge pilot report describes a six-view auxiliary vision stack and a separate scorer. Its latency and scorer agreement cannot be transferred to this four-view planner.

## Reproduction

Use the trusted Python environment and local fixture described in [the earlier study](iteration-25.md). Run `python -B tools/runtime_check.py --prepare` for the packed parallel path. For example, `python -B tools/vision-export.py --half --packed --three-quarters` prepares the 24 × 45 grid. Then run `python -B tools/engine-test.py vision16-packed-g24x45 3 --build` and `python -B tools/engine-test.py vision16-packed-g24x45-l3 --trt`. The half-size trial uses --preview and g16x30. Building a new plan does not alter the installed engine. Treat each build as a separate numerical candidate.

