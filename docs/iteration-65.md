# 65 · Surface texture and camera motion

[Compare the passes](../evidence/TaniWorld-coachwork65.mp4) · [Inspect the rear corner](../evidence/coachwork65-pair.jpg) · [Read the measurements by height](../evidence/coachwork65-correspondence.json)

**Weather & time → Traffic vehicle finish** offers the original scan, clean separated materials, light road dust and heavier road spray. New trips start with light road dust. The selection stays fixed within a recording, including when a recording is split. Replay reads the recorded choice. Earlier data without the new fields uses its prior finish.

## What the camera sees

The [film shader](../src/road-film.js) projects a repeatable, mip-filtered field onto each vehicle in metres. Axis weights follow the geometric surface orientation. Coverage increases toward the road, varies near the hatch and diminishes in rain. An anisotropic sample carries vertical streaks. A 512 × 512 single-channel tile with mip levels takes 349,525 bytes before driver allocation overhead. Five offsets vary the pattern across cars. This is a procedural approximation. There is no history of dirt picked up on individual journeys.

## Matched tests

| Path | Eligible patches | Original | Light road dust | Median error in pixels, original → dust |
| --- | ---: | ---: | ---: | ---: |
| Wagon inspection | 15,453 | 41.82% | 46.48% | 1.31 → 0.97 |
| CAM_R0, wagon and black car | 6,638 | 37.84% | 44.31% | 2.40 → 1.48 |
| CAM_F0, approach to white sedan | 1,050 | 71.71% | 67.43% | 0.67 → 0.78 |

The [first heavier prototype](../evidence/coachwork65-trial.json) reached 51.76% on CAM_R0. Its visible spotting was excessive for an everyday finish. The lighter default improved the two development passes overall. The inspection subset with sufficient texture in both views fell slightly from 66.60% to 65.87%. The added front camera pass uses a different sedan, approach and hour. The upper height band accounts for 39 of 45 net lost matches. A realistic reflection moves relative to its pane, so the tracker alone cannot distinguish accurate optics from an artificial texture that sticks to the car.

[Staging](../evidence/coachwork65-review.json) and [installed](../evidence/coachwork65-installed.json) runs agreed on the three correspondence results, all 48 depth and instance hashes and 47 of 48 JPEG hashes. The rainy night pair of enhanced renders differed by one code value in 21 pixels out of 921,600. The exact source of that rounding difference is unresolved. The installed warm CAM_R0 render, readback and JPEG median was 15.20 ms for the original and 15.00 ms for light dust. The corresponding p95s were 19.20 and 16.90 ms. Variation across runs exceeds the median difference.

Use the [previous protocol](iteration-64.md) with `--road` on the film capture, encoding and Python matching commands. Chrome, Playwright, FFmpeg, ffprobe, NumPy and Pillow are required. The baseline uses the 0.63 archive. [The next review](iteration-66.md) covers the rear plate fit and the glazed areas.
