# Cars 0.111: photoreal garage (topic `cars`)

## What exists
| file | role |
|---|---|
| `public/car-<key>.glb` | 19 real vehicle scans (Objaverse, CC0/CC-BY) that passed the 6 m gate; 1.2 to 3.9 MB each, 54 MB total; uint16 indices, float32 positions, int16 normals (KHR_mesh_quantization, no decoder needed) |
| `src/cars-catalog.js` | pure data (generated): `cars`, `byKey`, `classBoxes`, `modelFor(id,classIndex,region)`, `ofKind(kind)` |
| `src/cars.js` | three.js: `garage(loader?)` -> `{vehicle, preload, stats, load}`, `liveryKinds`, `finishOf(id)` |
| `tools/cars111.py` | Blender 5.2: import, material classes, orientation, scale, wheels, lamp and plate points. NO decimation any more; writes a full resolution GLB |
| `tools/cars111-opt.mjs` | meshoptimizer (npm `meshoptimizer` 1.3, MIT, only a build tool, nothing in the runtime): weld, `simplifyWithAttributes` per class, near / mid / far levels, GLB writer |
| `tools/cars111-models.json` | source uid, real length, class, region, kind, overrides (`flip`, `bake`, `tris`, `skip`) |
| `tools/cars111-catalog.mjs` | writes `src/cars-catalog.js` and `docs/notes-111/cars-assets.md` from the sidecars in `tools/cars111-data/` |
| `tools/cars111-studio.mjs` | headless studio (HDR sky, 3/4 front, 3/4 rear, side, 6 m / 30 m, noon / dusk / night, benchmark) |
| `tests/cars111.test.mjs` | catalogue, files, licences, sizes, determinism |
| `docs/notes-111/cars-assets.md` | licence register (author, licence, source, sha256) |

Rebuild one car: `blender --background --python tools/cars111.py -- <key> --src <objaverse glbs> --out <hires dir>`, then `TANI_MODULES=<node_modules with meshoptimizer> node tools/cars111-opt.mjs <key> --in <hires dir> --out public --data tools/cars111-data`, then `node tools/cars111-catalog.mjs`. Options in `cars111-models.json`: `flip`, `bake` (livery colours), `fill` (close pinholes up to N edges), `skip` (not shipped).

## GLB layout (what cars.js expects)
Three levels in one file:
- near (lod 0, below 22 m): one mesh per material class (`paint glass chrome trim rubber rim lamp_front lamp_rear interior`, or `livery` with vertex colours), `wheel_FL/FR/RL/RR` (pivot at the hub, rubber / rim / trim primitives, `wheel_F/R` on two-wheelers). Body 25 to 115 k triangles, wheels 0.7 to 17 k in total.
- mid (lod 1, 22 to 60 m): `mid_<class>` meshes and `midwheel_<tag>` nodes, 15 to 38 k triangles, wheels spin as well.
- far (lod 2): `far_paint far_glass far_trim`, 3 to 4.2 k triangles, 3 draws.
Nose along -Z, wheels on y = 0, origin at the footprint centre, scaled to the published length. Materials are replaced in cars.js by name, so the GLB colours do not matter; paint takes `paint(color)`.

How the geometry is made (this replaced the Blender collapse decimation that tore panels): vertices are welded by position and normal, every class is simplified separately with `simplifyWithAttributes` (normals as attribute, weight 0.8), absolute error 0.8 to 4 mm for near and 3 to 20 mm for mid, stopping at the error; only the budget (110 k body triangles, 9 k per wheel, 30 k mid body) raises the error. Positions shared by two classes are locked, so paint, glass and lamps stay closed against each other. The surviving vertices keep their original normals (no recompute). If the file would exceed 3.95 MB the near budget is lowered by 15 percent steps. `Prune` removes floating junk; `Permissive` is used only when a mesh with hard-edge seams cannot reach the budget otherwise.

## API (same contract as `vehicle()` in fleet.js)
```js
import {garage} from './cars.js'
const g=garage()                 // optional loader with loadAsync(url)
g.preload(['eclass','coach'])    // optional, returns a promise
const car=g.vehicle(id,{classIndex,region,key,livery,parked})   // returns at once, group child names 'running' and 'brake'
```
`opts.classIndex` (0..5, or -1 for a box truck, none delivered) picks a model of that traffic class through `modelFor(id,classIndex,region)` and scales it uniformly to the old collision length, so `userData.box` stays the old `[w,h,d]` of that class. `opts.key` picks a named model (`'coach'`, `'firetruck'`, `'f150'`, `'x5'` ...); then `userData.box` is the real size. `opts.livery`: `police-de police-us taxi-eu taxi-us ambulance` (colour, side decals, roof light bar or taxi sign on any clean scan, e.g. `eclass`+`taxi-eu`, `e63wagon`+`police-de`, `sprinter`+`ambulance`).

`userData`: `box variant finishId turns[-1|1] region entry livery`; functions
- `wheels(roll, steer)` roll in rad, positive = driving forward, steer in rad, positive = right turn (front wheels only)
- `paint(color|null)` THREE.Color or hex, `null` = back to the registration-share finish (`finishOf(id)`: white 25, black 20, grey 20, silver 12, blue 11, red 7, others 5 percent; xorshift-style integer hash of the id, tested over 20000 ids)
- `lod(distance)` returns 0 (< 22 m, near level, clear coat, transparent glass), 1 (< 60 m, mid level, standard materials), 2 (far mesh, 3 draws); call it with the camera distance every frame (cheap, swaps only on change)
- `siren(on, seconds)` flashes the roof bar of a police or ambulance livery
- damage: `dents = [{p:[x,y,z], dir:[x,y,z] (inward), depth, radius}]` (max 4, car-local metres), `crack(level 0..1, [x,y,z]?)` spider-web crack on all glass around the impact, `breakLamp('FL'|'FR'|'RL'|'RR'|true)`
- `ready()` promise, `stats()`

Dents run in the vertex shader of every car material (paint, glass, trim, chrome, wheels excluded) through `onBeforeCompile`; the compact falloff is multiplied by value noise so panels crumple instead of ballooning, normals tilt with the slope. Each car that gets its first dent switches to its own material instances with shared uniforms (programs are shared). `mesh.customDepthMaterial` carries the same hook for shadow and depth passes. For `pixels.js` ID/depth maps: the meshes of a dented car are plain `Mesh` objects (set `userData.rasterId` on the root's meshes as for fleet cars); their `customDepthMaterial` is a `MeshDepthMaterial` with RGBA packing and the dent hook.

## Integration patch for the lead (nothing of this was applied in shared files)
1. `fleet.js` `vehicle(data,i,parked,index)`: when `index>=0` return `garage.vehicle(i,{classIndex:index,region,parked})`; keep the old path as a fallback if `garage.stats().failed`. `bus()` / `truck()`: `garage.vehicle(i,{key:'coach'})`, `{key:'scaniaR'}`.
2. Per frame, after the actor moves: `car.userData.lod(cameraDistance)`, `car.userData.wheels(roll,steer)` (replaces `mountWheels` and `rolling-wheels.js`; `coachwork.js`, `street-glass.js`, `rear-optics.js` are not needed: these cars carry their own glass, lamps and paint, remove those passes for `variant` keys found in `byKey`).
3. Crash physics: `car.userData.dents=[...]`, `crack(1)`, `breakLamp('FL')`. Keep the dent list in the sim state so that replays re-render the same picture (no randomness inside).
4. The scene needs `scene.environment` (the HDR sky) for the reflections; materials use `envMapIntensity` around 1 and assume it. Paint, glass and lamps patch `lights_fragment_maps` to darken what is mirrored below the horizon (road and houses instead of bright sky).
5. `garage()` first request of a key downloads 1 to 4 MB; call `preload(keys)` for the models of a zone while it loads. Until then a two-box proxy in the right colour is shown.

## Gate result per model (carshow in the real NCAP City renderer at 6 m, noon, front and turned, after two attempts at most)
| key | result | near / mid / far tris | MB |
|---|---|---|---|
| bmw3 (touring, class 0) | pass | 110k / 33k / 4.2k | 3.64 |
| model3 (class 0) | pass after `fill` (pinholes between panels) | 114k / 32k / 4.2k | 3.44 |
| eclass (class 1) | pass, best model | 115k / 36k / 4.2k | 3.62 |
| etrongt (class 1, 4.99 m) | pass | 104k / 34k / 4.2k | 3.07 |
| eqe (class 1) | pass | 102k / 30k / 4.2k | 3.85 |
| rs6 (estate, class 2) | pass | 85k / 30k / 4.2k | 3.07 |
| e63wagon (estate, class 2) | pass, low poly source (43k) so softer | 38k / 30k / 3.9k | 1.85 |

| fiat500 (class 3) | pass | 104k / 33k / 4.2k | 3.87 |
| astra (class 4) | pass | 103k / 33k / 4.2k | 3.39 |
| fabia (class 4) | pass | 116k / 38k / 4.2k | 3.48 |
| sprinter (van, class 5) | pass after `fill` (hood holes) | 87k / 33k / 4.2k | 2.88 |

| f150 (US pickup) | pass, tyre treads look pale | 96k / 31k / 3.9k | 3.93 |
| coach (bus) | pass, no separate wheels (static), faint panel-line jaggies | 59k / 30k / 4.2k | 2.40 |
| scaniaR (tractor unit) | pass | 49k / 29k / 3.6k | 2.03 |
| firetruck (US) | pass, stylised (soft baked colours) | 39k / 33k / 3.6k | 2.18 |
| scooter | pass | 98k / 31k / 3.1k | 2.49 |
| f2001 (race car) | pass | 27k / 19k / 3.6k | 1.16 |

Dropped (not in the catalogue, GLB removed): taxi (black texture patches, white tyres), tahoe (no window glass), rx300 (hole in the door, also after `fill`), sprinter06 (white tyres), ram and silverado (missing or torn tyres), fpiu and duster and octavia and i20 (hood, doors or tailgate modelled open), passat (shredded wheel), chargerpd (torn wheel and body), crownvicpd (grey tyres after the second attempt). s60, golf2 and m3 were not shipped (not reviewed to the gate, m3 had an open roof). Police, taxi and ambulance are therefore liveries on clean scans (`liveries.jpg`).

## Numbers (headless Chrome, 1920x1080, shadows on, 25 cars between 7 and 90 m ahead, 60 frames, GPU-synced readback)
| | old fleet.js cars | new garage |
|---|---|---|
| 25 cars | 2.3 to 2.5 ms, 102 draw calls, 486 k tris | 5.6 to 5.8 ms, 351 draw calls, 938 k tris (5 near, 11 mid, 9 far) |
| 12 cars | 1.9 ms | 4.2 ms |
So 25 cars cost about +3.2 ms over the old ones. Most of it is the 5 near cars (about 100 k triangles each, drawn twice with the shadow pass); a car that is not casting from the near level would save about 1 ms. Far car: 3 meshes at 3 to 4.2 k triangles.
Evidence images in `docs/notes-111/cars-evidence/`: `carshow_final.jpg` (all 19 in the real renderer, 4 cars per picture), `carshow_saloons.jpg`, `carshow_pickup_van_bus.jpg`, `liveries.jpg`.
`carshow` here is the lead's script with a changed slot order (2 cars per row stay fully in the frame); the renderer and the city are the same.

## Honest limits
- Not found with CC0/CC-BY and usable geometry: a Chinese-market sedan, a US school bus, a box truck, a city bus, a bicycle, a motorcycle (only a scooter), a real police car, a real ambulance, a US sedan other than via liveries. Region `cn` is only a tag (model3, eqe, fit, x5, coach). Classes 3 to 5 have 2, 2 and 1 models; class 5 (van) has only `sprinter`.
- Source quality varies: e63wagon, rx300-like low-poly sources (below 100 k) stay soft; fit and f150 show scan noise in the paint. Tyres are the weakest part on f150 (pale treads), rims on sprinter (hub caps are a few facets).
- Mirrors are part of the body mesh, width in the catalogue includes them. Brand relief that is modelled geometry (Mercedes star, BMW kidney, Audi rings) is still there; logo materials and plates were removed.
- Interior is a flat dark class (seats kept as dark geometry, no textures).
- Vans in class 5 are scaled to the old 5.04 m box (real length 5.9 m), the Fiat 500 by 1.14 to sit in class 3.
- The dent hook and crack overlay work on the near level; at lod 1 and 2 the damaged car shows the dents but no crack overlay.
- cars.js changes this round: mid level, thresholds 22 / 60 m, new finishes table (moved into cars-catalog.js together with `finishOf`), far livery colours. API and file names are unchanged.

## Addendum by the lead: wheels, stance and lamps (`tools/cars111-wheels.mjs`)

The automatic wheel detection of the import had picked lamp and bumper pieces as "wheels" on some cars, so these pieces turned while driving. Two cars stood crooked. The new tool finds every tyre as the outermost circle that is closed on all sides, stands the car on its four tyres, centres it, separates wheels and body again and puts the lamp points on the skin of the car. Corrections it made:

| model | before | after |
|---|---|---|
| rs6 | lamp cluster and diffuser turned as wheels, body 28 mm too high | real wheels turn, tyres separated from the rims |
| etrongt | rolled 6.7 degrees and pitched 5.2 degrees, 85 mm off centre | upright, centred |
| bmw3 | front hubs 185 mm in front of the axle | on the axle |
| f150 | sunk 141 mm, chrome tyres | on the ground, rubber tyres |
| model3 | 39 mm too high, hubs 25 to 200 mm off | on the ground |
| scaniaR, fabia | drove backwards | nose first |
| bmw3, astra, fabia, fiat500, sprinter | no lamp points, dark at night | lamps at both ends |

`x5` and `fit` were removed: their windows are part of the paint. `tests/cars111.test.mjs` now checks ground contact, straight axles and lamps of every model.

Four models got the wheels of another model in their own size, because their rims did not survive the simplification: fabia and sprinter from eclass, e63wagon and etrongt from rs6 (`--donor=`). The seats of the fabia were painted like the body and are dark now (`--cabin=`).

## 0.112
Changes (files: `src/car-wheels.js`, `src/car-plates.js`, `src/car-interior.js` new; `src/cars.js`, `src/view.js` small edits; `public/moto-sport.glb` patched).
- Wheels: scanned wheels of four-wheeled cars are replaced at load by a parametric kit (profile lathe tyre with rounded shoulders, grooved tread, sidewall lettering and tread normal map painted once on a 2048x512 canvas, 7 rim designs: 5 alloy designs with curved spokes, pressed steel with hub cap for vans, truck wheel; brake disc, caliper, lug nuts, centre cap, dark wheel-house tube). Size per car from catalogue radius, width and rim radius by class. Two detail steps in the near level (full below 12 m, coarse beyond), coarse at mid level. Built in JS rather than Blender (no new files in public). `wheels(roll,steer)` contract unchanged.
- Plates: stroke-drawn plate glyphs; German EU plate (band, stars, two seals), French, four US designs, Chinese blue and green new-energy (EVs). Same plate front and rear. Plate follows the region of the scene. Cause of the Chinese plate in Germany: the fleet cache key in view.js did not contain the region; it does now.
- Interiors: cabin kit (dash, wheel, seats with head restraints, door panels, headliner, floor) fitted from catalogue numbers, seated driver on moving cars, parked cars empty. Scans with an own interior of 8000+ triangles only get the driver. Glass opacity .6 to .42, rear privacy tint on 30 percent of cars.
- Ego black box: the front lidar housing floated ahead of the concept nose; `seat()` in view.js now slides low housings back onto the skin and drops roof housings onto the roof (all ego models).
- Moto: moto-sport had a 58-vertex full-size tyre disc inside the steering node (the ghost wheel); removed.
Limits: e63wagon (10k paint triangles), eqe (7k) and f150 (1.9k) stay low poly, arch polygons remain; no replacement models were searched or found. No Chinese-market car, city bus or box truck added. Body normal smoothing, paint orange peel and lamp review not done. Frame time of the new wheels not yet measured against 0.111 (Little Germany shot p50 76 ms on a shared GPU). Pictures: `docs/notes-112/cars/`.

### 0.112 round 2
- e63wagon is out of `modelFor` (file and catalogue entry stay, old recordings load); bmw3 (touring) now also fits class 2, so estates are rs6 and bmw3. `tests/cars111.test.mjs` passes (9/9).
- Wheel openings: `tools/cars112-arches.mjs` measures the opening outline of each paint mesh (outer skin vertices around the hub, 48 angle steps) into `src/cars-arches.js`; `src/car-arch.js` fits a low-order Fourier outline and lays a rounded black moulding (5 rows, about 7 cm band) on it, merged per level into one mesh with the wheel houses. Clean on eclass, rs6, bmw3, fiat500 front; fabia and fiat500 partly; no outline (too few skin vertices) for etrongt, astra, f150, scaniaR, so those keep their facets. eqe/fabia/f150 normal welding and smoothing was NOT done.
- Roof rails and pillars of rs6 and bmw3 checked at 2.6 m: no plank, normal black B pillar. The grey plank on e63 was my headliner box (shortened and lowered earlier).
- Ego: q4, a6, avant checked from behind and side, housings sit on the roof, no floating box; the ego rims (Audi rings, red calipers) are as good as the kit, kept. The ego plate in Germany is a French-format plate from fleet.js (not changed, not my file).
- Plates in one page session Little China, Germany, America, China again: blue and green CN plates, German plates, US plates, no leak (`verify-worlds-distances-day-night.jpg`, also 3, 6, 15 m day and night at hours 14 and 22.5, Little Germany).
- moto-sport: besides the tyre disc, the REAR brake disc was attached to the steering node (turned with the bars, did not spin): removed. Checked in the moto studio; the rider in-game shot failed (no rider within reach in the lab seed), so not seen in the game.
- Speed: wheels no longer cast shadows, fine wheel step below 7 m, coarse wheel = tyre + one merged rim mesh, wheel houses and arch mouldings merged per car. Bench of 24 cars in the studio: kit costs 0.2 ms. In the lab scenes the kit-on versus kit-off difference was about 5 ms; the old-versus-new comparison (60 frames, same seed, old cars.js in `--tree`) was disturbed by other GPU jobs: pairs gave de 15.7/17.1/18.4/22.4 old against 19.3/19.7/21.3/22.7 new, cn 18.7/20.3/22.2/23.2/34.3 old against 24.8/26.5/27.4/28.1 new. The +5 percent limit is therefore NOT demonstrated; probable range 0 to +30 percent. Cause not isolated (draw calls equal to old). Flags in `KIT` (cars.js) allow A/B tests.
- Not done: bus, Chinese-style EV (cn already draws model3 and eqe with green plates), body normal welding.
