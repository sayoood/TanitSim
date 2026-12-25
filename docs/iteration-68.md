# 68 · Front lamp fit and night lighting

[Watch the angle sweep](../evidence/TaniWorld-headlamps68.mp4) · [Compare six daylight views](../evidence/headlamps68-day-fleet.jpg) · [Check turn signals](../evidence/headlamps68-right-fleet.jpg) · [Inspect all six at night](../evidence/headlamps68-night-fleet.jpg)

![The previous and revised wagon at the same angle](../evidence/headlamps68-pair.jpg)

Reload TaniWorld to pick up **0.68.0**. Under **Weather & time → Traffic vehicle finish**, choose **Separated materials**, **Light road dust** or **Road spray** to see the revised lamps. Light road dust remains the default. **Original scan** remains available. Older recordings retain their existing images. Scene reconstruction reads the recorded material version.

## What the camera now sees

The wagon's missing-looking daytime headlamps came from the imported scan. Its lamp area shared the underlying vehicle finish. At night, separate shapes added outside the body made much of the light visible, including in the depth camera. Those shapes used essentially the same spacing and height on different cars.

The [survey](../tools/fit68.py) intersected front-facing rays with both sides of each textured vehicle mesh. The [six fitted covers](../evidence/fit68.json) use a quadratic profile across vehicle width with a linear correction for height. They have 230 to 238 usable samples per vehicle. The 95th percentile of the absolute depth residual ranges from 11.1 to 27.6 mm. Each of the twelve glare positions uses the local mesh hit at the individual projector centre. The visible lamp remains on the original shell.

The [optical shader](../src/headlamps.js) uses the fitted normal to refract the viewing ray into an approximate 23 mm recess. Rounded projectors, rectangular LED modules, secondary reflectors and amber strips respond to viewing angle and lamp state. The housings are evaluated analytically in three dimensions on the scanned surface. The internals have no separate collision geometry. Only the six passenger and delivery vehicle variants use these profiles. Trucks, buses and the Q4 keep their own lighting.

![White van with glare enabled](../evidence/headlamps68-night.jpg)

The first version cut off the glow where the depth-tested sprite crossed the body. The second version retained too much saturation. The [final glare blend](../src/glare.js) scales display-space scatter by each channel's remaining brightness range. A soft shoulder compresses bright bodywork under dipped beams. This is a visual approximation. The values have no measured photometric calibration and the exposure control and sensor response still need comparison with a real automotive rig. Surface irregularities remain visible on the bonnet, grille and wheels.

## Review

[Original 0.66 capture](../evidence/headlamps68-reference.json) · [Staging](../evidence/lights68.json) · [G drive build](../evidence/headlamps68-installed.json) · [Sensor measurements](../evidence/checks68.json) · [Cross-checks](../evidence/review68.json)

* Six vehicles × ten settings × two rendering paths. Both paths rendered at identical poses. Camera tests included head-on, oblique, grazing, night, signal, calibrated CAM_F0 and original scan settings. The video rotates a stationary model through three 72-frame comparisons. It is an inspection sequence.
* All 60 paired instance masks matched. Depth changed only in 30 illuminated or indicating cases, between 582 and 3,529 pixels per changed image. All changes were on labeled pixels with the same owner. No depth or ID hash differed between the staging and installed runs across either path.
* Daytime amber changes in the two fixed front lamp regions produced 541 to 666 qualifying pixels on the requested side and zero on the opposite side. With dipped beams, the right indicator produced 289 to 500. The oncoming vehicle's right is on the left of the image. [Sensor test](../tools/check-lamps68.py)
* In six 590 × 292 crops, pixels with every decoded JPEG channel at least 250 fell from 191,714 to 16,244 with glare off and from 286,450 to 18,738 with glare on. These counts describe the particular close-ups. The blend can also reduce perceived lamp intensity at distance. They do not measure sensor saturation in electrons.
* The 0.66 compatibility path in staging reproduced 59 of 60 archived JPEGs. The cream hatchback's left indicator differed in 239 pixels by at most six code values. Across the two 0.68 launches, 117 of 120 JPEG hashes matched. The mismatches were two legacy left indicators and the revised black sedan at night. Treat individual captures as the immutable inputs to comparisons. Do not assume identical RGB from rerendering.
* The RTX 4060 staging run alternated 28 warm CAM_F0 sensor calls per profile. Median / p95 were 10.70 / 12.80 ms with the older front and 10.45 / 13.08 ms with the new front. These timings include readback and JPEG encoding, excluding scene update and inference. Small differences between runs do not establish a speedup. The recording reopened with 21 rows, 44 image samples and the front optics setting. The installed build passed 272 tests.

## REFe under night lighting

[Inspect 24 paired predictions](../evidence/TaniWorld-REFe68.html) · [Raw four-camera sets](../evidence/surface-packets68.zip) · [Responses](../evidence/surface-inference68.json) · [Reference path](../evidence/pilot68.json) · [Daylight study and FP8 results](iteration-67.md)

![The largest change in the nighttime native run](../evidence/surface-review68.jpg)

I repeated the [daytime experiment](iteration-67.md) at 22:00 with glare and crossing illumination enabled. This time both branches used the same updated paint, rear trim and light dust. The treatment changed front optics, night highlight compression on the vehicle shell and the associated glare. The route pilot drove the Q4. Native FP32 and the existing mixed engine evaluated the JPEG packets offline. No trajectory was sent back to the simulator. The same six poses produced identical repeat images and raw digests within each engine.

* Native changed its highest-ranked proposal at 18 and 24 s. The largest displacement between corresponding waypoints was 0.408 m. Mixed changed three proposals with a maximum displacement of 0.701 m. Within each engine, the throttle, brake or coast category was unchanged at all 24 observations.
* The native mean one-second discrepancy from pilot motion rose from 0.228 to 0.230 m. Average four-second endpoint discrepancy fell from 5.506 to 5.501 m, with 11 of 24 revised predictions closer. The changing light alters predictions. These differences do not demonstrate a meaningful accuracy gain. Pilot motion is one simulated driving policy.
* On the revised images mixed and native chose the same proposal index in 24 of 24 cases. The maximum waypoint discrepancy was 0.116 m and no raw response matched bit for bit. Offline medians / p95 across 48 packets per engine were 1184.39 / 1221.43 ms for native and 188.49 / 192.85 ms for mixed. None met 100 ms. Spark remained occupied by the leased extraction service. These are PC measurements.

## Reproduction

Run in a private local working copy. Node, Playwright, Chrome, FFmpeg with libass, ffprobe, Python, Pillow and NumPy are required. The model tests additionally require the local private checkpoint and verified mixed engine described in [study 67](iteration-67.md). The installed check can use a separate working directory containing comparison68/base.json and an evidence folder. The supplied [file checks](../tools/review68.mjs) can be run on the published data without launching REFe.

```powershell
node --import ./tools/test-imports.mjs --test tests/*.test.mjs
python tools/fit68.py
node tools/lamps68.mjs --disk --ref
node tools/lamps68.mjs --disk --film
python tools/check-lamps68.py
node tools/encode68.mjs
node tools/lamps68.mjs --disk --installed
node tools/surface-packets67.mjs --disk --lamps
python tools/surface-inference67.py --lamps
node tools/pilot67.mjs --lamps
node tools/view67.mjs --lamps
node tools/check-view67.mjs --lamps
node tools/review68.mjs
```
