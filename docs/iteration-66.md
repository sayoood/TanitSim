# 66 · Traffic vehicle surfaces in the driving cameras

[Compare the reported wagon](../evidence/TaniWorld-coachwork66.mp4) · [Follow a braking wagon with the Q4](../evidence/TaniWorld-follow66.mp4) · [Inspect all six rears](../evidence/coachwork66-fit.jpg) · [Inspect braking with a left turn signal](../evidence/coachwork66-lamps.jpg)

![The original finish and the current finish from the same camera](../evidence/coachwork66-pair.jpg)

## Using this build

Reload the simulator before driving. Under **Weather & time → Traffic vehicle finish**, choose **Light road dust** for the new default, **Separated materials** for clean vehicles or **Road spray** for more visible residue. **Original scan** restores the earlier geometry and finish for comparison. Set this before starting a trip or recording. **Vehicle reflections** remains independent. The example uses **Streets + windshields**. The materials affect Drive, recorded sensor images and the REFe camera path. Previously recorded JPEGs remain unchanged.

## Why the blue sheen appeared

The photographed wagon and black car share a failure mode across six imported models. Within each vehicle one material covered the entire shell. Smooth, dark areas could be mistaken for glazing and the bumpy scan normals bent a reflection across the body and tail lamps. [Pass 64](iteration-64.md) separated the regions and damped the normal map on broad paint surfaces. [Pass 65](iteration-65.md) added surface variation fixed to the car and measured which visual features stayed trackable as the viewpoint moved.

This pass added window-edge trim, a ceramic border, a rear shelf shadow and a centre brake lamp on the five passenger cars. Brake and indicator light now comes from the fitted rear lamp regions. The old ellipsoids were visibly floating outside the body. The first turn-signal test also exposed an invisible indicator on the van. Its vertical cover and amber region were refitted and all six vehicles were retested. Front beams and indicators retain the original implementation.

## Physical fit and recorded ground truth

The review found two plates below the tailgate recess and a partially buried hatchback plate. The [plate fitter](../tools/plate66.py) estimates the slope of each recess and clips nearby mesh triangles to the projected 530 × 116 mm plate. [Five sets of measurements](../evidence/plates66.json) place the front face 6 mm beyond the highest local point in vehicle Z. A shared 27 mm deep [plate carrier](../src/hatch.js) attaches it to the surface. The van retains its existing mount. The angles are fitted to these scans. They are not manufacturer CAD measurements.

* [Rendered tests](../evidence/coachwork66-review.json) compare 24 paired views, including all six models at 0°, 80° and 150°, the corner by the bike docks, night, snow and a calibrated camera. Original mode matched the archived reference in RGB, depth and ID. Geometry changed with the new carriers. The largest fraction of altered depth samples was 1.80%. None changed where both renders reported background. Three oblique views differed at 5, 130 and 74 object ID pixels respectively. The other 21 masks were identical.
* [Image measurements](../evidence/lamps66.json) compare the brake and turn states with fixed sensor regions. Both rear lights brightened on all six models. Five centre lamps brightened. The correct side gained 165 to 1,207 green-channel samples above the 50-level change threshold in the amber tests, and the opposite side had zero. The brake release returned to the unlit JPEG hash on each model. These checks cover six straight rear views. They do not measure candela or all viewing angles.
* [Installed run](../evidence/coachwork66-installed.json) reproduced all 48 staging JPEG, depth and ID hashes, as well as the brake and both indicator state hashes for each of the six models. The recorded clip reopened with 21 rows, 44 image samples, light dust and progressive traffic. Chrome reported no shader or page errors. On the RTX 4060, CAM_R0 median and p95 were 12.80 / 17.50 ms for the original and 9.65 / 17.40 ms for the default across 28 warm measurements each. The timing includes sensor rendering, readback and JPEG encoding. Variation between runs precludes a speedup claim. It excludes the scene update, three other cameras and neural inference.

## What changed for a vision algorithm

The [patch protocol](iteration-64.md) uses reprojection and a coarse estimate of motion. The comparison below rejects any 11 × 11 source or destination patch where a single depth or ID sample differed between the two finishes. This excludes the edited geometry and changes the denominators from previous passes. Higher success means more geometrically eligible points with sufficient contrast, correlation and localization accuracy.

| Camera path | Eligible samples | Original | Default | Median localization error in pixels |
| --- | ---: | ---: | ---: | ---: |
| Orbit around parked wagon | 14,915 | 41.48% | 46.97% | 1.31 → 0.96 |
| Calibrated right camera passing two cars | 6,478 | 37.50% | 44.44% | 2.42 → 1.48 |
| Calibrated front camera approaching parked white sedan | 943 | 70.31% | 67.23% | 0.70 → 0.84 |
| Calibrated front camera following moving wagon | 4,442 | 61.77% | 68.51% | 0.83 → 0.72 |

[Parked results by height](../evidence/coachwork66-correspondence.json) · [Moving target results](../evidence/follow66-correspondence.json) · [Drive telemetry](../evidence/follow66.json) · [Movie verification](../evidence/follow66-review.json)

The white sedan remains a regression. The moving sequence gained usable texture. Among just the 3,748 patches with enough contrast in both versions, its match rate actually fell from 71.96% to 69.24%. Glazing and highlights can move relative to the visible surface. This metric cannot tell whether a matching failure is an optical defect. It does not evaluate detection quality, real-world transfer or REFe decisions.

![Calibrated forward view when the wagon is stationary at red](../evidence/follow66-comparison.jpg)

The [moving case](../tools/follow66.mjs) starts the Q4 at 8 m/s with a wagon 15 m ahead at 6 m/s. Seed 42 and density 30 are fixed. The built-in route pilot and traffic simulation run at 60 Hz. The film shows seconds 12.0 through 25.9 as 140 pairs at 10 Hz. Both renders use the same physical state. The matcher projects points through the wagon's moving coordinate frame. The wagon stopped and restarted. Its brake lamps were active on 112 samples. The Q4 crept down to 0.31 m/s and reached a minimum centre distance of 7.24 m. There were zero reported contacts or emergency clamps. This is a simulator-driver run. The last [assisted REFe driving test](iteration-59.md) still missed the turn and the 100 ms requirement.

## Review and reproduction

Material separation, brake response and plate clearance passed the specified checks. Broader appearance and visual transfer remain open. The original low-resolution bodies, some baked shading, coarse wheels and uneven reflections remain visible close up. Glazing uses a shaded cabin approximation, with opaque depth. The material changes apply to traffic and parked cars and the delivery van. The Q4, A6 cabin, bus and large truck keep their own materials.

From the project directory, with Chrome, Playwright, Node, FFmpeg with libass, ffprobe, Python, Pillow and NumPy installed, run the following in order. The installed build passed 268 regression tests. The comparison scripts write local files under comparison64 and comparison66.

```powershell
node --import ./tools/test-imports.mjs --test tests/*.test.mjs
python tools/plate66.py
node tools/surfaces64.mjs --disk --archive
node tools/surfaces64.mjs --disk --trim --film --vision
node tools/encode64.mjs --trim
python tools/check66.py
python tools/match64.py --trim
node tools/follow66.mjs --disk
node tools/encode-follow66.mjs
python tools/match64.py --follow
```

[Previous motion review](iteration-63.md) · [Photo-assisted bicycle geometry](iteration-62.md) · [Driving data and sound](iteration-61.md)
