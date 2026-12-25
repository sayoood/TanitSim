# TanitRLGym hall in TaniWorld (0.113)

The robot hall of `gym.html` is a real building in the second world (the Ring). It is a destination in the Navigator (N), a zone in the location list ("TanitRLGym", index 34) and is drawn on the maps.

## What you can do

- Navigator: From = Little Germany or Service Area (or the hall itself), To = "TanitRLGym - robot hall". The pilot drives about 1.3 km from Little Germany over Hauptstrasse, Marktstrasse Ost, Bahnhofstrasse, Feldstrasse, the new T junction (with lights), "Gym access", the forecourt, gate A and the 4.4 m aisle at 8-10 km/h and stops at a marked place under the big wall (hall z=-33). The trip ends there; "leave route" lets the pilot go on: right turn along the east wall, out of gate B, back to the forecourt and the road. No dead end.
- Starting from Little America, Little China and the Ring Motorway is NOT supported (the pilot leaves the road on those long routes); the From list only offers the supported places.
- Location menu: "TanitRLGym" starts on "Gym access" 100 m before the forecourt.

## Design and numbers

- Plan (pure numbers, headless safe): `src/hall-plan.js`. `layout(320)` from `src/gym-layout.js` (moved out of `gym-stations.js`, same numbers). Hall 53.84 x 83.2 m, 9.5 m high. Centre at OpenDRIVE (150, 1003.6), floor level 1.84 m. Hall x/z axes are the world axes, robots face -z (the big wall in the north).
- Roads: `src/hall-net.js`, built at the end of `ring()` with fixed ids `g1`..`g5` so old ids and seeds do not move. Feldstrasse is split exactly at x=150 (same polynomial), T junction with a signal. One-way loop of 3.8 m lanes: `Gym in` (aisle), `Gym loop`, `Gym out`.
- Decor/solids: `src/hall-decor.js` (walls, four row blocks per side as boxes, forecourt, 3 parking rows, chargers, lamps, trees). Render: `src/hall-world.js` (façade, gates with LED, glazed entrance, sign "TanitRLGym", totem, roof, trusses, light lines, displays on the walls, floor shader). Live robots: `src/hall-live.js`.
- Interior light: all interior materials use their own room light (equirect room map) and ignore sun/sky/street lamps, then multiply by `ROOM/exposure`. So the room looks the same at any exposure and day or night, and no daylight leaks through the roof. The ego car blends to the same room light when inside (view.js).
- Robots: loaded only when the ego is within 180 m, freed at 230 m (workers stopped, textures and videos released). 160/240/320 robots for Eco/Balanced/Ultra, at most 2 workers. Robots are decoration, never part of the core. The core runs headless without them.

## Measured (headless drive, 1600x900 browser on the loaded dev machine; single noisy runs)

- Frame p50, Balanced, 240 robots: aisle 13 ms, above the rows 14 ms, cabin 21 ms; gate and forecourt 40-80 ms (the first pictures after a load include shader compiles; before-after numbers for the same place on the old world were not measured separately, so do not read these as a regression test).
- Hall far away: nothing loaded, no workers (state `off`).

## How to film (exact frames)

`tools/hall113.mjs` renders offline pictures: `node tools/hall113.mjs --out=DIR --only=gate,aisle` (needs `TANI_MODULES` for playwright-core). In the page: `lab.view.gymHall` has
- `setQuality('Eco'|'Balanced'|'Ultra')`
- `await prepare()` loads the robots and pauses real time,
- `await advance(dt)` moves robots and monitor films exactly dt seconds,
- `setBoard({goal,name,note,state,shown,log,learn,speed,steps,seconds,bytes})` changes what the displays on the walls show. `advance(dt)` draws them at exactly the film time (`lab.view.gymHall.hall.displays`, class `Dashboards` in `src/gym-board.js`),
- `inside(ego)` is 1 in the hall.

Camera places, OpenDRIVE metres [x, y]: arrival road [150,872] north; forecourt [150,915]; gate A [150,952]; aisle [150,990]; stop place [150,1036.6] facing north; east corridor [173.15,1000] south; gate B [173.15,955]. Pictures in `docs/notes-113/hall/` come from `shots` in the tool.

## Not proven or weak

- Old zones: same state hash at 1 mm after 900 steps for 7 of 8 zones. The Ring Motorway differs: a car on Feldstrasse 400 m east of the new T junction moves 1.6 m from tick 357 because the junction connector is not the same length as the straight road. Roads 394 -> 407, lanes 602 -> 617, junctions 61 -> 63 (OpenDRIVE export tests still pass).
- Policies: the robots use `public/gym-policy-0.bin`, the final training of section 4 in [gym.md](gym.md).
- Robot picture-level checks with `pixels.js`/semantic output were not run on the hall in a browser.
- The robots look clean but small at gate distance; the monitor films repeat.

## Round 2 (look, film)

- Inside: dark ceiling and trusses, mid grey walls and floor, wide light bands with a soft halo, floor reflection of the light bands computed in the floor shader (analytic, Fresnel and roughness noise, no mirror pass), dark contact shadow under the ego car (`hall-live.js`), board shows the planned robot count before the robots run, board made smaller so no truss crosses it.
- Outside: smooth metal cassette façade (project metal material), lobby with desk, seats and light behind the glass, benches, bike stands, kerbed beds planted with small trees of the project tree kit. No hedges (the box hedges looked like plastic).
- Film: `tools/storyboard113.mjs` with `tools/film111.mjs --board=storyboard113` (small hooks added to film111: `trip:true` starts the Navigator trip to the hall, `prep` and `frame` async hooks run the robots at exactly 1/60 s per picture). `tools/film113-ui.mjs` records the real Navigator panel for shot a1. Dusk is hour 18.1 in this build's sky (sun just below the horizon).
- Semantic/instance picture (`v.raster`) runs without error far away, outside the hall and inside; the robots are not actor instances, so inside the hall the instance picture has no labelled pixels.
- Frame time p50 on the loaded machine, 1600x900: far 30 ms (first picture, shaders), inside aisle 11 ms, above rows 14 ms, cabin 21 ms. A hall-off comparison was not run.
- Weak: no real mirror reflection of monitors or the car in the floor; asphalt is not wet; plants are few small trees; the glass lobby is simple boxes; street lamps are barely visible as lit at dusk; no people or walking robots on the forecourt.

## Round 3 (displays, façade, light)

- **Displays on all three free walls.** Video wall with a header over the stop place, large displays along both long walls. They are the same six displays as in `gym.html`: task with live wheel and pedals, learning curve, numbers of the training, every robot, comparison with other engines, the policy. In TaniWorld nobody trains, so they show the stored training of the policy that drives the robots. Before the robots are loaded they show the planned number of robots. Eco draws them three times less often than Ultra.
- `hall.displays` holds them. The name `hall.wall` is the material of the inner wall. Do not reuse it.
- Façade of metal cassettes and a lobby picture behind the glass. The sign over the entrance is smaller and clear of the canopy.
- Inside materials ignore the fog of the weather. Before, the far end of the hall had a pink tint at dusk.
- Still weak: no people and no walking robots on the forecourt, no true mirror in the floor, the asphalt is never wet here, and the robots have no class of their own in the semantic picture.
