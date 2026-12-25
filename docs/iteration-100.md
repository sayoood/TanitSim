# Tanit Garage · Lighting and sound

[Compare 11 viewpoints](garage-compare.html) · [Watch the 52-second film](../evidence/Tanit-Garage-100.mp4) · [Open the six-minute presentation](showcase.html) · [Garage controls and tasks](iteration-92.md)

In [TaniWorld](http://127.0.0.1:4173/), open **Garage**. Select **EV charging bay** and choose the parking pilot. Use the front camera to inspect the socket, lead and reflections in the parked car. Switch to Drone for the final clearance. Select **Ramp up · P1 to P2** and Cabin to see the low beams rise with the grade. Enable sound to hear the garage mix.

## What changed

The reference was the [Q-Park conversion in Chartres](https://www.q-park.fr/fr-fr/news/transformation-de-parking-prive-a-parking-public/), particularly the [ceiling services, lighting and wayfinding in the conversion photographs](https://europeanparking.eu/wp-content/uploads/2024/12/2_france_chartres_conversion_presentation_revision-2022.pdf#page=8). Tanit Garage retains its original three-deck layout. The [new geometry](../src/garage-world.js) includes cable trays and brackets, sprinklers, ventilation grilles, lift controls, doors with glazing, fire cabinets and a curved lead on a two-socket charger. These details use instanced meshes and a swept tube. They do not come from SAM 3D.

* **Lighting.** The [floor and wall shaders](../src/deck-field.js) share physical fixture positions with the ceiling geometry. Floor illumination falls approximately as the square of h² / (h² + r²), with h the mounting height and r the plan distance to a strip. A second term approximates a blurred reflection at the projected ray intersection. The last row is finite. The floor darkens around perimeter walls and column bases. Pattern filtering limits distant seam flicker.
* **Paint and glass.** A [Three.js cube camera](https://threejs.org/docs/pages/CubeCamera.html) captures six 128-pixel faces from the assembled start deck once per layout. The static environment drives both material reflections and the custom window shading. Glass no longer samples the outdoor sky inside the garage. There is one fixed reflection origin, so moving objects and different bays do not produce exact mirror images. The probe stays fixed through ramp travel.
* **Vehicle.** Each headlamp follows the chassis grade and remains on inside the building. In shadow-enabled profiles two 512-pixel spotlight shadow maps allow columns and cars to block the beam. The renderer refreshes after an overhead cutaway. These lights are approximations without measured beam profiles.
* **Sound.** The [audio mixer](../src/audio.js) excludes parked vehicles and other levels, and suppresses rain, snow and outdoor wind inside. The [stereo renderer](../src/road-synth.js) adds a short early reflection and damped cross feedback to the exterior mix. Representative travel distances are 4.9, 12.7 and 15.3 m. Cabin sound reduces the return level. These are designed effects with no acoustic survey.

## Verification

The [camera comparison](garage-compare.html) switches between builds 0.99.0 and 0.100.0. The [survey](../tools/survey100.mjs) captures the same seven front viewpoints and four 960 × 512 pinhole sensors in both. Each of the four JPEGs must repeat byte for byte after switching to Drone and back at a fixed state. Every current image hash matched between the [staging survey](../evidence/tanit100-stage.json) and [installed survey](../evidence/tanit100-installed.json). No WebGL or page errors occurred. The comparison viewer was checked at 1440 and 390 CSS pixels.

| Front view at the P1 entrance | [Earlier](../evidence/tanit100-before.json) | [Installed](../evidence/tanit100-installed.json) |
| --- | ---: | ---: |
| Main draw calls | 242 | 273 |
| Main triangles | 660,711 | 698,223 |
| Median with one pixel readback | 13.10 ms | 7.65 ms |
| p95 with one pixel readback | 16.30 ms | 15.60 ms |

Each trial used Chrome on the RTX 4060, Balanced, a 1500 × 930 browser window and 32 measured samples after six initial frames. Timings vary with scheduling and screen cadence. The test excludes initial scene setup, the one-time probe capture, video encoding and REFe inference. The difference in medians is insufficient to establish a speedup.

[Parking tests](../tests/garage-light.test.mjs) run the 15 Q4 tasks at 60 Hz for 1,200 steps apiece and require a parked result with zero contacts and speed at or below 10 km/h. The four filmed runs use this layout-aware controller. Timing comes from exactly two physics steps per video frame. The audio uses the corresponding control sample at 48 kHz, with presentation gain and limiting.

| Film time | Task | Minimum sampled clearance |
| --- | --- | ---: |
| 00:00 | EV charging bay | 0.57 m |
| 00:10 | P1 to P2 | 1.16 m |
| 00:28 | 60° reverse | 0.65 m |
| 00:40 | Parallel right | 0.68 m |

[Trial data](../evidence/film100.json) · [Media checks](../evidence/review100.json) · [Capture script](../tools/film100.mjs) · [Review script](../tools/review100.mjs)

The film contains 1,560 frames at 1920 × 1080 and 30 fps. Full audio and video decoding passed. Measured integrated loudness was −18.9 LUFS with a −7.2 dBFS true peak. The earlier six-minute presentation contains its original Garage and Graph chapters. The new film is a separate detailed view of this build.

The current vehicle body and obstacles use horizontal collision footprints. The doors, cable, cabinets and overhead fittings do not have individual colliders. Clearance here is a simulator measurement. The road [REFe trial](iteration-99.md) is separate. These demonstrations establish neither learned parking performance nor visual equivalence to a physical facility.
