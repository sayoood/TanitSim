# 71 · Side street traffic and the railway underpasses

[Watch the comparison](../evidence/TaniWorld-portal71.mp4) · [Open the recording in Replay](../evidence/TaniWorld-portal71.zip) · [Review the measurements](../evidence/review71-installed.json)

![The road under the railway at twilight in the rain](../evidence/portal71-installed-624wideNight.jpg)

## Following a car through a dead end

A side street car that reached 117 m used to relocate to the other approach at 115 m and acquire a new track ID. A stationary camera on Central Boulevard captured a 231.98 m change in one 60 Hz step. It was possible to see the car vanish from clear asphalt. The same test with the new controller kept ID 310. The maximum step was 0.178 m. The car signalled left, drove around the end of the road and returned on the opposite side.

The [rear axle path](../src/turnaround.js) uses a 3 m linear ramp in curvature, a 5.23 m radius arc and a mirrored ramp. The yaw integral is exactly π. A 512-interval midpoint table gives position, with each model’s measured rear offset applied along the tangent. The same path locates the paint. Wheel motion integrates travel separately on the inside and outside, including the front axles. The controller limits approach speed, separates merging traffic before the taper and checks the ego footprint ahead through the bend. The final overlap check remains active. All four short roads have a closed end. The Promenade through roads keep their original connection.

### What the checks cover

- [Three 180 s traffic trials](../evidence/traffic71.json) ran the default, dense and slow populations with smooth acceleration enabled. They completed 38, 83 and 73 turnarounds. The audit saw no metre-scale jumps or changes of track ID among the sampled side traffic. Vehicles on the turn paths recorded no vehicle overlaps or curb crossings. The longest period below 0.05 m/s was 8.07 s in dense traffic. Peak braking was 6.5 m/s². Waiting for gaps can still involve hard braking.
- During development the two-lane taper allowed two cars to reach it together and trigger a one-frame stop. Giving the following car room to yield earlier removed these events in the three retests. The [regression cases](../tests/turnaround71.test.mjs) also check reversed actor ordering, a return lane temporarily occupied by a Q4 and the six car geometries in both directions.
- [Browser trials](../evidence/roll71-installed.json) ran the live keyboard handler and a pause at speed. W + D and Up + Right each exited 26.17 m east with zero contacts. These are moving turns. The stopped Q4 is a separate test.
- All 286 Node tests passed on staging and on the G drive installation. The [independent numerical checker](../tools/review71.mjs) also verified the video frame count, replay and keyboard traces. It assigns no subjective realism score.

## Sensor evidence

![The railway from the approach](../evidence/portal71-installed-624wide.jpg)

The [browser test](../tools/portal71.mjs) places a stationary Q4 with a 38° forward pinhole camera at x = 87, z = −60.6, height 1.55 m. The single car starts at x = 50 at 10.66 m/s. Its movement thereafter comes from the traffic controller. This is a fixed-step traffic experiment with REFe disabled. The two 66° stills use x = 75 and do not feed back into the simulation.

The [old](../evidence/portal71-old.json) and [installed](../evidence/portal71-installed.json) captures use 1280 × 720 RGB. The 17 s ZIP contains 341 state samples at 20 Hz and 86 synchronized RGB, axial depth and instance frames at 5 Hz, including both endpoints. Replay reads this ZIP directly. The checker reopened the ZIP and matched the 341 poses and all 86 camera JPEGs to the logged observations. It counted 1,048,107 labelled vehicle pixels across 56 visible samples. All had finite, unsaturated depth within 3.1 m of the expected longitudinal centre distance. The 341 camera JPEGs from staging and the installation matched byte for byte. The measured checks apply to these captures only.

The [video](../evidence/portal71.json) runs at 20 fps. It shows the last part of the old approach, then restarts the fixed clock at the same instant for the 0.71 run. Two labelled wide stills follow. Day and wet-night samples kept identical depth and instance hashes at the same positions. This checks geometric alignment. It cannot certify image realism or driving performance.

## Construction and references

The railway is a fictional combination of details from the [Petite Ceinture bridges](https://belairsud.blogspirit.com/archive/2013/07/17/l-oeil-sur-les-ponts-de-la-petite-ceinture-1-2971835.html), [Rue Watt](https://paris1900.lartnouveau.com/paris13/rue_watt.htm) and [Pont de Flandre](https://paris1900.lartnouveau.com/paris19/lieux/la_gare_pont_de_flandre.htm). The [3D structures](../src/rail-yard.js) include plate webs, diagonal braces, flanges, rivets, drainage, concrete abutments, pipes, lighting, warning stripes and shuttered entrances. Near detail appears within 67 m. These variations still share a repeated design. Artificial light falloff is approximate. Daytime tunnel shading and the condition of the road barriers need further visual work.

Surfaces reuse the CC0 [Concrete Wall 009](https://polyhaven.com/a/concrete_wall_009) and [Concrete Wall 005](https://polyhaven.com/a/concrete_wall_005) photographs documented in [assets](assets.md). The [paint finish](../public/enamel71.png) is a new image generated with the built-in image generator and used as a surface map. No SAM 3D reconstruction was used for this structure. Older recordings retain the earlier portal rendering.

### Image generation prompt

```text
Square seamless tileable PBR diffuse base color texture for a real-time 3D city simulation. Precisely perpendicular, tightly framed flat photographic material scan of a 2 by 2 metre section of painted iron on a historic Paris railway bridge. The entire image is uninterrupted worn blue-green, mineral-grey desaturated enamel paint, approximately #627d78. Fine realistic chalking and gritty grain, several thin vertical runoff streaks, small irregular scrapes to darker green layers and a few scattered tiny desaturated dark orange rust blooms. Faint oil grime. 93 percent paint still intact. Exceptionally natural, restrained patina. Cross-polarized overcast illumination, perfectly even exposure across frame. Orthographic, no relief lighting. Texture only from corner to corner. Absolutely no bolts, no holes, no seams, no edges, no panels, no objects, no lettering or graphics, no border, no shadows, no glare. Left edge matches right edge, top edge matches bottom.
```
