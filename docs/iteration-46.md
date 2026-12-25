# Boulevard glass and paint

[Watch the 16-second matched comparison](../evidence/TaniWorld-glass-46.mp4) · [Watch the new four-camera drive](../evidence/TaniWorld-REFe-boulevard.mp4) · [Review the crossing](../evidence/night-boulevard-46.json)

**In the simulator** select Central Boulevard, then Weather & time → Vehicle reflections → Boulevard. Select Environment to recover the earlier look. Choose before recording or starting Navigator. Both the manifest and the sample weather store the choice. Older captures without this field use the original environment. The feature is optional because it affects the planner.

## What changed visually

[Before](../evidence/gloss-46-base-lamp-r.jpg) · [After](../evidence/gloss-46-local-lamp-r.jpg) · [A later angle](../evidence/gloss-46-local-rear-r.jpg) · [Autumn](../evidence/gloss-46-local-sun-r.jpg) · [Snow](../evidence/gloss-46-local-snow-side.jpg)

The Barcelona and Paris reference frames show street light and storefronts moving across a dark vehicle as the camera passes. In the baseline, the side of parked sedan 2073 was nearly black. In the simulated right camera at physics tick 486, the median RGB channel code on the door rose from 0 to 17 on a 0–255 scale. On the window it rose from 1 to 24 and on a tyre patch from 0 to 12. The comparison patches on the shop and snow were unchanged. The effect includes indirect light on the body and wheels. The chosen crops measure lost shadow detail. They cannot establish photographic accuracy. [Pixel measurements](../evidence/gloss-46-pixels.json) and [crop definitions](../tools/gloss-pixels.py) are available.

For a matched film, the [comparison tool](../tools/gloss-film.mjs) applied the recorded controls from the [prior 10 Hz trip](iteration-45.md) to both views. It checked the resulting position against the saved trajectory and rendered each exposure twice, changing only the material control. The film samples 20 exposures per simulated second. The first two shots use a higher right-facing inspection camera. The last two use the front display. Playing these controls in a different season is a visual comparison. The four-camera film at the top is a separate drive where the model saw the changed scene and issued fresh controls.

## Method and cost

[Arm’s guide to local reflections](https://developer.arm.com/-/media/Arm%20Developer%20Community/PDF/Unity/Local%20cubemap%20Rendering%20Techniques.pdf?revision=f52c0c3b-f095-4021-9823-ddd43c09323e#page=10) motivated using the reflected ray’s intersection with nearby geometry. The [shader](../src/street-glass.js) uses two banks of façade images and two layers of tree silhouettes. It reuses 58 façade placements, 62 tree placements and the positions and colours of the eight lamps nearest to the ego vehicle. A fragment uses the surface normal, viewing direction and world position to sample the two layers. The weight increases towards grazing angles. Rough settled snow suppresses the effect. Each of six scanned car and van models has a combined material, so the window mask and centre pillar are approximations. The treatment fades at the boulevard boundary. It does not reflect passing vehicles, reconstruct a cabin, or trace arbitrary scene geometry.

The extra 4096 × 512 texture takes an estimated 11,184,828 bytes including its mip levels. The retained canvas, driver overhead and compiled materials add memory. Allocation is lazy and cached for later switches. The graphics test found no new draw calls or triangles at the eight matched observations.

The [cost study](../evidence/gloss-cost-46.json) alternated the option in one RTX 4060 browser tab. Each row represents 24 pairs at a stationary simulator-pilot pose. The two middle columns are independent medians. The final column is the median of within-pair differences. The front timings average six frames per measurement. Camera timings include four 960 × 512 C1 JPEGs. Startup and first shader compilation are excluded.

| View | Environment, ms | Boulevard, ms | Paired change, ms |
| --- | ---: | ---: | ---: |
| Autumn front | 6.98 | 7.35 | +0.07 |
| Autumn cameras | 53.25 | 53.70 | +1.00 |
| Snowy night front | 8.94 | 8.75 | −0.18 |
| Snowy night cameras | 66.40 | 66.35 | +1.15 |

A small negative change is within the observed timing variation. These trials give no evidence of a speedup or sustained throughput.

## What reached the model

The [base](../evidence/gloss-46-base.json), [unchanged repeat](../evidence/gloss-46-control.json), [enabled](../evidence/gloss-46-local.json) and [reset](../evidence/gloss-46-reset.json) passes cover eight observations at five distinct ticks. Four calibrated images and two display images per observation give 192 JPEGs. All 32 C1 images changed with reflections. All 32 matched the baseline in each of the two disabled repeats. All 64 depth and instance comparisons matched between enabled and base. Two poses at the same tick with different weather provided 64 raw 16-bit PNGs over the four passes. Each saved file was checked against its hash and decoded.

The [display audit](../evidence/gloss-46-deltas.json) found small variations on two of eight front frames in each disabled repeat, including before the first switch. The largest variation in the unchanged repeat was four channel codes at up to 161 pixels out of 1,440,000. The original film and image study preceded a guard against reflections from behind the tree plane on cross streets. The [installed build check](../evidence/gloss-46-check.json) repeated all 64 calibrated JPEG hashes for the two settings and matched the depth and instance hashes. Regenerated images can differ from the original driving archive, particularly in the rear camera.

The [REFe study](../evidence/gloss-46-plans.json) used the same camera calibration, navigation and ego motion within each pair. The eight driving commands were Straight. Two alternative commands per observation were evaluated offline only.

| Comparison | Matching proposals on Straight | Largest waypoint change on Straight | Matching proposals on all commands |
| --- | ---: | ---: | ---: |
| Reflections off vs on, native FP32 | 8/8 | 0.142 m | 21/24 |
| Reflections off vs on, TensorRT mixed | 6/8 | 1.921 m | 19/24 |
| Native vs mixed with reflections | 7/8 | 1.918 m | 23/24 |

No raw actuator triple matched exactly across any of these comparisons. Mixed precision is an explicit choice. These results rule out a claim of lossless equivalence.

## New closed-loop trial

The installed version crossed the 101 m goal line 0.852 m left of centre at 8.89 m/s. There were no contacts or emergency clamps. The car crossed the line in motion. The prior 10 Hz graph drive crossed 0.735 m left of centre. This is one success per condition on a straight road. The two runs already differ at the first command. They do not measure how changes to one frame propagate in isolation.

The [recorded trial](../evidence/REFe-nav-boulevard-winter-serial46-0-7-trt-graph-fast-ticks6.json) includes 416 states, 832 images and 208 TensorRT FP16 vision plus CUDA graph predictions. Median reply time was 204.9 ms, p95 was 211.1 ms, and zero replies met 100 ms. Simulating 20.783 seconds through saving took 72.521 seconds, or 0.287× real time. The [movie](../evidence/TaniWorld-REFe-boulevard.mp4) uses simulated time and reports the measured wall-time ratio. All three archives reopened in Replay. [Part 1](../evidence/REFe-nav-boulevard-winter-serial46-0-7-trt-graph-fast-ticks6-1.zip) · [Part 2](../evidence/REFe-nav-boulevard-winter-serial46-0-7-trt-graph-fast-ticks6-2.zip) · [Part 3](../evidence/REFe-nav-boulevard-winter-serial46-0-7-trt-graph-fast-ticks6-3.zip).

## Review and reproduction

The independent rating remains 10/20 for visuals. Daylight glass is still too uniform. The sky reflection lacks an interior behind it. The warm bounce can lift tyres too far, lamp selection can change abruptly, and the rear camera shows a sharp cutoff in the following car’s headlight flare. Storefronts and people remain repetitive. All 185 automated tests passed.

With the project dependencies, local C1 bridge environment, Chrome and FFmpeg, the following commands regenerate named files. Use a separate working copy to retain the original evidence.

```text
node tools/gloss-study.mjs --disk
python -B tools/gloss-pixels.py
python -B tools/gloss-plans.py
node tools/gloss-cost.mjs --disk
node tools/gloss-film.mjs --disk
node tools/gloss-study.mjs --disk --verify
node tools/trip-refe.mjs 0 7 410 --disk --revision=46 --boulevard --snow-night --fast --engine=trt-graph --ticks=6
node tools/night-audit.mjs --boulevard
node tools/drive-glass.mjs
```

