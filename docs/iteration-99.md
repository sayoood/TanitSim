# Fused FP32 on the RTX 4060

To try it, finish your recording, reload [TaniWorld](http://127.0.0.1:4173/) and restart **Start REFe.cmd** if an older bridge is running. In Navigator choose **REFe · synchronized** and **Fused FP32 · experimental**. [Navigator setup](../evidence/fusion99-installed-setup.jpg) shows the test settings. The default engine remains native FP32. The experimental mode requires this PC's RTX 4060, Windows, PyTorch 2.11.0+cu128, the verified C1 checkpoint and the audited kernel sources. The bridge compiles on first use. Neither live nor shadow dispatch accepts this selection.

## Paired timing

The [interleaved experiment](../tools/bench99.py) re-evaluates 21 four-camera observations from a brake-lamp study and 21 more from a rainy drive on Stone Lane. Each includes four 960 × 512 images. Both paths use the original FP32 inputs, model weights, candidate scoring and controls with TF32 disabled. Each warms twice and runs first in half the pairs. The clock includes JPEG decoding, sensor preparation, inference, ranking, control and a GPU synchronization. Archive reads, the diagnostic comparisons, camera rendering, transport and startup are outside that clock.

| RTX 4060 | Median | p95 | Peak PyTorch allocation | Trials below 100 ms |
| --- | ---: | ---: | ---: | ---: |
| Native FP32 | 1185.06 ms | 1202.02 ms | 1725674496 B | 0/42 |
| Fused FP32 | 1092.17 ms | 1103.73 ms | 1725674496 B | 0/42 |

[All timings and output digests](../evidence/bench99.json). Fused execution was faster on 42 of 42 pairs with **7.84% lower median latency**. At the median, it still takes almost 11 times the target budget. The peak covers PyTorch allocations, excluding other processes and memory allocated outside PyTorch.

## What changed

[CUDA kernels](../tools/vision99.cu) combine low-rank query and value updates, rotary position encoding and tensor layout conversion. A second kernel applies a learned scale and the residual connection. The matrix multiplications and PyTorch attention implementation are unchanged. Each product and sum is rounded separately using [CUDA single precision intrinsics](https://docs.nvidia.com/cuda/cuda-math-api/cuda_math_api/group__CUDA__MATH__INTRINSIC__SINGLE.html). The [adapter](../tools/vision99.py) compiles with [NVRTC](https://docs.nvidia.com/cuda/nvrtc/index.html) and launches on the current [PyTorch CUDA stream](https://docs.pytorch.org/docs/stable/notes/cuda.html).

The [first version](../evidence/bench99-first.json) held four unnecessary buffers through the feed-forward layer. Releasing those tensors sooner and reusing each value pair in place saved 120.3 MiB. The rerun brought peak allocation back to the native value.

## Validation and limits

* [Internal check](../evidence/check99.json) compares queries, keys, values and block outputs for 24 layers on one real simulator observation. All 756,940,800 FP32 values were finite and bitwise identical.
* Each of the 42 paired trials compared the full bytes of 64 trajectories with 20 points each and 64 sets of six logits. Selected plans, scores and controls matched after excluding timing. All recorded commands in this sample were straight.
* [Bridge verification](../evidence/verify99.json) exercised both transports and all four command values. The last three commands were deliberate substitutions on recorded frames. An unavailable engine returned HTTP 409.
* [Installed run](../evidence/fusion99-installed.json) and [Replay ZIP](../evidence/fusion99-installed-1.zip) cover three seconds of simulated driving from Meadow Valley towards Les Vignes. REFe controlled the Q4 for 31 decisions, including the initial decision, with camera braking off. It covered 1.83 m with no contacts and no emergency clamps. The recorder stored 124 images and 61 states. [View the final frame](../evidence/fusion99-installed-drive.jpg). Synchronized 10 Hz is the simulation clock. The run and save took 37.73 seconds of wall time.
* [Native replay check](../evidence/recheck99.json) compares the selected trajectories and controls from those archived images with the original planner. The run stops at tick 180. Route completion, general driving equivalence and zero performance loss on unseen data remain unproven.

Run `node tools/review99.mjs` to check stored results. For a fresh measurement use the REFe Python environment with `TANI_REFE_MODE=reference`, run [check99.py](../tools/check99.py), [bench99.py](../tools/bench99.py), [verify99.py](../tools/verify99.py) and [recheck99.py](../tools/recheck99.py) in sequence. The [browser test](../tools/fusion99.mjs) starts its own bridge on port 8787 with TANI_PYTHON pointing to that interpreter. Run it with the regular bridge closed. Keep rear86-drive.zip, rear86-drive.json and the Stone Lane recordings and metadata for new measurements.
