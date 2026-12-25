# Sensors 0.111: lidar models and surround view

Topic `sensors`. Owner files: `src/lidar-models.js`, `lidar.js`, `lidar-files.js`, `surround.js`, `surround-math.js` (extra pure helper), `sensor-panel.js`, `public/lidar-evidence-*.png`, `tools/sensors111-*`, `tests/sensors111.test.mjs`.
No shared file was edited. Everything below that touches shared files is a patch description.

## 1. What exists

| module | pure | purpose |
|---|---|---|
| `lidar-models.js` | yes | model data, scan patterns, face planning, link budget, noise, `assemble`, `deskew`, default mounts |
| `lidar-files.js` | yes | `.pcd` (binary), KITTI `.bin`, nuScenes `.bin` writers and readers, archive paths, manifest validation |
| `lidar.js` | three | GPU simulation `makeLidar`, `lidarHousing`, `pointCloudView`, `overlayOnCamera` |
| `surround-math.js` | yes | fisheye model, top-view mapping, trajectory, ultrasonic arcs, defaults |
| `surround.js` | three | `makeSurround` (four fisheye cameras, stitch, bowl, guides, icon) |
| `sensor-panel.js` | no | `sensorPanel(ctx)`, `lidarCost(list)` |

Models: Hesai AT128P, Hesai FT120 (flash), Velodyne VLP-16, Velodyne VLS-128 Alpha Prime, Hesai Pandar128.
Defaults per ego model (`lidar.defaults(model)`): AT128P on the roof directly behind the windshield header (x = rear axle + roofX, z = roof height + 12 mm margin, pitch -0.5 deg), FT120 behind the front bumper (x = front - 0.06 m, z = hood - 0.04 m).

## 2. API

```
makeLidar(view,{timing}) -> {uniforms,poll,inspect,sensors,add,remove,set,get,defaults,due,scan,housing,dispose,supported,stats,planOf}
 lid.add({id,model,mount:{x,y,z,yaw,pitch,roll},hz,enabled,mode:'strongest'|'last'|'first'|'dual',startAz,faceScale,seeEgo,rangeCap})
 lid.defaults(egoModel) -> [cfg,...]        lid.due(tick) -> ids   lid.set(list)
 await lid.scan(sim,weather,ids?) -> {id: cloud}
cloud: {n, xyz(Float32 3n, vehicle frame), local(3n, sensor frame), intensity(0-255), ring, time(s), ret, label(actor id), cls, range, snr, meta, id, time0, ego}
lidarHousing(modelId) -> THREE.Group      placeHousing(group,mount,egoModel)
pointCloudView(renderer,{background}) -> {state,setCloud,clear,remove,setEgo,draw(rect,opts),attach(el),dispose,scene,camera,layers}
overlayOnCamera(ctx2d,clouds,ego,cam,{rMax,size,alpha})
colorModes=['height','intensity','range','actor','ring','sensor']
writePCD/readPCD, writeKitti/readKitti, writeNuscenes/readNuscenes
lidarPath(name,tick), surroundPath(name,cam,tick), readLidarSetup(list), validateSensorFiles(meta,files,knownModels), pushSensors(rec,tick,{lidar,surround})
makeSurround(view,initial) -> {config,render(sim,w,canvasOrRect),renderReference,readReference,readIcon,frames,readTop,toCanvas,encode,setConfig,setModel,dispose,stats,textures,mapping,virtualCamera,bowlProject}
```
Vehicle frame: origin on the ground under the rear axle, x forward, y left, z up. Point noise is a pure function of (tick, sensor id, beam). No `Math.random` or wall clock affects a point.
`view.update(sim,w)` must run before every `scan`/`render`.

## 3. Required patch to shared files

1. `src/view.js`: the sensors render faces through the view's own draw path (so skinned, instanced and vertex-hooked meshes are at their pose). Append to the object returned by `makeView`: `,draw,setup` (after `opticalSupport:optics.supported`). Without it `surround.js` falls back to a plain `renderer.render` (no sun-light update, so slightly different exposure); lidar needs only `scene`, `renderer`, `driver.car`. The lead added `prepareSite`/`site` after my copy: re-apply the one-line change on the current file.
2. `src/main.js`: build `const lidar=makeLidar(view)`, `const surround=makeSurround(view,{model})`, a sensor panel (`sensorPanel(ctx)` with the same `panel/add/fields/select/on` helpers main.js already uses for other panels; ctx fields are documented at the top of `sensor-panel.js`). Per tick after `view.update`: `const ids=lidar.due(sim.tick); if(ids.length) lidar.scan(sim,w,ids).then(c=>{pv.setCloud...; if(recording) pushSensors(rec,sim.tick,{lidar:c})})`. Scans are asynchronous (about 1 to 3 frames); the cloud carries its own `time0` and `ego` for alignment.
3. `src/data.js` recording: manifest gets `lidar` (array of sensor configs) and `surround` (`{config,cameras,raw}`); per frame `frame.lidar={name:path}` and `frame.surround={name:{cam:path}}`. File count check currently reads `count+mapCount*2!==Object.keys(files).length-1`: add the number returned by `validateSensorFiles(meta,files,knownModels)` to `count`. Paths: `lidar/<name>/<9-digit tick>.pcd`, `surround/<name>/<cam>/<tick>.jpg` (server serves only the listed types, recordings are zip archives so the `.pcd` extension is fine inside them).
4. `index.html`/`style.css`: a toolbar button that opens the panel. The panel uses only existing classes (`.field`, buttons, section headings); I smoke-tested it in the real page, no extra css needed.

## 4. Data-sheet sources and assumptions

| model | key figures used | sources |
|---|---|---|
| Hesai AT128P | 128 ch, 120 x 25.4 deg, 0.1 x 0.2 deg, 1200 columns, 1.536 M pts/s at 10 Hz, 905 nm, 3 cm 1 sigma, +-5 cm accuracy | https://hesaitech.com/en/AT128 ; AT128P user manual A02 (hesaitech.com/wp-content/uploads/2026/01/AT128P_User_Manual_A02-en-260110.pdf) |
| Hesai FT120 | flash, 100 x 75 deg, 160 x 120 px, 192,000 pts/s at 10 Hz, 22 m at 10 %, 0.1 to 100 m | https://hesaitech.com/product/ft120 and FT120 manual F01 |
| Velodyne VLP-16 | 16 ch +-15 deg, 55.296 us cycle, 2.304 us shot, 18.08 kHz fire rate, 300k/600k pts/s single/dual, 100 m | manualmachine.com VLP-16 user manual 20041274; autowareauto vlp16_data.hpp doc |
| Velodyne VLS-128 | 128 ch, 40 deg vertical (-25..+15), 0.11 deg min spacing, 245 m max, 150 m at 5 %, 220 m at 10 % | Velodyne Alpha Prime datasheet (cdn.shopify.com/s/files/1/1750/5061/files/VelodyneLidar_AlphaPrime_Datasheet.pdf) |
| Hesai Pandar128 | 128 ch, 200 m at 10 % | https://www.hesaitech.com/product/pandar128/ |

Assumed (also listed in each model's `assumed` array): AT128P 200 m at 10 % (page states 210 m); beam divergences; FT120 wavelength 940 nm; VLP-16 range at 10 % = 35 m; VLS-128 and Pandar128 channel angles approximated from the published density, not the calibration table; the AT128 mirror sweep is linear in time; actor motion during a scan is ignored (only ego motion is compensated); detection probability curve is a logistic in ln(S), calibrated so S=1 gives Pd 0.9.

## 5. Measured (RTX 4060 laptop, shared GPU with other sessions, headless Chrome/ANGLE D3D11)

Known geometry (`tools/sensors111-verify.mjs`, JSON in the lab scratch):
- Wall at 25 m, rho 0.5: mean range matches the board face to 0.0 cm, sample std 1.88 cm against model sigma 1.87 cm.
- Ring spacing on flat ground (AT128P, 54 rings): mean abs error 11.7 cm overall, 7.1 cm within 30 m versus analytic ground intersection. Residual is a mix of 1 to 2 cm road/ride height and beam-centre quantisation at grazing angles.
- Detection fraction vs reflectivity and range (board 4 x 2 % of range, isolated scene, 25 conditions): measured vs predicted agree within 0.1 everywhere; at 200 m: rho 0.05 measures 0.21 (predicted 0.22), 0.10 measures 0.75 (0.69), 0.2 measures 1.03 (0.95). Values above 1.0 are the +-10 % uncertainty of the beam-cell estimate.
- Motion distortion at 20 m/s against a wall at 30 m: range slope vs scan time -20.03 m/s (expected -20); wall thickness std raw 18.9 cm, after `deskew` 1.9 cm.
- Weather: fog 0.8 (visibility about 130 m) clearly adds backscatter clutter near the sensor and removes far points; rain 0.85 thins returns beyond about 60 m on dark surfaces; snow similar (`tools/sensors111-gallery.mjs`).

Surround (`tools/sensors111-surround.mjs`, `sensors111-features.py`):
- Tanit Garage, stitched top view (8 m area, 39.8 px/m, 1 px = 2.5 cm) vs direct orthographic ground render: floor arrow centroid off by 0.0 cm lateral and 6.6 cm longitudinal; 14 bay-line edges between parked cars: mean offset +0.9/-0.2 cm, rms 5.3 cm (right) and 3.1 cm (left), max 11.6 cm. Flat-ground error therefore about 3 to 6 cm; taller objects (cars, teal bay edge reaching a parked van) are smeared along the ray, as in a real AVM. Boulevard crosswalk registration: 1.0 cm mean (weak correlation peak).
- The garage reference render needed a camera below the ceiling (fixed in `surround.js`: top at parking.y + 3.1 m inside, 60 m outside).
- Fisheye render about 80 to 150 ms per frame (20 face renders at 512 px), 41 to 48 ms measured in the lab for the stitch itself; 5 faces per camera, up/down faces are skipped when `raw` is off.

GPU cost per scan (EXT_disjoint_timer_query, main-view frames in between, Central Boulevard, 2.7 M triangles in the lidar pass):
- AT128P + FT120 together: about 15 to 22 ms (solid 8 to 14, glass 0.5 to 2, gather 6 to 7); on the motorway 14.5 ms. AT128P alone 9 to 15 ms, FT120 alone 5 to 10 ms.
- VLP-16 (3 faces) 13 to 23 ms, VLS-128 20 to 28 ms.
- The brief's target (< 4 ms for both sensors) is NOT met. The cost is dominated by re-rendering the scene as range/reflectivity atlases (3M triangles) on a GPU that the other sessions were also using; the gather pass is 4 to 7 ms because of the float readback of two RGBA32F targets. Knobs: `faceScale` (0.6 gives no gain here, the cost is geometry bound, not fill bound), `rangeCap` (shortens the far plane, little gain in dense scenes), lower `hz`, fewer sensors, or a lidar LOD scene layer. A proper fix is a reduced-geometry lidar layer (merged static scene without trees' small leaf cards and interior props); not done.
- Wall-clock per scan including asynchronous readback is 60 to 150 ms, so scanning every tick at 10 Hz is feasible but costs frames; the panel shows the cost estimate (`lidarCost`).

Node tests: `node --test tests/sensors111.test.mjs` passes 19 of 19.

## 6. Honest limits

- Lidar cost target missed (see above).
- Actor motion during the scan is ignored; only ego motion is skewed/deskewed.
- Reflectivity comes from material class heuristics (diffuse, retro by name, road, foliage, glass); real albedo textures are not sampled for the 8-bit curve, so painted lines are brighter via texture luminance only.
- VLS-128/Pandar128 angle tables are approximations; AT128P mirror sweep is linear.
- Surround: the ground resolution of a 190 deg fisheye at 6 to 8 m is low, so the periphery of the top view is blurry and tall objects smear; this is physical, but exaggerated by 512 px faces (`face` up to 1024 available). No stitched image of a moving scene has temporal consistency handling.
- Surround faces and lidar need the `view.js` patch for full fidelity.
- Only sampled zones and weathers verified: Central Boulevard (noon, night, rain, fog, snow), Orchard Circle, motorway, Tanit Garage, market. No visual check of the housings on all four ego models beyond the point cloud viewer's ego box.
- Panel smoke-tested (35 fields, model change, add sensor, cost summary); not tested while recording.

## 7. Evidence images

- `public/lidar-evidence-weather.png` rain, snow, night, orchard, motorway (camera with overlay left, cloud view right)
- `public/lidar-evidence-garage.png` garage parking aisle
- `public/lidar-evidence-surround-boulevard.png` and `public/lidar-evidence-surround-garage.png` top view, bowl, four fisheye frames

Tools: `tools/sensors111-lab.mjs` (harness, patched overlay), `sensors111-verify.mjs`, `sensors111-gallery.mjs`, `sensors111-sgallery.mjs`, `sensors111-surround.mjs`, `sensors111-features.py`, `sensors111-perf.mjs`, `sensors111-panel.mjs`.
