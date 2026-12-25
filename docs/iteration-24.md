# Four-camera precision experiment · 24

[PC results](../evidence/pc24a-metrics.json) · [Spark results](../evidence/spark24a-metrics.json) · [Spark manifest](spark-manifest-24.md) · [Method](../tools/precision.py)

**Decision.** Keep native Windows FP32 as the reference. Reduced precision can shorten inference time, but no tested reduction preserved all outputs. A change in the selected trajectory or in steering is meaningful to a closed loop. A repeated index alone says little about quality. The experiment neither certifies safety nor measures a change in real driving success rate.

## Results

Each latency column covers 40 timed observations. Matches count all 120 command cases on that device. The last column is the worst Euclidean distance over corresponding selected waypoints in the horizontal plane. All 120 outputs per variant passed finite-value checks. No packet completed within 100 ms.

| Device | Vision | Median ms | p95 ms | Within 400 ms | Same index | Exact controls | Worst XY delta |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| RTX 4060 | Native FP32 | 1144.17 | 1162.67 | 0 | reference | reference | — |
| RTX 4060 | FP16 mixed | 419.16 | 428.45 | 0 | 120 | 0 | 4.14 mm |
| RTX 4060 | BF16 mixed | 419.49 | 426.99 | 0 | 117 | 0 | 676 mm |
| RTX 4060 | TF32 allowed | 870.46 | 882.68 | 0 | 120 | 0 | 1.81 mm |
| RTX 4060 | FP32 in two pairs | 1129.51 | 1146.79 | 0 | 120 | 0 | 0.0115 mm |
| GB10 | Native FP32 | 697.73 | 705.57 | 0 | reference | reference | — |
| GB10 | FP16 mixed | 289.69 | 291.80 | 40 | 120 | 0 | 5.02 mm |
| GB10 | BF16 mixed | 289.80 | 291.68 | 40 | 116 | 0 | 688 mm |
| GB10 | TF32 allowed | 459.65 | 462.80 | 0 | 120 | 0 | 2.40 mm |
| GB10 | FP32 in two pairs | 685.19 | 693.06 | 0 | 120 | 2 | 0.0077 mm |

The 40 recorded directions kept the same selected index across all variants. Under BF16, three alternate right commands at the roundabout changed proposal 59 to 13 on both devices, and one alternate left at Canal changed 21 to 31 on the Spark. On the alternate straight command at stopped tick 1674, BF16 changed which side of the nominal launch threshold 0.13/4.3 the throttle landed on. The threshold does not model drag or the experimental resistance law. These are command sensitivity tests. They do not prove a crash or a failed journey.

FP16 had the best trade-off among reduced PyTorch modes. It retained every proposal index and had full-set maximum normalized control deltas of 0.000255 on the PC and 0.000313 on the Spark. All non-reference variants changed all 120 raw tensor digests on their respective device. FP32 on the Spark also differed from FP32 on Windows on all raw digests despite matching indices. Maximum cross-device waypoint distance was about 0.0191 mm. All 31 available recorded selected predictions, controls and scores matched the PC FP32 rerun exactly. The FP32 self-comparison in the raw files is just the baseline. The duplicate view gave all three identical hashes within each device and variant.

## What was measured

The private fixture uses 40 synchronized observations sampled from ten existing recording parts, 39 distinct four-camera image sets, 15 below 0.1 m/s, 24 recorded straight instructions, 16 recorded right instructions and no recorded left instruction. Earlier and experimental physics runs share their first observation. For every input the recorded command runs first. The same image features then feed the other two instructions. This produces 40 recorded-direction results and 80 alternate commands. No new history is invented. Seven shadow observations had no scheduled reply because the planner was busy, and two were pending at stop.

The four 960 × 512 JPEGs are decoded locally, converted to contiguous tensors and synchronized. Time includes preprocessing, model execution, the selected trajectory and pedal/steering calculation. It excludes reading the archive, whole-output hashing, final finite audit, IPC and browser rendering. There is one warm-up per mode, rotated mode order and one timed measurement per packet. The percentiles are descriptive. A single loaded high-water mark of 1,645.73 MiB of PyTorch tensors across all variants on each GPU cannot be treated as a per-engine peak.

The model is the private P5C C1 checkpoint with no change to camera order, geometry, resolution, pose input, decoder weights or navigation convention. The dispatcher enables [PyTorch autocast](https://docs.pytorch.org/docs/2.11/amp.html) for the visual network only. It restores FP32 before the rest of the planner and disables TF32 except during the dedicated test. FP16 has more significant bits than BF16 but less range. Sensitive operations can respond differently to rounding. [NVIDIA's precision guidance](https://docs.nvidia.com/deeplearning/tensorrt/latest/inference-library/accuracy-considerations.html) motivates the split. [PyTorch numerical accuracy](https://docs.pytorch.org/docs/2.11/notes/numerical_accuracy.html) also explains why even a batch-size change can affect FP32 results.

## What to optimize next

The dense visual network alone needs roughly 6.17 trillion arithmetic operations per four-camera observation, counting two operations per multiply-accumulate. Ten such observations per second would require about 61.7 trillion operations/s before the decoder and data movement. See [the calculation](../tools/c1-cost.py). No adjacent pair within any of the ten source files had the same complete JPEG set. Reusing the last image every time the vehicle stops would overlook moving objects. Keep image-feature reuse limited to the exact same observation. Separately test native TensorRT, ONNX Runtime, layer packing, parallel decode and static allocations. Never use an engine for reference measurements without checking its model and outputs. A subsequent engine comparison is in [iteration 25](iteration-25.md).

