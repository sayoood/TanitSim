# Where the PC spends its time

[Installed check](../evidence/installed-32.json) · [Destination in Replay](../evidence/installed-route-32.jpg) · [Layer measurements](../evidence/trt33-vision16-packed-l3.json) · [Pair results](../evidence/pair-experiment-33.json)

Both FP16 choices on the installed 0.32 PC build produced the same command on one test scene. Replay opened all three parts of the second crossing. The location error at the gate was 0.601 m. Live Replay exported the expected 483 actions with no errors.

## Full-resolution vision

The [layer profiler](../tools/trt-layers.py) exercised the installed engine design in isolation on a synthetic 4 × 3 × 512 × 960 input with a fixed seed. The median for 16 unprofiled passes was 157.93 ms. Across the next eight profiled passes after initialization the median of the layer sums was 158.01 ms. The sum of the 272 individual layer medians was 151.65 ms. The latter is a different statistic used to group kernels.

| Estimated group from fused kernel names | Sum of medians |
| --- | ---: |
| Two feed-forward projections per block, including some fused operations | 61.73 ms |
| Attention kernels | 36.25 ms |
| Packed query, key and value projections | 22.33 ms |
| Output projection group | 11.28 ms |
| Rotation and layout changes surrounding attention | 11.17 ms |
| Normalization and residual groups | 7.41 ms |
| Remaining operations | 1.49 ms |

The model already runs fused attention. Optimizing JPEG conversion, driver overhead or the rotary transform alone cannot bring this PC engine to 100 ms.

## Test of a camera split

I built a separate strongly typed batch-two TensorRT engine from the verified checkpoint. The two pairs run **sequentially on the same RTX 4060** for this test. Each sees all 1,920 spatial tokens per camera. No image was resized. Each pair adds its own part of the four-camera position embedding before attention.

Register queries are shared across the four views. For each query and head, a worker returns its softmax-weighted value and the log of its softmax denominator. The two log denominators determine the weights for a second, two-element softmax. This reconstructs full register attention in real arithmetic. It also sends all four views' projected visual features to the scoring decoder. See [recursive attention](https://docs.flashinfer.ai/tutorials/recursive_attention.html) for the merge identity. [Code](../tools/paired_attention.py) · [Offline comparison](../tools/pair-experiment.py).

One remote pair would return 4,198,400 bytes in FP32, down 73.3% from 15,728,640 bytes for the original features. The PC Ethernet interface advertised 2.5 Gbit/s. At that rate the theoretical lower bound for these return bytes is 13.43 ms versus 50.33 ms. Actual throughput to the Spark has not been measured. JPEG upload, packet overhead, host copies and synchronization cost extra. There was no Spark execution during this test.

| PC stage on 40 observations | Median | p95 |
| --- | ---: | ---: |
| Front and left including local attention | 83.14 ms | 89.12 ms |
| Right and rear including local attention | 83.44 ms | 87.54 ms |
| Merge | 0.62 ms | 0.99 ms |
| Trajectory and scoring decoder | 9.37 ms | 10.67 ms |
| Sum of serial components | 176.59 ms | 184.86 ms |
| Separate serial input preparation | 15.46 ms | 19.18 ms |

Taking the slower of the two measured pairs per frame plus merge and decode gives a hypothetical median of 95.32 ms and p95 of 99.78 ms with two equally fast devices and free transport. Adding measured serial input preparation gives 111.65 and 116.46 ms with zero successes under 100 ms. Neither calculation includes rendering, positional embedding generation, command construction, control readout or network latency. These projections are not two-GPU benchmarks.

## Acceptance

The mixed pair engine followed by the unchanged head selected the installed mixed engine's candidate on 120/120 command cases. After partial attention merging the index still agreed on 120/120, including all 40 recorded directions. The largest selected waypoint change versus the installed engine was 7.993 micrometres. Only one exact control and zero full output hashes matched. Native FP32 agreed on 119/120 and 40/40 recorded choices. The alternate right turn at Orchard tick 1800 still disagreed, with up to 0.696 m change. Three unequal-length double-precision reduction checks had maximum error below 9 × 10⁻¹⁶.

Independent review reproduced these counts. This experiment stays offline. The installed mixed engine and its graph option remain available alongside native FP32. Recorded commands are correlated and the sample does not establish zero loss or 10 Hz operation.
