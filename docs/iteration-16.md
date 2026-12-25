# TaniWorld 0.16 · Depth and actor visibility

Open [the Canal Passage clip](../evidence/TaniWorld-visibility.zip) in Replay and select **CAM_F0**. At 4.0 s, click the cyclist in the **Overlay** view. Scrub back to see when the first pixels become visible. The same track may have no visible pixels at all in another camera. **Actors** hides the background and **Depth** displays axial distance. Select the track strip or an empty part of the image to clear the selection. [Watch the replay controls](../evidence/TaniWorld-visibility.mp4). The film runs the same 11.6 s sequence three times through the actual browser UI. The 10 Hz film samples a 10 Hz front and 6 Hz wide feed. Held samples show their original age.

## What was measured

The route pilot drove 78.99 m in 11.5 s using exact simulation state. A calibrated front camera recorded 116 images at 960 × 512. A 112° wide camera recorded 70 at 640 × 360. There were 277 distinct state timestamps, 186 images and 372 lossless map files inside a 57,009,278-byte ZIP. Both cameras passed all 368 intervening held-frame checks. The cyclist first occupies **eight front pixels at 2.100 s**, at axial depths of 24.44–24.51 m. Peak coverage is 2,807 front pixels at 6.000 s, with depths of 12.85–13.38 m. No cyclist pixel fell outside the projected box with a two-pixel tolerance in this clip. Those visibility thresholds describe rendered surfaces. They say nothing about how many pixels a planner needs for recognition.

[Full per-image results](../evidence/visibility.json) · [Interactive example](../evidence/visibility-locked.jpg) · [Controlled marker tests](../evidence/depth-check.json) · [Independent projection audit](../evidence/audit16.json)

## Recording and interpretation

In the camera panel set **Ground truth → Boxes + depth + IDs** separately for each desired feed. The existing camera JPEGs, actor state, parked list, camera pose, intrinsics and lens parameters stay available. The files are addressed by camera name and absolute simulation tick in each frame's `rasters` object.

| File | Meaning |
| --- | --- |
| `depth/CAM_F0/000000126.png` | Unsigned 16-bit axial Z in centimetres. Zero means no depth-writing surface and 65535 is saturated. Off-axis Euclidean range is larger than Z. |
| `instance/CAM_F0/000000126.png` | Unsigned 16-bit actor ID plus one. Zero covers static world and sky. Resolve the ID against that sample's cars, people, bridge traffic and the parked list. Use trackId for respawns, falling back to id. |

The browser uses a separate GPU geometry pass for each enabled camera. A non-multisampled RGBA8 target packs rounded axial depth and the visible ID in big-endian byte pairs, using reciprocal clip W from the fragment shader. The pass shares pose, visibility, wind and walking deformations. It uses alpha-tested geometry and omits the ego shell, precipitation sprites, glows and non-depth-writing translucency. Geometry through glass can be labeled independently of its optical visibility. IDs describe participants. A traffic light, sign and building each count as static environment. This is not a full semantic annotation dataset.

Optical profiles use the same inverse lookup as the RGB path, with nearest texels for the integers. Thus a pixel refers to a sampled source ray, and discontinuities can shift by a texel relative to blurred or anti-aliased color. The graphics queue returns the two maps together. Two workers split the bytes, flip bottom-up rows and apply a horizontal Sub filter before zlib compression following the [PNG specification](https://www.w3.org/TR/png-3/). Each image has one IDAT chunk. The built-in reader is deliberately limited to the format this simulator writes. Reading the original PNGs with Pillow preserves the 16-bit values. The exported JPEG packet to the driving stack omits labels, scene state and the map setting.

A separate replay worker verifies the PNG chunks, reconstructs the integer samples and accumulates counts and depth ranges. Display overlays, visible counts and pointer probes use the exact sampled frame during holds. The reader rejects missing pairs, incorrect image dimensions, mismatched tick paths, bad checksums, ambiguous IDs and camera count errors. Unknown IDs and foreground without depth are rejected at decode. Large color overlays still use a CPU pass and a canvas upload. Temporary geometry targets are released when the recording finishes draining. Peak memory includes compressed output, raw buffers and driver overhead beyond the UI's buffer estimate.

## Validation

- Independent Pillow decoding checked 73,144,320 pixels in **each** of the two channels. All 186 pairs matched the browser's actor counts and cyclist depth extrema. The separate review script backprojected 3,924,083 foreground samples through the saved lens and camera pose. Only 25 lay more than 5 cm beyond their rest boxes, of which 24 were on moving pedestrians. None exceeded 12 cm. The average JPEG edge response peaked at zero displacement in 232/232 calibrated and 128/140 wide image-axis tests. This is a geometric and edge diagnostic on a single scene.
- Isolated planar targets were placed at 6.123, 18.022 and 81.272 m with a fourth target fully hidden at 52.017 m. A pinhole camera, two rolled single-coefficient lenses including an odd raster size, and the four C1 poses produced exact integers on all visible target samples. Zero pixels leaked from the hidden target. The worst projected centroid error was 0.534 px and the worst color-to-label centroid shift was 0.356 px. Repeated JPEG decodes on either side of the geometry pass matched exactly on these fixtures.
- The reviewer identified two malformed import cases, a duplicate ID and an actor with zero depth. Both now fail validation in regression tests. An independent rerun confirmed the fixes. Segmented replay also passes a test where the first image shown after a clip boundary came from the preceding clip.

## Throughput on this computer

Chrome with ANGLE D3D11 on an RTX 4060. Balanced 1280 × 720, four calibrated 960 × 512 feeds at 10 Hz, native simulation clock at 60 Hz. These are warm browser drives using the route pilot. They exclude loading, the final flush, external inference and whole-process memory. Cold startup was about 26 s in these headless trials.

| Drive | Map cameras | JPEGs / paired observations | RTF | Display mean | 95th / worst interval | Main JS heap sampled peak | Stored |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Palm Promenade, 47.016 s](../evidence/continuous-maps4-calibrated-zone8-47.json) | 4 | 1,884 / 1,884 | 0.99966 | 59.13 fps | 34.7 / 60.3 ms | 240 MiB | 693 MB |
| [Canal Passage, 58.009 s](../evidence/continuous-maps1-calibrated-zone7-58.json) | 1 | 2,320 / 580 | 0.99870 | 58.94 fps | 31.8 / 243.2 ms | 233 MiB | 471 MB |

Every expected image was present and correctly timed in both tests. The 243.2 ms stall near the works is a real outlier. The different routes prevent using these rows as an incremental cost comparison. The four-map run used 10 clips and a peak 22.5 MiB of raw data queued by the active clip. Disk usage averaged 14.74 MB/s. Hardware latency guarantees, complete GPU residency, radiometric accuracy and automotive validation remain open.

## Reproduction

From the project directory with the dependencies described in the README, use `node tools/depth-check.mjs`, `node tools/map-study.mjs --movie`, `python tools/check-visibility.py` and `python tools/audit16.py`. The two Python checks need NumPy and Pillow. Use `node tools/continuous.mjs 47 8 --calibrated --maps=4` or `node tools/continuous.mjs 58 7 --calibrated --maps=1` for the live recording workload. Evidence commands replace the corresponding outputs. Frame counts of wall-clock tests can vary.


## Closed-loop C1 on labeled Canal Passage

[Four synchronized feeds](../evidence/REFe-canal-calibrated-visibility.mp4) · [Raw run](../evidence/REFe-canal-calibrated-visibility.zip) · [Planner commands](../evidence/refe-canal-calibrated-visibility.json) · [Control reconstruction](../evidence/refe-canal-calibrated-visibility-audit.json) · [Visibility and clearance CSV](../evidence/REFe-canal-calibrated-visibility.visibility.csv)

![Measured front-camera visibility, brake requests, ego speed and bicycle clearance over twelve seconds](../evidence/canal-visibility.png)

The smaller viable Hugging Face P5C C1 checkpoint ran unchanged at native FP32 and 960 × 512 with four calibrated cameras. As in earlier tests, a stationary manual shadow check preceded the synchronized trial. Only the front camera recorded map pairs. Every 100 ms of simulation, the controller obtained the normal observation and the clock waited for a valid result. The application canceled the unneeded request at the final sample, tick 720. All 120 preceding responses were applied. The four-view movie is at simulation speed. It is not a real-time throughput demonstration.

The 12.0 s drive covered 50.226 m with no reported contact. The 121 image times yielded 484 color images and 121 pairs of front labels. At 3.2 s, 14 front pixels showed cyclist 1600 at axial depths of 25.36–25.46 m. The first nonzero brake request came at 5.0 s and the first one above 5% came at 5.1 s. The rider appeared for 55 consecutive front frames through 8.6 s. Peak visibility was 8,950 pixels at 6.0 s. The vehicle slowed to 0.134 m/s at 6.8 s, with peak longitudinal deceleration of 9.66 m/s². This was an abrupt near-stop. The closest recorded footprint gap to the bicycle was 4.65 m at 8.95 s. The minimum separation from any actor was 1.068 m to vehicle 9 at 10.45 s. The ego footprint remained at least 0.236 m on its side of the road in sampled states. The simulation includes a reactive cyclist that can slow or wait. The timing does not establish that the planner recognized the bicycle, or that its braking decision was caused by the rider.

The [native map audit](../evidence/audit16-refe.json) backprojected 3,761,599 foreground samples and found 28 more than 5 cm outside a rest box. One pixel lay more than 12 cm outside. It was 14.32 cm beyond car 8 at 145.57 m, at pixel (481, 253) on tick 324. Its estimated source position is within 0.00017 texel of a nearest-neighbor transition. At that depth one source texel spans about 18.84 cm. Rounding is a plausible contributor. The largest cyclist excess was 4.37 mm.

This run finished in **163.847 s through save**, a real-time factor of **0.07324**. Median response was 1,227.3 ms and the 95th percentile was 1,243.4 ms. No model precision or weights changed. Reapplying all controls at 60 Hz reproduced every one of 241 state samples. The independent reviewer also checked 25,305 actor poses and 120 intervening held predictions. Maximum absolute scalar differences were below 4 × 10⁻¹⁵ for ego and 1.2 × 10⁻¹³ for actors. Earlier recordings differ in both appearance and lens profiles, so comparisons cannot isolate the cause of the changed trajectory.

Run `node tools/sync.mjs 120 --canal --calibrated --visibility` with TANI_PYTHON configured and port 8787 free. Follow it with `node tools/reconstruct.mjs canal-calibrated-visibility`, `node tools/mosaic.mjs --visibility`, `node tools/visibility.mjs` and `python tools/canal-plot.py`. The latter needs Matplotlib. The visibility tool reads both supplied ZIPs.

## Independent review

**80/100** under the continuing development rubric. Internal sensor geometry and timing 25/25, appearance 10/20, traffic behavior 10/20, local throughput evidence 15/15, native integration 10/10 and replay 10/10. 83 automated tests passed. The performance credit measures evidence on one system, without a claim of real-time FP32 operation. No independent real-scene photometric validation has been performed. Priorities include more realistic interactions between lanes, varied objects at street level, environment generalization and tracking wall-clock costs for longer sessions.

