# TaniWorld · Motorway, meadow and village

[Watch the 47-second drive](../evidence/TaniWorld-openroad.mp4) · [Watch all six sensors](../evidence/TaniWorld-overpass.mp4) · [Open the original clip in Replay](../evidence/TaniWorld-overpass.zip) · [Inspect the boxes](../evidence/overpass-replay.jpg)

Choose **A6 Expressway**, **Route pilot**, then **Front** to pass under the first viaduct. Change **Bridge cars per direction** in the traffic panel before the run. Use **Meadow Valley** for overhead utility lines, pasture, wind on foliage and the transition to **Stone Lane**. The drive is a fixed-step capture of the rendered views at 30 encoded frames per second. It contains cuts at 6, 12, 18, 24, 30, 35 and 40 seconds. The [shot log](../evidence/openroad-timeline.json) records initial poses and conditions.

## Roads at two levels

The three transverse roads have a 7.21 m deck elevation. Separate concrete caps, support piers, longitudinal beams, metal rails, drains, parapets, noise screens and road markings use the same local coordinate frame as the elevated vehicles. Galvanized median rails have a profiled cross section, supports and reflector posts. Direction boards, route plates and distance markers are generated from text. The fictional route borrows elements from [French motorway photographs](https://fr-academic.com/dic.nsf/frwiki/1832607). The [asset notes](assets.md) identify sources and texture preparation.

The bridge movement is a constant-speed local stream in each direction. Cars recirculate behind the noise barriers, with a different tracking number for each pass. The bridges cannot be reached from the main loop. The configuration supports zero to five cars per direction per bridge within 360 m of ego. Traffic on these structures has its own elevated array in each state with global pose, elevation, speed, model and tracking ID. Replay renders their stored poses. The road-level planner, contact tests, minimum clearance and time to contact exclude the elevated array. The vehicles neither negotiate ramps nor interact with the ground road. The deck ends and approach topography remain simplified.

The replay overlay uses **amodal** 3D boxes. It includes fully occluded actors within 100 m of horizontal range. A box can appear over a noise screen when the entire vehicle is hidden. It is not a segmentation mask. The overlay uses the camera pose at the recorded image tick, including the actor elevation. Older clips remain readable without the elevated field. Current imports check actor type, declared model dimensions, nonnegative elevation, speed bounds, IDs and uniqueness.

An independent review identified an end collision missed by a center-only extent check. The median now shares the renderer's 2.124 m segment length, 2 m spacing and direction. An oriented rectangle test uses four separating axes on the nearest five pieces. The half-width includes 23 mm extra clearance. The forward and reverse coasting tests approach at 5 m/s, stop with about 34 mm of bumper clearance and pass freely in the adjacent lanes.

## Camera checks

* [Paired front renders](../evidence/overpass.json) remove one elevated vehicle for a second exposure at the same pose and time. At 24 poses a pixel counts as changed if the summed absolute difference of its 8-bit RGB channels reaches 114. At 17 poses more than three pixels inside the projected rectangle changed. All 1,567 changed pixels fell within that vehicle's projected rectangle plus a one-pixel tolerance. This tests spatial agreement for a pinhole camera in this scene. The test only sees changes over its threshold and does not measure box tightness or recall.
* A separate, unmodified optical recording has 161 state rows and 486 JPEGs in 8 simulated seconds including the initial sample. All elevated arrays matched across 161 seeks after reimport. The sensor film tiles those images and reports relative exposure.
* On the original urban Promenade viewpoints, the asphalt material now uses a smaller perturbation of the shading normal and blends roughness with a dry-road baseline. A fixed lower-image patch previously had an optical mean gradient of 5.647, 7.238 and 7.761. The same three viewpoints measured 2.373, 2.174 and 1.709. The two private driving reference frames measured 2.093 and 1.522. Gradients are backward differences of 8-bit luma after resizing. [Measurements](../evidence/road-response.json) · [Rendered pinhole and optical pairs](../evidence/road-response.jpg).
* The same references were used during tuning. Scene content, camera, compression and lighting differ. The simulated whole-image gradient remains higher at 9.21–10.17 compared with 7.51–8.75. Even the road patch's fraction of strong edges is higher. These observations cannot establish photorealism or predict driving accuracy.

## Vegetation and rendering cost

Instanced trees near the road have tapering forked trunks, photographed bark, bent leaf clusters and wind displacement increasing with branch height. More distant trees use crossed cutouts. A separate world-space surface blends gravel, grass, leaf litter and exposed rock. The embankments follow the bridge stations. Seeded clumps of wildflowers, grasses and low bramble use curved surfaces. Dark back faces, hard ground transitions and conspicuous repetition were reduced through normal handling, shared texture coordinates and variations in height and angle. Fine alpha edges still shimmer. Tree species, houses and traffic models repeat. Seasonal snow and wind are visual approximations.

The developer gallery's six A6 views averaged about 194 WebGL submissions and 858,000 triangles for the reported pass, up from 155 and 811,000. The Three.js counters refer to the last draw and exclude other passes. Inspected imagery still shows low-detail patches in distant hills, the construction area and the circular junction. In this build Orchard Circle has scenery-only lateral arms and the old road-boundary checks can disagree with the island and the east arm. These defects restrict manual exploration.

## Real-time capture

Warm Chrome 158 on the local RTX 4060, ANGLE D3D11, Balanced 1280 × 720, route pilot, six automatically exposed 960 × 512 optical sensors at 10 Hz. Timings use browser animation callbacks. Both tests read each saved ZIP, checked schedule continuity, required the image entries and verified the gain metadata. Each run had zero mistimed images and zero reported ego contacts.

| Starting point | Elapsed | Simulation / wall | Callbacks/s | p95 / max interval | Saved / expected | Parts | Peak JS heap | Final flush |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [A6 Expressway](../evidence/continuous-optics-zone3-90.json) | 90.016 s | 1.00001 | 59.96 | 24.3 / 36.1 ms | 5,406 / 5,406 | 8 | 207 MiB | 164 ms |
| [Meadow Valley, rain at night](../evidence/continuous-rain-optics-zone4-65.json) | 65.010 s | 0.99985 | 59.76 | 29.3 / 57.2 ms | 3,906 / 3,906 | 7 | 204 MiB | 147 ms |

The intervals exclude startup, sensor warmup, final flush and post-run verification. The wet trial had two callbacks over 50 ms. Heap sampling excludes workers, native storage and GPU allocations. No REFe inference ran during these trials. The benchmarks preceded the final median end-contact and import validation changes. The model weights, FP32 settings and controller are unchanged. The earlier reference-model runs remain slower than real time.

## Reproduce

Run `npm test`, `node tools/openroad.mjs check`, `node tools/overpass.mjs`, `node tools/mosaic.mjs --overpass` and `node tools/evidence.mjs --openroad`. For live timing run `node tools/continuous.mjs 90 3 --lens` and `node tools/continuous.mjs 65 4 --lens --rain` separately. The appearance comparison uses the private reference frames in the local development area. The report contains derived statistics and simulated views only.
