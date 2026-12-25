# TaniWorld 0.18 · Driving in rain

[Cabin and roadside film](../evidence/TaniWorld-windshield.mp4) · [Importable 8 s drive](../evidence/TaniWorld-rain.zip) · [Film timeline](../evidence/windshield-timeline.json) · [Replay and isolation measurements](../evidence/glass-study.json)

Open the drive in Replay and press **3**. The first 90 ticks leave the blade parked. The first active stroke begins at tick 91. The switch moves to Low during a fast cycle, then Parked during a slow cycle. The final change requests intermittent wiping. In a live drive use the sun icon and **Cabin wiper** to choose Auto, Parked, Intermittent, Low or High. Automatic speed follows rain intensity and a smaller contribution from snow. The water layer responds to rain only.

## How the blade follows the glass

The existing CC BY [Car Concept](assets.md) includes a single arm carrying two overlapping wiping strips. A single flat rotation lifted the blade off the steeply curved glass. The new vertex calculation rotates all 30,429 vertices around the pivot in a stretched horizontal plane, then changes their height. A fit of total polynomial degree four to 1,535 pane vertices had a median absolute error of 0.888 mm and a maximum error of 7.019 mm. The independent geometry review found a penetration of 2.685 mm on the outer strip and a gap of 8.541 mm on the inner strip during rotation.

The correction rasterizes the signed height residual from 2,880 pane triangles to a 320 × 320 one-channel lookup using 100 KiB. A separate static correction at 17 stations on each strip matches the rubber edge to this surface, fading toward the metal support. Both color and shadow programs use the same positions. [The independent triangle comparison](../evidence/glass-fit.json) evaluates the JavaScript table with bilinear interpolation at 121 angles, including park and maximum travel. All 4,114 samples lie between 0.210 and 0.372 mm above the source glass. The reviewer also measured 48,608 samples between vertices, with gaps of 0.113–0.460 mm. These are source-space vertical distances, before the 1.1402 vertical scaling. The test samples discrete geometry. It does not model elastic pressure or certify continuous contact.

## Appearance and timing

The driver looks through the actual pane. A framebuffer copy provides approximate refraction using a relative index of 0.75. Spatially fixed sites grow and shed beads. A second scale adds smaller droplets. Wind and travel speed affect sliding drops in Balanced and Ultra. The engine inverts the crank angle at each location to infer time since either rubber strip passed on the outward or return stroke. This time drives the clear arc, fading film and repopulation. It uses no screen-space feedback history. The [automotive vision survey on adherent raindrops](https://www.mdpi.com/2313-433X/7/3/52) informed the distinction between airborne streaks, adhering drops and image distortion. The rendering is a visual approximation with heuristic highlights, screen-space ray lookups and synthetic bead shapes. Water volume, contact angles and deposited snow are uncalibrated.

Each stroke uses a half-cosine outward motion followed by the reverse. At 60 Hz the high and low modes take 53 and 79 ticks, with 1 and 5 ticks of dwell. Intermittent wiping takes 86 ticks and varies the pause. A setting change takes effect at park. The archive stores active and previous stroke times. Validation rejects malformed modes, overlapping strokes and discontinuities within a clip. The revised seat view, live rear display, dash seams, braking and turn indicators share the display layer.

## Camera isolation and replay

The archive stores 161 states and 324 calibrated JPEGs at 960 × 512 across four cameras. The route pilot traveled 78.365 m without a recorded contact. The reviewer independently checked the original archive, reconstructed all 480 integration steps and reproduced all 161 blade poses. The final browser test recovered all poses in reverse order. Five paired interventions removed the blade history at fixed vehicle poses. All **20 of 20** camera JPEG pairs were byte-identical. The cabin display changed by tens or hundreds of thousands of pixels. This design deliberately keeps the windshield out of the calibrated sensor, depth and instance paths. These data cannot be used to claim REFe performance with water on its lenses.

The first replay test failed the proposed limit of fewer than 30 changed pixels per frame. A control then repeated each live render without moving the simulator. The same variation appeared in live repeats, including one local maximum of five color levels. For both tests we now require at least 99.98% exact pixels and a frame mean of the largest channel error below 0.0005 on the 0–255 scale. Raw peak values remain in the JSON. In the final test 19 of 21 individual seeks matched every pixel. The remaining two differed at 90 and 34 pixels of 921,600, peak five and one levels. All replay values fell inside the two immediate live samples at the same pixel. Stored JPEGs are retained directly. A reconstructed 3D view can vary with GPU, browser or build.

## Recording under load

Headless Chrome 158, RTX 4060, Balanced, 1280 × 720 cabin, Palm Promenade route pilot at 20.3 h, rain 0.71. Six optical cameras recorded at 960 × 512 and 10 Hz. The tests include warm driving and clip rollover. They exclude loading, the final flush and model inference.

| Run | Simulation / wall | Display FPS | p95 / max interval | JPEGs | Peak main JS heap |
|---|---:|---:|---:|---:|---:|
| [Before the mesh correction](../evidence/continuous-cabin-rain-optics-zone8-68.json) | 0.99953× | 56.72 | 41.3 / 95.2 ms | 4,086 / 4,086 | 222 MiB |
| [With the mesh correction](../evidence/continuous-cabin-rain-optics-zone8-72.json) | 0.99939× | 56.31 | 41.4 / 87.0 ms | 4,326 / 4,326 | 220 MiB |

No mistimed samples, interventions or contacts were logged. Main heap figures omit GPU and worker memory. The film uses deterministic stepping at 30 frames per simulated second, including the same first five seconds with wiping parked and enabled. It is separate from the wall-clock tests.

## Review and reproduction

98 tests passed. Run `node tools/glass-study.mjs`, `python -B tools/wiper-fit.py` with NumPy and Node, `node tools/continuous.mjs 72 8 --cabin --lens --rain`, and `node tools/evidence.mjs --windshield`. Test tools overwrite their named artifacts. The independent score remains 80/100 with prior native integration evidence, 75/100 for this build alone. The six cumulative scores are internal sensor checks 25/25, appearance 10/20, traffic and driving 10/20, measured throughput 15/15, replay 10/10 and model integration 10/10. Real-world camera correlation, driver hardware and safety remain open.
