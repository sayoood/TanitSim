# TensorRT on the DGX Spark

**5.41× median acceleration with a measurable numerical change.** The 10 Hz target remains open. This test ran on GB10 under the [project constitution and run ledger](spark-manifest-27.md). It was an offline comparison. The Windows UI uses its own device-specific engine.

## What changed

I exported the C1 visual backbone at a fixed four-camera shape. Folding the LoRA matrices in FP32 before casting lets the exporter pack the query, key and value projections into one matrix multiplication. TensorRT compiled the strongly typed ONNX representation into 269 engine layers. The image backbone uses FP16 matrix operations with FP32 residual, normalization and rotary arithmetic. Image inputs and output tokens remain FP32. Pose encoding, scene compression, trajectory and scoring heads and tracking use the native path. Camera dimensions, rig and JPEGs remain unchanged. I disabled TF32.

The GB10 engine took 25.82 seconds to build. Its 596.03 MiB serialized buffer was used once in RAM. The engine reported 195.43 MiB of context memory. Maximum allocated PyTorch tensor memory reached 1,645.73 MiB. Those numbers represent different allocations. Neither figure measures total machine memory.

## Measurements

I warmed up both backends and alternated their execution order. Each observation contributed a timing for the recorded command including JPEG processing, inputs, inference and tracking. Two additional navigation commands reused the same visual tokens to test choices. The first call, camera rendering, simulator, network transport and file storage are excluded. [Raw metrics](../evidence/spark27b-metrics.json) and [monitor samples](../evidence/spark27b-config.json) are preserved.

| Engine on GB10 | Median | p95 | Median network only | Timed requests at or below 100 ms |
| --- | ---: | ---: | ---: | ---: |
| Native FP32 | 692.20 ms | 694.77 ms | 684.47 ms | 0 / 40 |
| TensorRT mixed FP16 | 127.92 ms | 129.61 ms | 120.34 ms | 0 / 40 |

The inverse median is about 7.82 observations/s. Even perfect input staging would leave a model-time gap. The next optimization target is the 24-block vision network. Stream scheduling alone cannot bridge the measured gap.

## Equivalence

The reviewer independently cross-checked the 120 cases against the previous native Spark run. All 120 native tensor digests and controls reproduced. Relative to the new native Spark run, the mixed engine matched all 120 proposal indices and the coarse steering and pedal decisions, including the 40 recorded commands. It matched zero raw tensor digests and zero exact control vectors. The largest displacement of a selected path was 45.79 mm. The largest recorded-command displacement was 36.29 mm. Maximum absolute normalized steering change was 0.002575. This sample includes 39 distinct four-camera inputs. It cannot certify zero loss on future scenes or closed-loop stability.

The Windows [ONNX and TensorRT trials](iteration-25.md) provide the comparison on the other GPU. The [live selections](iteration-29.md) retain FP32 as the default after approval to expose FP16. Numerical variation is an explicit part of the selection. See NVIDIA’s [accuracy guidance](https://docs.nvidia.com/deeplearning/tensorrt/latest/inference-library/accuracy-considerations.html) and the [PyTorch numerical accuracy note](https://docs.pytorch.org/docs/2.11/notes/numerical_accuracy.html).

