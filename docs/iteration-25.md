# ONNX Runtime and TensorRT · 25

20 December 2026 · RTX 4060 8 GB · Windows · PyTorch 2.11.0+cu128 · ONNX 1.22 · ONNX Runtime GPU 1.26 · TensorRT 10.16.1.11

**Decision.** Leave the native FP32 driver unchanged. TensorRT reduced local latency substantially. The fastest variant still missed 100 ms on all 40 timed observations, and on one alternate command it selected a different trajectory. Reducing precision does not meet the current acceptance criteria. These are isolated PC tests. No PC engine was transferred to the Spark.

## Results

The [earlier paired benchmark](iteration-24.md) provides the exact same 40 observations and 120 command cases. The timings include local JPEG decoding, vision, the FP32 driving head and control conversion. They exclude the browser, archive reads, HTTP, alternate commands and whole-output checks. p95 is descriptive for this small sample. Each separate engine had two warm-ups. No row represents sustained driving.

| Implementation | Median ms | p95 ms | Same index /120 | Identical raw outputs /120 | Max selected XY change |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Native FP32](../evidence/pc24a-metrics.json) | 1144.17 | 1162.67 | reference | reference | — |
| [Native with parallel input](../evidence/pc25-staged-native.json) | 1144.96 | 1160.31 | 120 | 120 | 0 |
| PyTorch FP16 mixed | 419.16 | 428.45 | 120 | 0 | 4.14 mm |
| [ONNX Runtime FP32](../evidence/pc25-ort-vision32.json) | 1170.44 | 1191.94 | 120 | 0 | 0.0118 mm |
| [ONNX Runtime mixed](../evidence/pc25-ort-vision16.json) | 439.76 | 444.01 | 120 | 0 | 5.79 mm |
| [TensorRT FP32](../evidence/pc25-trt-vision32-plain-l2.json) | 1001.42 | 1033.32 | 120 | 0 | 0.0123 mm |
| [TensorRT mixed, L2](../evidence/pc25-trt-vision16-l2.json) | 200.64 | 208.90 | 118 | 0 | 685.0 mm |
| [TensorRT mixed, packed L3](../evidence/pc25-trt-vision16-packed-l3.json) | 186.52 | 193.71 | 119 | 0 | 695.5 mm |
| [Packed L3 with parallel input](../evidence/pc25-staged-vision16-packed-l3.json) | **177.44** | **181.77** | 119 | 0 | 695.5 mm |

The fastest PC result is 6.45× the speed of native FP32 and 2.36× that of mixed PyTorch in this sample. Its inverse median is about 5.64 observations/s before transport and rendering. Native parallel input did preserve all hashes and control values here, with no meaningful overall speedup. Neither result proves parity on unseen inputs.

All engines retained the 40 recorded-direction indices, yet the packed engine's largest recorded-direction waypoint displacement was 21.85 mm. The level 2 engine changed the alternate left command at Canal tick 630 and the alternate right at Orchard tick 1800. Packed level 3 still changed the Orchard case. The largest normalized control deviation was 0.06060 on packed level 3. No candidate except staged native FP32 preserved all controls. The results are sensitive to precision, batch ordering, engine tactics and platform. There is no measured equivalence of driving quality.

## Where the time goes

Four decoder workers fill distinct regions of a single pinned batch. The CPU prepares identical pixels and the GPU handles layout and scaling. The experiment explicitly verifies the camera, dynamics and calibration tensors against the serial path. Additional synchronization surrounds the vision and decoder calls to attribute their costs. Both staging passes reproduced their respective unstaged raw hashes in all 120 cases.

| Median stage, ms | Native FP32 | Packed TensorRT |
| --- | ---: | ---: |
| JPEG, staging and other inputs | 9.06 | 8.74 |
| Visual network | 1121.18 | 152.81 |
| Driving head | 14.31 | 14.65 |
| Tracking | 0.85 | 0.88 |

Individual medians need not sum to the end-to-end median. Even eliminating the entire nonvisual path would leave 152.81 ms. A second GPU can increase throughput for independent runs. Dependent closed-loop frames cannot be scheduled before the previous control and resulting simulation state exist.

## Engine design and memory

[The exporter](../tools/vision-export.py) streams each checkpoint tensor into aligned external ONNX storage. The graph fixes four RGB inputs of 512 × 960 and 1,920 output patches of width 1,024 per camera. It preserves all 24 transformer blocks, DINO normalization, four registers, class token, rotary table and Q/V rank-32 updates. Every backbone tensor must be consumed. The mixed graph keeps layer normalization, residuals and rotary arithmetic in FP32, using FP16 for dense projections, convolution and attention. Packing computes W + BA/32 before the half cast and joins three projection matrices. This changes rounding. The second build also used a different builder optimization level. The test does not isolate a causal speedup for packing.

[Engine runner](../tools/engine-test.py) · [Profiling runner](../tools/engine-profile.py) · [ONNX attention](https://onnx.ai/onnx/operators/onnx__Attention.html) · [CUDA execution provider](https://onnxruntime.ai/docs/execution-providers/CUDA-ExecutionProvider.html) · [TensorRT Python API](https://docs.nvidia.com/deeplearning/tensorrt/10.x.x/inference-library/python-api-docs.html)

ONNX Runtime accessed GPU pointers directly, disabled TF32 and disallowed CPU fallback. The CUDA arena limit was 3,670,016,000 bytes. TensorRT used strongly typed graphs, disabled TF32, bound CUDA buffers and synchronized between streams. The actual engine binaries and external weights remain private to the PC. Engine plans are GPU- and version-dependent. Only trusted locally built plans should be loaded. The project-local engine dependencies leave the original Python installation unchanged.

| TensorRT | Build s | Plan bytes | Workspace limit MiB | Context memory reported by engine MiB |
| --- | ---: | ---: | ---: | ---: |
| FP32, explicit attention | 34.03 | 1,227,401,756 | 2048 | 2081.81 |
| Mixed level 2 | 38.45 | 620,771,124 | 512 | 210.43 |
| Packed level 3 | 47.19 | 616,744,468 | 512 | 180.39 |

The FP32 fused attention build failed because no kernel was available. The decomposed version exceeded a 512 MiB workspace, with one tactic requesting 1,759,668,736 bytes. It succeeded at 2 GiB. Context memory excludes weights and other allocations. The Windows free-memory change in the raw files includes other processes and is not a peak memory measurement. Build time excludes graph export, parsing and plan serialization.

## Reproduction on the test PC

Use a private working copy containing the verified C1 checkpoint, the ten original ZIPs, the measured PC FP32 JSON and GPU dependencies under engine-deps. The exported weights and TensorRT plans are local artifacts, excluded from the Drive tree and simulator server. The following commands run the packed comparison. The same Python environment must be used for native and alternative cases.

```powershell
python tools/precision-pack.py
python tools/vision-export.py --half --packed
python tools/engine-test.py vision16-packed 3 --build
python tools/engine-test.py vision16-packed-l3 --trt
python tools/engine-profile.py vision16-packed-l3
python tools/engine-profile.py native
```

For the plain FP32 TensorRT comparison use the --plain export and vision32-plain at level 2. For ONNX Runtime use the default and --half exports and invoke engine-test.py with vision32 or vision16. The asset digests are recorded in each result. A new build may use different tactics and must be retested. The live adapter is unchanged.

