# 67 · What vehicle surfaces change in REFe

[Explore original and revised images with REFe outputs](../evidence/TaniWorld-REFe67.html) · [Download all four cameras](../evidence/surface-packets67.zip) · [Review the actual response data](../evidence/surface-inference67.json) · [Review the pilot motion](../evidence/pilot67.json)

![The largest change in the paired native test](../evidence/surface-review67.jpg)

## Finding

One visible difference matters at the green light. At 23.5 s, the Q4 is moving at 1.4 km/h about 7.3 m behind the wagon, measured centre to centre. Four seconds ahead, the original render led native FP32 to predict 12.03 m forward. The revised render led it to predict 10.30 m. The Q4 route pilot actually travelled 6.77 m forward. Both predictions ran long.

This comparison changes the [vehicle finish package](iteration-66.md) across the fleet. It includes the plate fit, glass, light geometry and response, panel finish and road dust. It cannot attribute a change to any individual material. The route pilot drove one straight approach. REFe evaluated still observations offline with its four cameras, ego and command, without access to the pilot's future or actor data. The review viewer shows the front image. Each response used all four cameras.

### Matched observations

At each of 24 simulation ticks, Chrome rendered two sets of four 960 × 512 C1 Brown–Conrady cameras with fixed scene state, alternating which finish rendered first. Fourteen poses included an illuminated brake signal. Six additional repeats returned identical JPEG bytes in all 24 camera comparisons and identical raw native model output digests on all six poses. All four JPEGs differed between finishes at each of the 24 poses.

Native FP32 changed the top trajectory in 6 of 24 comparisons. All 24 retained their pedal category. Two steering values crossed zero, both within 0.002 normalized units of centre. The maximum absolute control change was 0.02011. The largest distance between corresponding selected waypoints was 1.730 m.

The motion check reproduced all 24 speeds, accelerations, yaw rates, steering angles, lead speeds and distances to within 1e-8. Lead lamp and signal states matched. The comparison uses the rear axle, 20 samples spaced by 0.2 s, and Euclidean errors in the initial forward and left frame. Pilot history extends to 29.9 s. It had zero detected contacts or emergency clamps. The predictions overlap in time.

| Native FP32 deviation from the route pilot | Original | Revised | Revised closer |
|---|---:|---:|---:|
| At one second | 0.224 m | 0.217 m | 14/24 |
| Mean across the 20 waypoints | 1.852 m | 1.833 m | 7/24 |
| At four seconds | 5.536 m | 5.431 m | 10/24 |

The improvement in the mean is concentrated in a few observations. The pilot also waits for room beyond the intersection. At 25 s REFe predicted 21.86 m forward on the revised render. The pilot travelled 5.69 m in four seconds. At 28 s it was stopped on green while the lead wagon occupied its exit clearance envelope. Removing just the lead from the diagnostic clearance query changed the answer to clear. The actual run kept the lead and resumed by 28.5 s. Treat these differences as sensitivity to appearance and driving policy. They do not establish that either finish improves real-world driving.

## Precision experiment on the RTX 4060

The [isolated matrix operations](../evidence/gemm67.json) were promising. Summed medians scaled to 24 blocks fell from 158.0 ms at FP16 to 79.1 ms with preconverted FP8 inputs. This calculation omits the rest of the model. The [FP8 engine profile](../evidence/trt33-vision67-fp8-l3.json) measured 154.36 ms for the full vision pass alone on synthetic input. Fused attention remained expensive. The profile does not establish a hardware instruction type for each layer.

I used [explicit quantization in TensorRT](https://docs.nvidia.com/deeplearning/tensorrt/latest/inference-library/work-with-quantized-types.html) and the [ONNX operator guide](https://docs.nvidia.com/deeplearning/tensorrt/latest/reference/onnx-opset-guide.html). These PC-only engines add scalar E4M3FN quantize and dequantize pairs to the inputs and weights of either 96 vision projections or the 48 feed-forward projections. The rest of the mixed graph and FP32 planning head remain unchanged. Eight native observations provided [activation ranges](../evidence/scales67.json), using 1.125 × maximum absolute value divided by 448. Weight scales use the maximum absolute value divided by 448. The graph uses the original full-resolution patch grid. No change was made to the live engine allowlist, native model or checkpoint.

### Earlier recordings, held out by frame

The [earlier FP32 reference](../evidence/pc24a-metrics.json) contains 40 observations. Excluding the eight calibration frames leaves 32. These share source sequences with calibration. This is a frame holdout within the same recordings. The archived ranking and controller were used. Each of three commands uses the same visual tokens. Only the recorded command includes image preparation and is timed. Tests alternate engine order and exclude the browser, transfer, queue and JPEG encoding. The two pairs were timed separately. Counts include the two extra command probes per frame.

| Engine and test | Median / p95 | Same proposal vs native | Same steering sign | Largest waypoint difference |
|---|---:|---:|---:|---:|
| Mixed FP16, first pair | 186.49 / 192.20 ms | 95/96 | 96/96 | 0.696 m |
| [FP8 projections](../evidence/holdout67-fp8.json) | 181.98 / 184.87 ms | 88/96 | 94/96 | 11.146 m |
| Mixed FP16, second pair | 186.82 / 192.19 ms | 95/96 | 96/96 | 0.696 m |
| [FP8 feed-forward only](../evidence/holdout67-mlp8.json) | 188.44 / 191.50 ms | 87/96 | 93/96 | 11.084 m |

All values were finite. None of the candidate raw outputs matched native bit for bit. Using only the 32 recorded commands, mixed FP16 matched all 32 proposal indices with a maximum waypoint discrepancy of 0.022 m. The two FP8 variants matched 28 and 27. The 11.146 m discrepancy occurred on a recorded straight command at Canal tick 240.

### New Q4 approach with steering feedback and DDC

Each median and p95 below covers 48 complete offline observations from the two finishes. The accuracy columns use the 24 revised observations against the current native model. These sequential runs are separate from the alternating test above.

| Path | Median / p95 | Same proposal | Largest waypoint difference |
|---|---:|---:|---:|
| Native FP32 | 1177.37 / 1193.05 ms | reference | reference |
| Installed mixed FP16 | 189.46 / 194.62 ms | 24/24 | 0.014 m |
| Experimental FP8 projections | 185.29 / 188.69 ms | 17/24 | 1.433 m |
| Experimental FP8 feed-forward | 189.13 / 192.28 ms | 22/24 | 1.337 m |

**Decision.** Neither candidate qualifies. No timed packet reached 100 ms. Keep native FP32 for the strict path and the existing user-selected mixed mode for faster trials. Spark was in shared mode running a leased extraction workload. This experiment ran entirely on the PC.

## Reproduction

The input archive and reports can be reviewed without weights. With Playwright and Node installed, run the last three commands to check the pilot and rebuild and test the offline viewer. Use the 0.66 simulator to reproduce the original capture. The inference scripts require the private C1 checkpoint, the original local spark-samples24.zip fixture, the verified mixed export and installed PC engine, PyTorch 2.11.0+cu128, ONNX 1.22 and TensorRT 10.16.1.11 on the RTX 4060. Keep private engine-work and engine-deps on local storage. Engine generation may produce different timings and engine digests.

```powershell
node tools/surface-packets67.mjs --disk
python tools/gemm67.py
python tools/scale67.py
python tools/quant67.py --variant fp8
python tools/engine-test.py vision67-fp8 3 --build
python tools/holdout67.py fp8
python tools/trt-layers.py vision67-fp8-l3
python tools/quant67.py --variant mlp8
python tools/engine-test.py vision67-mlp8 3 --build
python tools/holdout67.py mlp8
python tools/surface-inference67.py fp8 mlp8
node tools/pilot67.mjs
node tools/view67.mjs
node tools/check-view67.mjs
```
