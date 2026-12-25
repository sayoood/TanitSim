# Measured bicycle fenders

[Inspect the GLB](../evidence/TaniWorld-Share62.glb) · [Open the Blender scene](../evidence/TaniWorld-Share62.blend) · [See the installed right camera](../evidence/docks62-on.jpg) · [Replay the four-camera ZIP](../evidence/audio62-pilot.zip)

![Blender studio inspection of the deployed bicycle geometry](../evidence/Share62.png)

In **Weather & time → Boulevard cycles** choose **Bike sharing** before a trip. This updates all 34 bikes on the eight stations from [build 0.61](iteration-61.md). The geometry adds 800 triangles per bike, including 292 for the fitted fenders and hardware, and 508 for closing exposed tube ends and connecting the levers. The body uses 4,844 triangles. Its seat and dock use 302 and 684. Instances share their buffers.

## What came from the photograph

The [local extraction](../tools/bicycle62-profiles.py) ran the SAM 3 image segmenter on the lower-left region of your Barcelona crossing photo, above the player controls. It retained [mask outlines and the source digest](../evidence/bicycle62-profiles.json). The wheel-fender prompt separated the visible upper portions of two white wheel guards with scores of 0.840 and 0.824. These scores are model outputs. They are not geometric accuracy estimates. Reported peak CUDA allocation was 3,879 MiB on the PC.

The [fitter](../tools/bicycle62-fit.mjs) used only the first mask to estimate the curve. Width is normalized to one, with a robust lower reference from the median visible edge over the middle-right portion. The front quarter is occluded. On the sampled interval 0.26–0.99 the fitted height is 0.3133852 × (1 − |2u − 1|^2.1)^0.65. The real-time mesh samples 33 stations on that curve and extrudes a 12 mm plate on each side.

| Upper contour | Width | Sample columns | Previous RMSE | Fitted RMSE |
|---|---:|---:|---:|---:|
| Fit mask | 222 px | 47 | 32.32 px | 0.94 px |
| Second mask | 276 px | 47 | 38.11 px | 3.16 px |

[Fit measurements](../evidence/bicycle62-fit.json). These errors compare normalized upper silhouettes against two SAM 3 detections in one frame. They do not measure depth, unseen surfaces or real-world dimensions. The 702 mm plate width, thickness, bike placement and all unrecovered geometry are modeled. This is a SAM 3 assisted fit, not a reconstruction from SAM 3D Objects.

## Checks

The [mesh exporter](../tools/bicycle62-export.mjs) writes the same vertices, normals, colors and indices used in the simulator. [Blender](../tools/bicycle62-blender.py) reopened the saved scene and [verified the three mesh counts](../evidence/bicycle62-blender.json). The studio render uses Blender lighting. The [browser close-up](../evidence/docks62-inspection.jpg) uses TaniWorld lighting.

The [installed test](../evidence/browser62.json) checked the original CAM_R0 image hash when the prior profile is requested, then verified that the measured version gives a different image and the recorded profile restores it. Older recordings retain the previous shape. The test also captured 132 images in 3.2 s, exported [labels](../evidence/audio62-labels.jsonl) and [stereo audio](../evidence/audio62-pilot.wav). In a source checkout, run `node --import ./tools/test-imports.mjs --test tests/*.test.mjs` to resolve Three.js from the bundled browser files.
