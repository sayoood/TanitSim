# Photographic image and unscripted streets

[Watch the film](../evidence/TaniWorld-Photoreal-110-1080p.mp4) · [Compare before and after](realism110.html) · [Browser check](../evidence/realism110/check110.json) · [Distance to photographs](../evidence/realism110/photo-distance.txt) · [Detector result](../evidence/realism110/detector.txt) · [Restore 0.108.0](../evidence/source-0.108.0.zip)

**Build 0.110.0 replaces the light, sky, camera response, asphalt, trees and façades with models driven by photographs, and adds a seeded director for street events.** Both parts have a switch. **Weather & time → Image → Original** draws the 0.108 picture. **Traffic & pedestrians → Street events → Off** is the default at every earlier start. Number 0.109 was left free for the separate guard experiment (`tools/guard109.mjs`), which is not part of this build.

## For the next developer

| Topic | Where | How to switch it |
|---|---|---|
| Measured skies, sun, haze, exposure | `src/atmosphere.js`, `src/photo.js` | `w.photo` |
| Camera curve, contact shading, bloom, white balance | `src/photo.js`, used in `src/view.js` | `w.photo`, not in Eco quality |
| Photographed asphalt, granite setts, turf, cleared tracks in snow | `src/photo-surface.js`, `src/slush.js`, `src/pavement.js` | `surfaceUniforms.photoSurface` |
| Trees grown from photographed leaves, seasons | `src/arbor.js`, planted by `src/orchard.js` | `w.photo` |
| Façade depth, sky in the panes, mansard roofs | `src/paris.js`, used in `src/world.js` and `src/frontage.js` | `w.photo` |
| Car colour mix | `src/fleet.js`, `src/coachwork.js`, `src/street-glass.js` | `w.photo` |
| LED or sodium street lamps | `src/lighting.js`, `src/view.js` | `w.sodium` |
| Street events | `src/incidents.js`, called from `src/sim.js` | `cfg.incidents`: absent or 0, 1, 2 |
| Meshes and lights of events | `src/event-mesh.js` | |
| Seeded weather, season and time | `src/conditions.js` | Location → Random drive |

- `w.photo` and `w.sodium` are saved in each recording and are mandatory from 0.110. A recording without `photo` is drawn as before.
- `cfg.incidents` is saved in the configuration. Every frame of such a recording stores the active events. `validIncidents` rejects unknown types.
- IDs 8900 to 8959 are reserved for events. Pedestrian outfits for these IDs are fixed in `cast`.
- Starts 0 to 21 keep their numbers. Starts 22 to 24 were appended. Code still depends on the numbers.
- `illuminance.affect` overwrites `customProgramCacheKey`. A material with its own shader hook must set its key after that call, or two materials share one program.
- Fog, reflections, diffuse light and exposure come from one function, `lightState`. Change light there, not in `view.js`.
- `lightState` keeps its result between frames. Read it, never change it in place. An early version of the sodium lamps did, and the picture turned more orange with every frame. Single test pictures did not show this. `check110.mjs` now draws 150 repeated frames.
- Everything in the picture depends on the weather object and the simulation tick. There is no temporal accumulation, so a camera packet can be repeated.

## Image

**Sky and light.** Thirteen measured HDR skies supply the dome, reflections, diffuse light and haze. The sun follows atmospheric extinction. At noon the sun is about four times as strong as the sky, as measured outdoors. The exposure is a fixed function of the weather, never a feedback loop.

**Camera.** The scene renders into a floating point target with MSAA. Contact shading darkens indirect light only. Strong lights bloom. The curve was matched to the reference photographs. Clear sun gets more contrast than an overcast sky.

**Surfaces.** The road uses photographed asphalt with lane wear, cracks and repairs. One boulevard block is paved with granite setts. In snow, wheel tracks are cleared to wet asphalt between ridges.

**Trees.** Seven cultivars are grown at start-up by space colonization in about 0.13 s. Leaves come from photographs. They carry sunlight through the blade, turn colour leaf by leaf, fall and leave winter twigs.

**Façades.** Windows have depth and reflect the current sky. Stone has joints and grain. Street blocks have slate mansards, dormers and chimneys.

## Street events

A director places events ahead of the car. The same seed, settings and commands give the same drive.

| Event | Town | Motorway | Country |
|---|---|---|---|
| Pedestrian between parked cars, pedestrian behind a stopped van, delivery stop | ✓ | | |
| Hard braking by the car ahead, emergency vehicle | ✓ | ✓ | ✓ |
| Cyclist in the traffic | ✓ | | ✓ |
| Stranded car with triangle | | ✓ | ✓ |
| Lost cargo | | ✓ | |
| Fox | | | ✓ |

Event actors use the ordinary collision test, labels, depth and ID maps. Labels add `hazard_lights`, `emergency` and `stationary`. The route pilot and the traffic respond to events. Manual driving, REFe and TanitRL get no help.

New starts are **Street Life**, **Open Motorway** and **Wild Meadow**. **Random drive** picks a start, season, time, weather, lamp type and traffic from one seed and shows that seed.

## What was measured

| Check | Result |
|---|---|
| Test suite | 443 of 443, of which 430 existed before |
| Browser check | 11 of 11, including depth and ID maps of event actors, garage, three qualities, and 150 repeated frames without colour drift |
| Original image against 0.108, 22 views | At most 0.0004 % of pixels differ by more than 8 of 255 |
| Repeated four-camera packet | Identical JPEGs in all six test scenes |
| Route pilot with frequent events | 120 drives of 130 s, no contact, no deadlock |
| Similarity to eight photographs (DINOv2-small) | 0.353 → 0.414. The daytime town photographs score 0.433 among themselves |
| Distance of ten image statistics | 0.113 → 0.075. The photographs score 0.060 among themselves |
| Detector trained on photographs (YOLOX-S) | 252 → 243 vehicles above 0.3 confidence. **No improvement** |
| [Frame time](../evidence/realism110/frame-times.json), 1600 × 900, RTX 4060 | 7.0 → 10.2 ms on average over 22 views, two runs each. Typical views 7 to 13 ms. Rain at night 20 to 22 ms, before 12 to 20 ms |
| Installed application, 1920 × 1080, boulevard | 60 FPS |
| Simulation step | 1.2 ms, with events 1.25 ms |
| New assets | 16 MB |

The colour and brightness targets were set from the same eight photographs, so the image statistics are a fit and not an independent test. Eight photographs are a small sample. Eight of nine conditions improved in similarity. Snow in town stayed level.

The detector ran before the last correction of the sodium lamp colour, which changed that picture by about 1 %. The similarity values were measured again after it.

The detector finds the same cars slightly less often. The losses are in haze, snow and sodium light, where contrast is lower. The vehicle meshes are unchanged. This result gives no evidence that a perception model trained on these pictures would transfer better.

## Limits

- The pictures are closer to photographs. They do not replace real data for training a driving model. That claim needs a test on real, held-out driving footage, which this project does not contain.
- Vehicles and pedestrians are the earlier scans. Close up, people are the weakest part of the picture. Traffic uses six car models, one truck and one bus.
- Shadows come from one map, reflections from the environment. There is no path tracing.
- The world is one 4.9 km loop with side roads. Events vary, the geometry does not.
- The fox can pass through marker posts. Events pause at junctions and on the Promenade.

## Film

The film runs 8 min 48 s: [1440p master](../evidence/TaniWorld-Photoreal-110.mp4), [1080p](../evidence/TaniWorld-Photoreal-110-1080p.mp4), [720p](../evidence/TaniWorld-Photoreal-110-720p.mp4), [player with chapters](showcase.html#photo). Every driving shot is drawn by the installed build at 2560 × 1440 and Ultra quality, 60 pictures per simulated second. This is not a live screen capture. Two clips in the chapter on working with the simulator are earlier recordings: REFe on Mill Road (build 0.108.0) and the TanitRL ramp. They keep their old picture. The music is original and generated by `film110.py`, the vehicle sound comes from the simulator.

```
node tools/film110-ui.mjs --out=film
node tools/film110.mjs --out=film
python tools/film110.py film film.mp4
```

`--draft` renders 720p. `--only=d03,d08` renders single shots. The running order is `tools/storyboard110.mjs`.

## Repeat the work

```
npm test
node tools/check110.mjs --tree=.
node tools/soak110.mjs .
node tools/lab110.mjs --tree=. --set=survey --tag=after --out=shots
python -I tools/realism110.py compare dinov2.onnx folder photo_folder
```

`TANI_MODULES` may name a folder that holds `playwright-core`. The sets in `lab110.mjs` are `survey`, `refs`, `events` and `quick`. The assets are rebuilt by `skies110.py`, `tarmac110.py` and `foliage110.py`. Sources and licences are in [assets](assets.md).

## Clean-up, 22 December 2026

| Deleted | Size | Why it is safe |
|---|---|---|
| `stage/` in this project | 66 MB | The staging copy of this build. Every file is in the project in its final version. The only extra file, `foliage.webp`, was converted without loss to `public/foliage.png` |
| `C:\Users\Admin\AppData\Local\Temp\claude\s\977782174111\scratchpad\film` and three film copies next to it | 5.9 GB | Single shots and copies. The films in `evidence/` were verified by SHA-256. The tools above render them again |
| Other folders in the same scratchpad | 0.8 GB | Downloaded sources, models, test pictures and tools. Sources are listed in [assets](assets.md) |

Nothing that existed before 0.110 was deleted. Its source is in `evidence/source-0.108.0.zip`.
