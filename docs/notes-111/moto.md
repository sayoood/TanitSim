# Moto 0.111
Real models replace the crude `moto-naked.glb` and `moto-scooter.glb`; new `moto-sport.glb`, `moto-escooter.glb`, `helmet-moto.glb`, `helmet-bike.glb`. Licences and hashes: docs/notes-111/moto-assets.md. Test: `node --test tests/moto111.test.mjs`.

## Files (public/, plain GLB, embedded JPEG/PNG, KHR_mesh_quantization only)
| file | size | tris |
|---|---|---|
| moto-naked | 1.23 MB | 36.9k |
| moto-sport | 1.43 MB | 38.1k |
| moto-scooter | 0.94 MB | 37.8k |
| moto-escooter | 1.39 MB | 38.4k |
| helmet-moto | 0.17 MB | 9.0k |
| helmet-bike | 0.19 MB | 9.9k |
Metres, rear +Z, front -Z, y up, origin on the ground between the wheels. Nodes: `steering` (pivot on the axle, carries rest rotation Rx(rake), so `rotation.y` turns about the tilted steering axis), `wheel_front` (child of steering, spin X), `wheel_rear`, empties `seat grip_l grip_r peg_l peg_r`. Paint material `frame` (recolourable). Helmets: origin at head centre, front -Z, material `frame` tinted.

## How
Blender 5.2 headless: import, unparent, orientation, scale, straighten the steered pose of the source about the steering axis (CB750 30 deg, NR750 13 deg), find axles from the tyre, split body/steering/wheels by face centroids, empties, front wheel dropped to the ground. Then own optimiser on meshoptimizer: weld by position+uv with a normal-angle criterion, simplify with attributes, int16 normals (int8 on the e-scooter), uint16 UVs. The 2.6M-triangle e-scooter was first decimated per object in Blender (collapse by part size and material, angle-based smoothing), the two round mirrors are replaced by simple ellipsoids, the rest taken from the source. NR750: logos in the atlas painted out, glass made translucent, PNG atlas shrunk to 256 px.
The scripts are in `tools/moto111/`. Copy them as `motoscripts/` into a working folder, put `cfg.json` into `moto/` there and set `MOTO_WORK` to that folder. The originals were deleted with the temporary data; this copy was rebuilt from the work log (all 84 edits applied, syntax checked) and only `studio.mjs` has been run again. The released files in `public/` come from the originals.

## riders.js
`FILES`/`SEAT` carry moto, sport, scooter, escooter. Seat, hands and feet come from the empties once the file has arrived (fallback numbers in `SEAT` until then). Choice by id: motorcycle `['moto','sport','moto','moto'][id%4]`, dummy gets moto; scooter kind gets the e-scooter when `opts.region==='cn'` and `id%4!==3`, otherwise the Vespa. `helmet(p,color,full)` loads `helmet-moto`/`helmet-bike` once, tints `frame`, hides hair with a shared invisible material, and is awaited in `ready`. API unchanged (`rider target people helmet`). If a vehicle file fails to load, the rider falls back to moto/city and logs the error.

## Bicycle pedals
bike-city and bike-race: pedal node translations were offset twice by the crank translation; the crank translation was added back. Checked at 5 crank angles, pedals sit on the arm tips and stay level.

## Evidence (docs/notes-111/moto-evidence/)
escooter-cn-side.jpg (cn scooter rider, hand on grip, foot on floor), sport-side.jpg (NR750 rider, tinted by the model texture), naked-night.jpg (CB750 at night, helmet, hands on the grips), city-bike-helmet.jpg (road helmet on a city bike rider).

## Limits
- No cruiser: the Breakout model has alpha-card artefacts in the wheels and was dropped.
- NR750 stays red (texture atlas; `frame` is only the small base material). The CB750 tank colour is likewise texture-based.
- The e-scooter body is faceted at close range (heavy decimation of a 2.6M-tri CAD model); fine at 3 m and beyond. Fork springs and cables are thin and shimmer.
- Headscarf meshes are not hidden, so the helmet on a headscarf rider shows the scarf above it (city-bike-helmet.jpg).
- NR750 grips are not symmetric in the source model (empties at x -0.355 / +0.225).
- Hair is hidden under helmets; not tested with every hair mesh.

## Deletion log (temporary data, own folder `...\scratchpad\moto\`, literal paths)
glb (232.6 MB, Objaverse downloads, re-fetchable), out (32.1 MB), imgs (22.5 MB), views (17.5 MB), prev (8.5 MB), prev2 (5.4 MB), prev3 (4.8 MB), obj (1.6 MB), shots (1.2 MB), thumbs (0.6 MB), bikeshots (0.4 MB), fix (0.2 MB), rs1-rs6 (about 6 MB, evidence copied), 10 preview jpgs and inspect1.log (about 1.7 MB). Kept: cfg*.json, hcands.json, riders.js.before (the original riders.js, only copy), motoscripts/.
NOT deleted (the safety check refused): `C:\moto\prev\` (about 8 MB of PNG previews written by a Blender relative path) and the empty-ish parent `C:\moto`. To be removed by hand.
