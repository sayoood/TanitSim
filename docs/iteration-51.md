# Matching the Audi cabin photographs

[Watch six browser views](../evidence/TaniWorld-A6-51.mp4) · [Open the editable Blender file](../evidence/TaniWorld-A6-51.blend) · [Inspect the GLB](../evidence/TaniWorld-A6-51.glb) · [Replay the drive](../evidence/A6-51-Canal.zip)

## What changed

**Cameras & drone → Audi A6 e-tron → Load vehicle & restart here** opens the road angle. Press **J** to cycle between Road, Cockpit and Passenger display. The URL option `?vehicle=a6` opens Cockpit. Start and destination, the pilot, the four REFe cameras and the steering wheel are independent of these viewing angles.

![Cockpit after fitting](../evidence/a6-51-cockpit.jpg)

The glazing now reveals a front and rear cabin with head restraints, seams, posts and seat belts. Each perforation on the steering wheel grip has a lip, recessed wall and floor. An original [generated leather grain](../public/a6-grain.png) varies bump, color and roughness across the molded parts. The auxiliary screen now follows the simulated time and weather. Driver anatomy, vehicle HVAC and energy management are outside this model. The exterior remains an inferred Sportback, with the dimensions and sources in [the vehicle report](iteration-50.md).

[Driver](../evidence/a6-51-driver.jpg) · [Passenger](../evidence/a6-51-display.jpg) · [Side](../evidence/a6-51-side.jpg) · [Front](../evidence/a6-51-front.jpg) · [Rear](../evidence/a6-51-rear.jpg) · [Rain](../evidence/a6-51-rain.jpg) · [Night](../evidence/a6-51-night.jpg)

## Segmentation and camera fit

[Meta SAM 3](https://github.com/facebookresearch/sam3) ran locally on the PC with the cached checkpoint. It measured candidate outlines for traffic lights, signs, vehicles and two cabin views from four user-supplied photographs. [The extraction script](../tools/reference-profiles.py) saves mask spans, pixel counts and source hashes in [the measurements](../evidence/reference-profiles.json). Small false detections and masks spanning several objects are present. No source frames were uploaded to a model service. [SAM 3D Objects](https://huggingface.co/facebook/sam-3d-objects) requires access approval, which was pending. All car geometry is custom modeled.

An independent reviewer found that the earlier wheel occupied too much of the frame. [The fit](../tools/a6-fit.py) minimizes weighted errors of pinhole projections against visible bounds and two manually located emblem centers. The second photograph cuts off the bottom of the rim, so that coordinate carries zero weight. The first rim occupies 56.65% of the photo height. Its estimated projection went from 67.56% to 57.89%. The projected second emblem is visible at about 30% from the left and 89% from the top. The target was 27% and 93%. The first rear mirror remains partly cut off. These [sparse projection estimates](../evidence/a6-51-fit.json) describe screen composition. The original focal lengths and physical mounting distances remain unknown. REFe uses its own calibrated camera poses.

## Independent formats and replay

[The exported GLB](../evidence/a6-51-export.json) reloads as 91 meshes with 322,532 triangles including glazing. [Blender 5.2](../tools/a6-blender.py) imports the assembly, adds four inspection cameras, reconstructs the leather bump nodes, packs the textures and reopens the file. The [reopened scene](../evidence/a6-51-blender.json) contains 13 packed images. The mirror feeds and instruments animate in the browser. The portable files hold a static pose. [Recomputed vehicle profiles](../evidence/a6-51-profile.json) reproduce the previous collision source byte for byte.

[Installed browser check](../evidence/a6-51-confirmed.json) recorded 135 JPEGs and 269 states. The route pilot stopped 0.187 m before the Canal Passage endpoint without contact. All 16 instrumented sensor passes excluded the ego model. Up to 107 pixels per paired image differed in the matched comparison, maximum channel difference 3/255. Repeats also varied. [Rendering checks](../evidence/a6-51-build.json) found no WebGL errors in nine views.

## Rendering cost and open issues

In a [short installed PC test](../evidence/a6-51-cost.json), Balanced at 1600 × 900 on RTX 4060 averaged 135.6 frames/s from the front, 92.6 from drone, 48.6 from Road, 52.9 from Cockpit and 41.7 from Passenger. Each cabin frame rendered two mirrors. The previous cockpit test measured 75.2. Ultra Road also ran faster than Balanced Road in this session. These sequential trials do not isolate material cost. Repeat under matched load. They omit recording, UI and REFe.

The independent reviewer scored the first pass at 80/100 cumulative, 72.5 without inherited endurance credit. Exterior trim is still simplified. The reviewer has yet to reassess the adjusted cameras. The previous [four-camera drive](iteration-50.md) remains the reference for that revision. No precision, real-time or autonomous driving claim follows from the appearance tests.

