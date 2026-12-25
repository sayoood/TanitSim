# TaniWorld 0.90 · Roadside geometry

[Compare the same drive](../evidence/TaniWorld-verge90.mp4) · [Watch the earlier view](../evidence/edge90-base.mp4) · [Watch the new pass](../evidence/edge90-field.mp4) · [Open the presentation film](showcase.html)

Grass beside walls looked like wedges because the texture boundary cut through the old crossed planes. The new verge uses two layers of instanced geometry. Individual leaves share clump positions, root elevation and terrain slope. Wind and snow modify the same vertices for colour and depth. The secondary layer fades by 21 m, the main layer by 63 m, measured from the vehicle. Thin stems still alias at some distances. The material no longer needs the 1.8 MB verge atlas. The marker posts have buried sockets, sloped caps and two inset reflectors. The ground transition uses the measured texture variation in place of a repeating sine stripe. The coping stones have less variation in height and angle.

| View | Earlier | Current |
| --- | --- | --- |
| Vineyard | [Road edge](../evidence/edge90-base-rural.jpg) | [Road edge](../evidence/edge90-field-rural.jpg) |
| Village | [Post](../evidence/edge90-base-post.jpg) | [Post](../evidence/edge90-field-post.jpg) |
| Weather | [Winter](../evidence/edge90-field-winter.jpg) | [Autumn](../evidence/edge90-field-autumn.jpg) |

## Four-camera capture

Chrome on an RTX 4060 rendered four calibrated 960 × 512 images at each pose. Times in milliseconds include the view update and JPEG capture. They exclude inference, transfers to the stack and additional ground-truth passes. Each station had six warmup frames and 21 measured frames. The first design added up to 7.9 ms to the median. Reducing the two layers from 192 and 960 triangles per clump to 76 and 694 and tightening the visible sections reduced that cost.

| Station | Earlier median / p95 | Final median / p95 | Installed repeat median / p95 |
| --- | --- | --- | --- |
| 420 m | 31.6 / 57.6 | 29.2 / 33.3 | 31.5 / 53.5 |
| 2612 m | 27.3 / 28.7 | 26.7 / 29.9 | 27.3 / 28.8 |
| 3580 m | 30.4 / 37.2 | 28.0 / 33.9 | 27.6 / 28.2 |

The short runs show variation. No general speedup is established. All 108 files from the installed repeat of nine views matched the staged final sensor files. Three of nine separate display JPEGs differed slightly, with mean absolute differences below 0.008 on a scale of 255. Relative to the earlier build, 1,310,161 depth samples changed and no ID samples changed in this static test. Moving traffic was deliberately cleared for this geometry comparison. A second pass with actors is needed to evaluate their occlusion in motion.

[Earlier samples](../evidence/edge90-base.zip) · [Final samples](../evidence/edge90-field.zip) · [Earlier log](../evidence/edge90-base.json) · [Final log](../evidence/edge90-field.json) · [Installed repeat](../evidence/edge90-installed.json)

Run `node tools/review90.mjs` to validate hashes, maps, sampling and clip lengths. Run `node tools/edge90.mjs --disk repeat --film` to create a fresh capture. The [comparison script](../tools/compare90.mjs) crops both views to the same region. The [geometry tests](../tests/meadow90.test.mjs) check roots, triangles, both reflector faces, range, driveways, wind and snow. The staged and installed builds passed all 362 tests.
