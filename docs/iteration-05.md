# TaniWorld · Optical cameras

[Paired 30 Hz film](../evidence/TaniWorld-response.mp4) · [Six 10 Hz feeds with gains](../evidence/TaniWorld-optical.mp4) · [Importable run](../evidence/TaniWorld-optical.zip) · [Live camera](../evidence/sensor-view.jpg) · [Replay](../evidence/optical-replay.jpg)

## What changes in the image

Choose **Six cameras · Auto exposure** or configure individual lenses. Press **4** to see a live camera, then **[** or **]** to cycle cameras. The preview adapts on display ticks. Recording starts a separate history for each camera and updates that history on its own sample ticks. The measurement shown in replay belongs to the stored JPEG, including when an older frame is held. All optical output is optional. The REFe C1 bridge still uses its fixed four-camera pinhole rig and the default native FP32 path.

The paired film shows two simulated images at the same pose and tick. One is the direct framebuffer with fixed gain. The other uses a single-sample, 16-bit floating-point linear scene buffer, radial projection, a blur kernel, automatic exposure, corner falloff, seeded grain and a small display-space veil. Anti-aliasing also differs. The comparison illustrates the combined effects. It cannot isolate any one lens parameter. The shot settings, gains, speeds and simulation ticks can be checked against the [trace](../evidence/response-movie.json). Both films are rendered or assembled offline. Timing measurements below come from separate real-time runs.

## Projection and transfer function

For a ray (X, Y, Z) in the camera right/down/forward convention let p = (X/Z, Y/Z). The calibrated distorted point is p times (1 + k1 times the squared norm of p). Apply K after that transformation. The UI parameter cornerK is k1 multiplied by the squared ideal corner radius. That radius squared equals tan²(HFOV/2) times (1 + (height/width)²). K uses square pixels with center at (width/2, height/2), expressed in pixel-edge coordinates. The [OpenCV calibration model](https://legacy-docs.opencv.org/4.x/d9/d0c/group__calib3d.html) describes the radial convention. Only its first radial coefficient is active here.

The shader solves the inverse for each output pixel with six Newton iterations. Negative cornerK requires an oversize ideal image. The allowed range from −0.12 to +0.20 limits the inverse to a monotone branch. The most negative setting needs roughly 1.216 times the linear extent. Each tap is clamped inside the active image. Ground-truth outlines clip at near depth 0.1 m and the overscan frustum, subdivide edges and clip the warped chords again at the actual raster. Outlines show 3D bounding geometry even if an actor is occluded.

Independent exposure histories use two alternating 1 × 1 buffers per camera. A 13 × 9 grid samples the distorted field with a center weight biased slightly downward. The exposure target in stops is log2(target gray) minus the weighted mean log2 relative luminance, with limits of −3 to +4. The maximum change is adaptation speed in EV/s times elapsed simulation time. Automatic stops and target stops use 1/4096 EV steps. A bounded asynchronous readback attaches gain and both values to each image. The effective gain includes both the global and per-camera multipliers. See the [exposure metering background](https://dev.epicgames.com/documentation/unreal-engine/auto-exposure-in-unreal-engine?lang=en-US).

The optics use a nine-tap separable binomial pattern in ideal image space, a radial falloff measured in stops and luminance-dependent seeded noise. The veil is an approximation after tone mapping. None of these parameters was fitted to a physical camera. The [Stanford automotive camera simulation study](https://stanford.edu/~wandell/data/papers/2019-EI-Automotive-Cameras.pdf) provides context for future lens, exposure, sensor and image processing characterization. Rolling shutter, motion integration, spectral radiance, photon statistics, the color filter array, demosaicing and measured lens response remain open.

## Verification

| Test | Result |
| --- | --- |
| [Optical landmarks](../evidence/calibration-optical.json) | 30 fully visible targets, 0.2242 px maximum center error and 0.0977 px mean. Two markers cut by the top boundary were checked separately for boundary coverage. |
| [Pinhole landmarks](../evidence/calibration.json) | 55 markers, maximum error 0.0667 px |
| [Uniform intensity steps](../evidence/exposure.json) | At 0.18, 0.045 and 0.72 relative intensity, targets were within 0.0005 EV of 0, +2 and −2. The settled fast camera reported green 127 in each case. Independent 0.5 and 2 EV/s ramps and fixed manual gain were tested. |
| [Optical capture](../evidence/optical-run.json) | 221 state rows, 666 image files, 111 readings per camera at 10 Hz over 11 s inclusive. The last sample adds one frame interval to movie duration. |
| [Mixed 4K optics](../evidence/rig-check.json) | Two alternate 3840 × 2160 images per lens, one shared 4668 × 2626 target, approximately 140.28 MiB including depth. No repeated target creation between the two 4K cameras. This is a functional test only. |
| [Mixed exposure and cadence](../evidence/mixed-rate.json) | 152 decoded JPEGs across 7, 11, 16 and 3 Hz. All five coincident brightness checks ordered correctly. |
| [Replay and control checks](../evidence/review.json) | Ten seeks and 60 JPEG digests in a fresh browser context, matching actor IDs, navigation and poses, delayed response fixture, keyboard and timeout braking. |

Camera profiles can be exported to JSON or imported from a rig document or recording manifest. The loader checks names and bounded fields, rejects fractional dimensions and reconstructs calibration from the rig. The driver preflights half-float framebuffer support and the GPU's dimension limits. At recording start the common target is sized from the whole rig. A stress test rendered a 456 × 274 camera first into its own target, then into a shared 4K target, then at the original size. The middle JPEG had a mean absolute difference of 0.240 on a 0–255 scale, maximum 12, after decoding. The repeat at the same buffer size and the restored image matched byte for byte. Preserve the full rig, browser, GPU, quality and archive for comparisons.

## Throughput

Chrome on an RTX 4060, 1280 × 720 Balanced display, Palm Promenade route pilot, six optical cameras at 960 × 512 and 10 Hz each. Each expected count includes the initial tick. The last dry run included the updated metering grid and shared scratch surface. The rain run preceded those two changes.

| Trial | Display FPS | Simulated s / wall s | p95 / max frame ms | Images received / expected |
| --- | ---: | ---: | ---: | ---: |
| [Cold, early build](../evidence/continuous-optics-zone8-36.json) | 51.62 | 0.8771 | 29.7 / 4670.1 | 1896 / 1896 simulated |
| [Prepared cameras](../evidence/continuous-optics-zone8-45.json) | 59.90 | 0.99979 | 27.5 / 46.1 | 2706 / 2706 |
| [Evening rain](../evidence/continuous-rain-optics-zone8-60.json) | 59.54 | 0.99963 | 35.2 / 59.2 | 3606 / 3606 |
| [Long dry run](../evidence/continuous-optics-zone8-90.json) | 59.57 | 0.99975 | 29.1 / 147.8 | 5406 / 5406 |

Four directions are prepared at low resolution for each newly visited location and quality setting. Startup in these tests took about 13 s. On the 90 s run the sampled JavaScript heap was 108 MiB initially, 189 MiB peak and 121 MiB at the end. The image queue peaked at 31.875 MiB. Ten numbered parts were read back with no clock errors. Five display intervals exceeded 50 ms. Heap samples exclude GPU allocations, JPEG workers and browser-level storage. These results establish one measured operating point. They do not predict native C1 inference speed, 4K throughput or performance on another device.

The [queue fixture](../evidence/backlog-fixture.json) exercises delayed image encoding and a synthetic 98 MiB clip against a four-UHD configuration. The recorder can rotate early if the next tick would exhaust the archive reserve. It counts pending images from earlier parts and defers a new capture if their backlog is still too large. A delayed [shadow prediction](../evidence/rotation-fixture.json) stays attached to the part containing its request.

## Appearance


[Compare matched images, pinhole left and optical right](../evidence/response.jpg). [Numerical diagnostics](../evidence/response.json) use a 0–255 luma approximation on resampled 810 × 384 images, excluding two overlay regions. The references were two frames at 7 and 105 seconds from the local real-driving video. Their camera, locations, optics, sunlight and video processing differ from the simulator. The footage is excluded from distribution.

| Source | Mean luma | Mean spatial gradient | Road patch gradient |
| --- | ---: | ---: | ---: |
| Real video, two frames | 124.17–124.58 | 7.51–8.75 | 1.52–2.09 |
| Pinhole, three views | 95.95–102.73 | 16.21–17.70 | 12.67–15.62 |
| Optical, same three poses | 126.67–135.74 | 9.75–10.85 | 5.65–7.76 |

The optical defaults reduce harsh texture and brighten dark pavement. Lettering on the bus softens too. Even the lowest optical road gradient is 2.7 times the larger reference value. These measurements help identify issues in material detail and filtering. They are insufficient to establish photorealism, physical accuracy or planner transfer.

## Review

The independent engineering score remains **80/100**. The principal gaps are scene and traffic diversity, validated sensor response, frame-time outliers and full-resolution model latency. Detailed findings and scoring boundaries are in the [review log](review.md).
