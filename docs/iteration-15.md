# Directional daylight on the shopping streets

[Preview the drive](../evidence/TaniWorld-daylight.mp4) · [Morning test](../evidence/lighting-0.jpg) · [Museum Turn](../evidence/lighting-1.jpg) · [Night](../evidence/lighting-2.jpg) · [Midday](../evidence/lighting-3.jpg)

Each grid uses a fixed pose and a pinhole camera. The two columns disable and enable façade lighting. The two rows disable and enable light shafts. Compare the road sign against the sun in the morning grid, and the pavement at the shop thresholds at night.

## Using the controls

Choose Central or Museum Turn, Route pilot and a forward camera. Open the sun panel. The Balanced setting samples 14 intervals for sunlight scattered along the ray. Ultra uses 24. Eco disables the new lighting. **Façade bounce** changes the street-specific indirect light and sky occlusion together. **Light shafts** varies the scattering strength. Both default to 1 and can be set to zero separately. For the first approach try 06:50, an azimuth offset of −99°, 9% clouds and 29% fog.

## Estimating light from façades

A horizontal patch receives a solid-angle-weighted contribution from each visible wall. A Lambertian wall removes a cosine-weighted fraction of the sky and returns part of the incident light in its own color. For a wall of height *h*, plane distance *d* and tangent interval [*a*, *b*], the integral for an isolated rectangle is

```
F = integral from a to b of integral from 0 to h
    d y / [π (x² + y² + d²)²] dy dx

F = [atan(x / d) − (d / r) atan(x / r)] from a to b, divided by 2π
r = sqrt(d² + h²)
```

The first numerator is the product of distance and height coordinate. Five independent midpoint grids of 750 × 750 cells check the closed form to within 0.00001. These analytic factors are useful for isolated walls. In a street the nearer building hides the lower part of more distant surfaces.

The browser projects 211 façade rectangles onto a 320 × 640 grid of one-metre cells. At each receiver it orders wall hits along 192 azimuths. A visible elevation interval [α, β] contributes (sin² β − sin² α) / 192. A smooth distance weight tapers the local effect between 29 and 45 m using squared range. Each group of cardinal wall normals occupies one quadrant of a single 3.125 MiB RGBA8 texture. RGB stores weighted mean linear color and alpha stores coverage. Four bilinear texture fetches per local receiver let a moving sun change the light without rebuilding the field. The geometric weights are independent of camera or time of day.

In the shader the sky term falls with coverage. For the indirect diffuse term each quadrant is weighted by the positive dot product of its normal with the sun, with a low-sun cap representing reduced exposure in a street. A warm, short-range term approximates spill from shop windows at night. Receiver height and surface tilt are approximations. The lookup covers the central streets. The rest of the map still relies on environmental light and direct sources. This approach trades off some spatial accuracy to reuse the calculation across views. [Dachsbacher and Stamminger](https://users.soe.ucsc.edu/~pang/160/s13/proposal/mijallen/proposal/media/p203-dachsbacher.pdf) describe a related one-bounce method using reflective shadow maps. Here the cached quantity is ground visibility of individual façades. True visibility from the sun to every emitting point is still unresolved.

## Atmospheric scattering

The shader integrates direct sunlight over the first 54 m or until the visible surface, whichever comes first. It transforms each interval into the directional light’s shadow projection. A depth comparison estimates the visible portion of the interval. A small rotating footprint softens the transition, and validity weights suppress samples beyond the edge and depth limits of the map. A Henyey–Greenstein phase function with g = 0.641 emphasizes light facing the sun. The scattering weight uses 1 − exp(−σD) with a weather-dependent σ. The approach follows the participating-medium principle illustrated in [Wronski’s GDC notes](https://bartwronski.com/wp-content/uploads/2014/03/ac4_gdc_notes.pdf). It runs per visible surface without a temporal history buffer. Background sky and fog retain their own models. This is a visual approximation with no absolute irradiance, atmospheric calibration or multiple scattering.

The first version had strong structured noise near sunlit leaves. Integrating a fractional depth interval reduced this. Wind-bent canopy geometry and leaf cutouts now drive both visible and shadow passes. In a paired crop of distant palms, disabling alpha-to-coverage on those fronds reduced the reviewer's count of pixels above 248 in all three channels from 163 to zero. A few residual bands remain near thin branches.

## Validation
The first visibility implementation counted a hidden parallel wall. The next eliminated that case but at Market still overestimated visible wall coverage by an average of 13.8% in the review. The final field orders **all four orientations together** and includes perpendicular occlusion. Its [saved layout and reflectance](../evidence/daylight-walls.json) permit an independent [2,048-ray intersection check](../evidence/daylight-coverage.json). The reviewer and verification script agree. Over 396 lane probes, mean absolute error in wall coverage is 0.001469, p95 is 0.003620 and the maximum is 0.005465. Mean absolute relative error is 0.497%, worst 1.897%. These results apply to the modelled wall rectangles. Optical accuracy and lighting realism remain separate questions.

| Low-sun Route pilot, RTX 4060, Chrome 158 | [Controls at 0](../evidence/continuous-sunrise-baseline-optics-zone9-57.json) | [Controls at 1](../evidence/continuous-sunrise-optics-zone9-57.json) |
| --- | ---: | ---: |
| Six 960 × 512 optical views at 10 Hz | 3,426 / 3,426 | 3,426 / 3,426 |
| Timestamp errors across six clips | 0 | 0 |
| Real-time factor | 0.99968 | 0.99972 |
| Display fps | 58.31 | 59.00 |
| Frame interval p95 | 38.9 ms | 37.4 ms |
| Worst interval | 60.3 ms | 57.0 ms |
| Intervals over 50 ms | 10 | 8 |
| Main thread sampled JS heap | 219 MiB | 217 MiB |
| Field preparation | 422 ms | 413 ms |

Both 57-second runs used the final shaders in Balanced at 1280 × 720, the same route, clock and weather settings. Warm-up used 100 animation frames, so the first recorded ticks were 112 and 117. These are two throughput observations on one machine near a 60 Hz display limit. The differences cannot establish a speedup or a zero-cost effect. Startup took about 27 s in headless Chrome. The heap figures omit GPU memory and workers. These runs exclude REFe inference.

Reproduce with `node tools/light-probe.mjs`, `node tools/daylight-reference.mjs`, `node tools/continuous.mjs 57 9 --lens --sunrise` and the same command with `--baseline`. Use `node tools/evidence.mjs --daylight` to capture a separate offline drive.
The [four-way instrumented captures](../evidence/daylight-ablation.json) compare 1,166,400 output pixels per frame before JPEG encoding. On the first morning view, façade shading alone changed 863,918 pixels and atmospheric scattering alone changed 696,540. The corresponding mean absolute changes in RGB code values were 2.88 and 8.18 out of 255. At night, shafts alone changed zero pixels. Across all four scenes the baseline framebuffer repeated exactly after toggling both controls. The optical pass changed in all four cases. The new lighting therefore affects recorded camera pixels, so planner results from the earlier renderer remain specific to that build. The separate H.264 drive is 36 seconds, 1,080 frames at 1600 × 900. The automated test suite passed 78 checks.
## Image isolation

An Eco toggle test initially produced different JPEGs even with identical GPU outputs. Both 2D copies now replace the previous image when drawing into a reused canvas. A fresh Eco comparison produced equal JPEGs. The [alternating-camera stress check](../evidence/camera-isolation.json) used 28 target captures including four reference images on Balanced and Eco, with direct and worker encoding. It interleaved other headings and gains of 0.1 and 4. In the archived run 26 JPEGs matched the corresponding reference exactly, including all worker-produced images. The two differences coincided with changes of one level in 5 or 6 framebuffer color channels. No unequal JPEG in that run came from an identical framebuffer. The test checks the framebuffer synchronously before waiting for a worker, because the browser can discard that buffer during the wait. Exact cross-frame or cross-device reproducibility is not guaranteed. The timing runs preceded the 2D copy change.
