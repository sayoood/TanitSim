# 10 · Matching REFe's camera geometry

The four-camera preset **C1 · Calibrated** uses the calibration baked into the user's local P5C C1 code. Choose it in the camera panel before selecting **Manual + shadow**, **External · sync** or **External · live**. The baseline C1 pinhole rig remains selectable for reproducing earlier runs. The calibrated rig keeps the original poses, fixed exposure and camera order. Editing as pinhole creates a separate, approximate setup.

## Camera model

The source camera has focal lengths of 1,545 pixels and a principal point at (960, 560) on a 1,920 × 1,080 raster. Mapping the full raster to 960 × 512 scales the two axes differently. This preserves the source rays while giving focal lengths of 772.5 and 732.44444 pixels and center (480, 265.48148). Cropping sixteen rows above and below a 960 × 540 image would yield different rays. The log carries the actual 960 × 512 matrix. The bridge checks the matrix, the five coefficients and each pose before using the exact native convention, including the sign of the original quaternion.

For an optical ray (x,y,1), take r² = x² + y² and L = 1 + k1 r² + k2 r⁴ + k3 r⁶. The image plane coordinates before focal scaling are

    xd = x L + 2 p1 x y + p2 (r² + 2 x²)
    yd = y L + p1 (r² + 2 y²) + 2 p2 x y

The calibration uses (k1, k2, p1, p2, k3) = (−0.356123, 0.172545, −0.00213, 0.000464, −0.05231). See the [OpenCV camera calibration equations](https://docs.opencv.org/3.4.20/d4/d94/tutorial_camera_calibration.html) for the radial and tangential conventions. The source of the numbers is the C1 configuration. They have not been independently measured on a physical camera.

A 20-step inverse solve at each final pixel center produces a shared 3.75 MiB two-channel floating-point ray map. Each view renders a 1,325 × 707 linear HDR source covering the outer rays. The GPU resamples the source before applying the output response. The renderer uses right, up and negative world Z for forward when the car has zero heading. The model frame uses forward, left, up and a rear axle 1.4 m behind the world pose. The bridge converts that origin and validates the transformed rotation. See [calibrated.js](../src/calibrated.js), [optics.js](../src/optics.js), [projection.js](../src/projection.js) and [preset.py](../tools/preset.py).

## Verification

* The forward projection of all 491,520 grid entries stayed within 0.0001 pixels of their pixel centers. The grid remained inside the overscan texture.
* A [separate Python check](../evidence/c1-calibration.json) used the model calibration and SciPy rotations on 26,048 rays. Maximum reprojection error was 0.000042 pixels. Six bad profiles were rejected. These are geometry consistency tests.
* Across the four actual browser cameras, [40 rendered landmarks](../evidence/calibration-caltech.json) differed from expected centers by 0.088 pixels on average and at most 0.192 pixels after rendering and JPEG encoding.
* Review found that raw polynomial extrapolation could send offscreen driving plans into the sky in the replay overlay. The corrected path and box code share the ideal texture limits. Missing points break the path. Regression cases use the recorded front and left observations at ticks 24 and 0. Raw camera inputs exclude this overlay.
* A [restart diagnostic](../evidence/restart-camera.json) replayed the previous 2 m tracker to tick 1,140, comparing a new view with one rendered sequentially. In the 45 × 46 pixel rear-camera region, 5 pixels differed in the color framebuffer, by up to 36 levels. An independent alpha-tested depth pass matched there. Repeating each view without changing state gave identical full color buffers within that run. Neither run matched the older encoded sample byte-for-byte. The cause remains unresolved. Treat the original recordings as the repeatable image inputs.

## Real-time capture

The [90 s recording](../evidence/continuous-calibrated-zone2-90.json) at Orchard Circle used Chrome 158, RTX 4060, Balanced, a 1,280 × 720 display, four 960 × 512 cameras at 10 Hz, and the route pilot. The warmed renderer delivered 90 simulated seconds in 90.006 s, averaging 59.94 display frames/s. The p95 and worst frame intervals were 23.5 and 43.4 ms. All 3,604 scheduled JPEGs including the first sample were saved in eight parts with zero timing errors. The last flush took another 165 ms. Peak observed main-thread JS heap was 213 MiB, excluding GPU allocations and other processes. Driving with REFe has a separate timing budget.

The [comparison film](../evidence/TaniWorld-calibrated.mp4) pairs pinhole and calibrated images on identical vehicle states across six shots. Its [frame log](../evidence/calibrated-movie.json) includes the camera and tick. The film was captured offline at 30 frames per simulated second. The new profile changes pose and optics. The two sides also use different sampling paths, direct antialiasing and HDR resampling. Their differences cannot be attributed to distortion alone. Neither side proves a match to a physical image distribution.

## Native driving

The [initial run](../evidence/REFe-circle-calibrated.zip) started at rest at Orchard Circle using unmodified FP32 and the original trajectory tracker. The [four-camera film](../evidence/REFe-circle-calibrated.mp4) runs in simulation time. Each control drove six 60 Hz simulation steps. All 170 predictions were applied, with 684 images, and all 341 recorded ego states were [reconstructed](../evidence/refe-circle-calibrated-audit.json). The car traveled 45.876 m in 17.0 s and finished at roughly 1.72 m/s. There was no reported contact and the minimum centerline margin was 0.199 m. The car had yet to travel as far as the earlier collision. Through save, that run took 230.39 s, or 0.074× real time. Median round-trip latency was 1,228 ms and p95 was 1,254 ms. The native model has no precision or tracker changes.


### Continuation through the merge

The [second ZIP](../evidence/REFe-circle-calibrated-next.zip) starts at tick 1,020 after applying the previous 170 commands to the original scenario. This was a process restart. The recorded ego, traffic, people, signals and navigation states matched at the boundary. All four JPEGs had [identical bytes](../evidence/calibrated-boundary.json). The two recordings overlap by one camera exposure. Open them separately in Replay.

The [second movie](../evidence/REFe-circle-calibrated-next.mp4) shows the car pass the splitter and enter the junction. It then clipped the central island. The [60 Hz reconstruction](../evidence/refe-circle-calibrated-next-audit.json) reproduced all 351 ego states within 1.14 × 10⁻¹³ and confirmed two contact onsets.

| Tick | Total simulated time | Speed before step | What happened |
|---|---:|---:|---|
| 1,870 | 31.167 s | 3.689 m/s | Central island reached while braking at 34.1% |
| 1,891 | 31.517 s | 0.189 m/s | Forward motion resumed against the curb |

The original event labels record a full-width rectangular clearance envelope. Independent follow-up review compared the rejected poses to the rendered mesh. A separating plane put the car geometry at least 0.19 m clear of the nominal circular curb in both cases. The rectangular footprint penetrated that nominal boundary by only 6.7 and 0.64 mm. Against the 164 rendered curb segments, the second rejected rectangle had about 2.4 mm of clearance. Treat both events as conservative simulator interventions. The archives preserve the recorded labels.

Stopping on a rejected movement is the current collision model. There is no crash dynamics solver. The car reached 74.245 m in 34.5 simulated seconds across both tests and failed to complete the second exit. The extra 17.5 s used 175 responses, 704 JPEGs and 236.28 s of wall time including restoration and local save. Median latency was 1,216.6 ms and p95 was 1,231.9 ms. These two observations do not establish that the calibration improved the planner in general.

## Where did the path diverge?

The retrospective check uses the exact contact rectangle of the ego car against a circular island of radius 12.46 m. The car's center is 1.4 m ahead of the predicted rear axle along the predicted heading. Each waypoint is evaluated at 5 Hz. The recorded body had 3.084 m of clearance at tick 1,770, 1.808 m at 1,800, 0.803 m at 1,830 and 0.046 m at 1,866. Five of the last 40 executed plans before contact contained a sampled footprint inside the central island. The first of those was at 1,842, just 0.467 s before contact. Earlier predicted paths could miss the curb even as the executed vehicle drew steadily closer. Tracking error, yaw estimates, the sampling interval and replanning can all affect this discrepancy. The test does not isolate a single root cause. The geometry is used only after inference. 


### Command comparison on the calibrated images

In Replay select [the second ZIP](../evidence/REFe-circle-calibrated-next.zip) together with the [command results](../evidence/REFe-circle-calibrated-next.commands.json). The [geometry audit](../evidence/island-audit.json) checks each selected trajectory on the logged observation. At that same observation, changing the navigation command can change the selected proposal. These are one-step counterfactuals. A complete drive with another command would change what all participants see and do.

| Command | Plans with sampled island contact in 142 pre-contact observations | Final 40 observations |
|---|---:|---:|
| Left | 16 | 8 |
| Straight, driven | 5 | 5 |
| Right | 3 | 3 |

The native inference test ran 176 triples. Reusing the image features only within the same observation produced exact matches for all 175 previously executed plans and controls. Twelve evenly spaced observations were also evaluated independently on each command. All 36 output tensor digests, selected paths and controls matched the shared computation. For these triples the median wall interval went from 3,521 to 1,204 ms, a 2.925× speedup for three offline queries together. Peak allocated CUDA tensor memory reported by PyTorch was 1,646 MiB. No model precision change was used. This is measured parity on those examples only. The live path still runs one original inference per observation.


The [replay film](../evidence/REFe-commands-calibrated.mp4) contains 351 timed browser states. The [player test](../evidence/REFe-commands-calibrated.json) exercised all three paths from the held observation at tick 1,806 while displaying the state at 1,809. It reproduced the three stored outputs via the native bridge and rejected a different recording paired with that result file. All 52 software tests passed. The two four-camera films have 171 and 176 frames, including a final exposure, and the lens comparison has 840 frames.

![Front image and predicted paths just before island contact](../evidence/REFe-commands-calibrated-1866.jpg)

