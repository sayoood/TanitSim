# Four-camera recording overhead and repeatability

[REFe engine controls](iteration-30.md) · [First crossing and FP32 comparison](iteration-31.md) · [Second crossing](../evidence/REFe-nav-0-7-trt-graph-fast-32.jpg) · [Driving log](../evidence/REFe-nav-0-7-trt-graph-fast-32.json)

## Recording cost

The recording writer converts JPEG data URLs into bytes with the browser's Uint8Array.fromBase64 where available. Older browsers retain the previous conversion. REFe receives the original camera strings before recording converts a local copy. No image, encoder quality, clock, actuator policy or neural computation was deliberately changed.

In one Chrome session the [paired test](../tools/bytes-check.mjs) converted 96 sets of four stored JPEGs with both methods, reversing order in half the pairs. The new conversion won all 96 pairs. Median and p95 were **0.20 and 0.43 ms** versus **28.75 and 42.90 ms**. Both methods recovered the exact source bytes for all 1,980 images (306,101,972 bytes) across six ZIPs. [Timing pairs](../evidence/decoder-pairs-32.json) · [Per-archive hashes](../evidence/bytes-check.json).

A separate [renderer comparison](../evidence/codec-32b.json) measured four-camera capture including rendering. The direct path had a median of 43.75 ms before conversion. Its [earlier run](../evidence/codec-32.json) took 82.7 ms at this same stage. That difference precedes conversion and illustrates system load variation. In the later run, worker JPEG preparation agreed with direct encoding on 255 of 256 image files. A direct repeat matched 253. All 128 calibrated pairs agreed. The interactive planner retains the direct path for submitted cameras.

## What repeats

The second calibrated FP16 graph drive covered 101.065 m in 24.733 simulated seconds and 64.988 wall seconds, **0.381× real time**. No collisions or emergency clamps were recorded. All 248 commands were straight. It crossed at 7.57 m/s. Median reply time was 193.7 ms, p95 was 208.2 ms and none met 100 ms. Replay restored 495 states and 992 images in [part 1](../evidence/REFe-nav-0-7-trt-graph-fast-32-1.zip), [part 2](../evidence/REFe-nav-0-7-trt-graph-fast-32-2.zip) and [part 3](../evidence/REFe-nav-0-7-trt-graph-fast-32-3.zip). The last 20 Hz sample was two physics ticks before the destination crossing.

The strict byte-for-byte comparison of independent drives **failed**. The first different JPEGs were the left and rear cameras at tick 18. The first controls differed then, the first stored ego states at tick 21 and the first proposal indices at tick 60. At tick 18, the changed JPEGs differ in only 144 and 10 decoded pixels respectively, with maximum channel deltas of 3 and 1. Independent review found a similar two-image discrepancy in a matched manual shadow sequence at tick 12, where neither recording used this converter.

At eight fixed replay poses, [a probe of the lossless encoder input](../evidence/repeated-32.json) found a one-level difference in one front-camera pixel in five of 160 repeat images, all relative to the first render at tick zero. Each different JPEG corresponded to different source pixels. The calibrated tick 18 hashes matched the original drive. [A second probe](../evidence/gl-32.json) synchronously read the GPU framebuffer before copying each image. All 192 copies agreed with their framebuffer and all 160 repeats agreed. Forced readback changes timing. This test does not isolate a unique cause or guarantee deterministic independent drives. Preserve the original recordings for controlled model comparisons.

## Live coverage

With a 20 Hz display budget, the [live recording](../evidence/native-bytes-trt-graph-live.zip) used REFe for 228 of 483 ticks (47.2%). The other 255 ticks used brake fallback. It moved 0.499 m with zero contacts. There were 26 replies and one cancellation at stop. Median capture, reply and capture-to-first-use times were 45.9, 228.6 and 282.0 ms. No used command exceeded 400 ms from dispatch. **26 actions exceeded 400 ms from capture start.** The maximum age from capture was 440.5 ms. [Actual controls](../evidence/native-bytes-trt-graph-live.csv) · [Reconstruction](../evidence/native-bytes-trt-graph-proof.json).

Coverage improved in the no-record trials too. The paired test isolates conversion time only. Neither live coverage nor total trip speed can be attributed solely to this change. The [manual shadow run](../evidence/native-bytes-trt-graph-shadow.zip) with W held recorded one contact and 118.21 m at the last saved state. All 162 states for each mode reconstructed from the applied actions. [Full study](../evidence/native-bytes-trt-graph.json).

Use synchronized mode for full control coverage. Native FP32 remains the reference. The mixed-precision engine changes values and can change decisions. The regression suite passed 142 tests.
