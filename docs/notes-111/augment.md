# Data augmentation (TaniWorld 0.111)

A loaded recorded clip is turned into new clips: other colours, vehicle models, clothing, robots, behaviour, roadworks, weather, sensor. Every variant is re-rendered by the app's own renderer from the changed manifest, so pictures, depth, instance maps and labels agree to the pixel. The result is a normal clip ZIP that `unpack()` and `validateManifest` accept. Nothing here edits a shared file; the patches below are for the lead.

## Files (all mine)
- `src/augment.js` pure engine (Node and browser), deterministic from a seed (no Math.random/Date.now).
- `src/augment-run.js` browser renderer: `renderVariant`, `renderBatch`, `renderStill`, sensor effects.
- `src/augment-ui.js` `augmentPanel(ctx)`.
- `tests/augment111.test.mjs` (20 tests), `tools/augment111-lab.mjs` (Chrome lab, writes `docs/notes-111/augment-evidence/`).

## API (augment.js)
- `augment(meta,[{op,params}],seed,strength=1,jitter,{caps}) -> {meta,applied:[{op,params,result}],skipped:[{op,reason}]}`. The source is never changed. Skips say why (overlap, leaves known ground, renderer cannot draw it, ...).
- `makeVariants(meta,{count,seed,ops|preset,strength,caps,only}) -> [{meta,applied,skipped,hash}]`; `presets` (colour mix, other vehicles, weather sweep, day to night, busy street, risky behaviour, domain randomisation); `augmentations` (40 ops in 5 groups, each with label, help, typed params); `paramsFor`.
- `compare(source,variants)`, `diversity`, `colourDistance`, `weatherDistance`, `audit` (overlap by SAT footprints, class speed/accel/jerk limits relaxed to the source's own extremes, known ground by a hash of recorded positions), `reDrive`, `reDriveSupported(meta)`, `interpolateFrame`, `sourceHash`.
- augment-run: `renderVariant(variant,{view,signal,onProgress,quality,maps,revive,sliceMs}) -> {blob,files,meta,...}`, `renderBatch(variants,{onProgress,onDone,signal,...})`, `renderStill(meta,i,name,{view})`.

## Operations
appearance: repaint, modelSwap, clothing, personToRobot, robotToPerson, bikeSwap.
behaviour: timeShift, speedScale, lateralOffset, hardBraking, crossingTiming, hesitate, cutIn, removeActors, duplicateActors, addActor (also own path `params.path=[[x,z],..]`), reDrive.
infrastructure: parkedCars, roadworks, markings, speedSigns, streetLamps, trees, surface, signalProgram.
environment: timeOfDay, clouds, rain, fog, snow, season, sodium.
sensor: exposure, colourTemperature, noise, jpegQuality, motionBlur, lensDirt, poseJitter, dropout.

How behaviour stays plausible: an actor's new state is its recorded state at a warped time (Catmull-Rom, C1 in position); speed scales with the warp, longitudinal acceleration and lamps are recomputed; sideways moves follow the path normal. After every operation each touched actor is audited; on failure the operation is rolled back and retried smaller, then skipped with a reason. Added actors use ids 6000-6999, roadworks 9100+, and must appear and vanish at least 10 m (people) / 28 m (cars) from the ego and on ground the clip has seen for that class.

## Format of a variant
Same manifest as the source plus (all optional for readers, unknown fields of the source are kept as they were):
- `meta.augment = {schema:'tani-augment/1', source:{hash}, seed, ops:[{op,params,result}], skipped, render:{...directives}, sensor:{...}}`
- `frame.aug` per frame render directives (parked cars hidden, objects added), `a.look={model,paint:[r,g,b linear],paintName}`, `a.avatar`, `a.vehicle`, `a.model` for people/robots/riders, `meta.variants[id]`/`a.box` so labels follow the model.
- Weather flags equal in frame and meta (as `validateManifest` demands). Camera files `cameras/NAME/000000123.jpg`, maps `depth|instance/NAME/000000123.png`, instance = actor id + 1.
- Sensor operations are not in the frames; they live in `meta.augment.sensor` and are applied by augment-run (exposure and pose jitter inside the render, white balance/noise/dirt/JPEG/dropout as seeded canvas post-processing per tick and camera, motion blur from 3-5 real renders over the shutter time).

## Integration (lead)
1. main.js: `import {augmentPanel} from './augment-ui.js'`; in the Replay timeline add a button (e.g. next to Analysis, `<button id="augment">Augment</button>`) and
   `on('augment',()=>augmentPanel({panel,add,fields,select,on,toast,close,get replay(){return replay},view:v,openRun:f=>openRun([f]),download:o=>{/* existing blob download helper, o={blob,id} */}}))`.
   `openRun` gets a `File`; the panel calls `openRun(new File([blob],name))`. The lab shows the exact helper set (copy of main.js's `panel/add/fields/select/on`).
2. Renderer patches (needed for repaint, model swap, hidden parked cars, cones). They were applied to a private copy of src/ and are exactly what the evidence images use. Anchors were checked against the current files (unique):

**view.js**

```diff
- const key=(alive?'p':scan?'g':'')+(sim.site?a.kind+(a.avatar??'')+a.id:a.appearance?a.id+'/'+a.appearance:a.id)
+ const key=(alive?'p':scan?'g':'')+(sim.site?a.kind+(a.avatar??'')+a.id:a.appearance?a.id+'/'+a.appearance:a.id)+(a.look||a.avatar||a.vehicle||a.model?'|'+[a.kind,a.avatar,a.vehicle,a.model,a.look?.model,a.look?.paint?.join(',')].join():'')
```

```diff
-     if(m.userData.garage)traffic.pose(m,a,Math.hypot(a.x-e.x,a.z-e.z),sim.time)
- 
+     if(m.userData.garage&&a.look?.paint)m.userData.paint(new T.Color().setRGB(a.look.paint[0],a.look.paint[1],a.look.paint[2],T.LinearSRGBColorSpace))
+     if(m.userData.garage)traffic.pose(m,a,Math.hypot(a.x-e.x,a.z-e.z),sim.time)
+ 
```

```diff
- vehicle(A.fleet,a.id)
- 
+ vehicle(A.fleet,a.id,false,a.look?.model?Math.max(0,carTable.findIndex(v=>v[0]===a.look.model)):undefined,a.look?.paint)
+ 
```

```diff
- import {trafficKit} from './traffic-view.js'
+ import {trafficKit} from './traffic-view.js'
+ import {vehicles as carTable} from './catalog.js'
```

```diff
-    p.c.visible=!(p.g&&near)
-   }
+    p.c.visible=!(p.g&&near)
+    if(sim.aug?.parked?.hide?.includes(p.id)){p.c.visible=false;if(p.g)p.g.visible=false}
+   }
```

**traffic-view.js**

```diff
- const index=kindIndex(a.id),q=hash(a.id)
+ const swap=a.look?.model?vehicles.findIndex(v=>v[0]===a.look.model):-1,index=swap>=0&&swap<6?swap:kindIndex(a.id),q=hash(a.id)
```

```diff
- import {kindIndex} from './catalog.js'
+ import {kindIndex,vehicles} from './catalog.js'
```

**fleet.js**

```diff
- export function vehicle(data,i=0,parked=false,index=kindIndex(i)){
+ export function vehicle(data,i=0,parked=false,index=kindIndex(i),paint=null){
```

```diff
- const tint=index===0||index===3?tones[(i*7+1)%10]:0xffffff
+ const tint=!paint&&(index===0||index===3)?tones[(i*7+1)%10]:0xffffff
```

```diff
- coat=light?finish(i):null
+ coat=paint?[0,...paint]:light?finish(i):null
```

```diff
- const materialKey=key+tint+(coat?'-'+finishes.indexOf(coat):'')
+ const materialKey=key+tint+(coat?'-'+(paint?paint.join('_'):finishes.indexOf(coat)):'')
```

**data.js**

```diff
- if(!Array.isArray(f.objects)||f.objects.length>20||!f.encounter&&!f.incidents||
+ const added=a=>meta.augment?.render?.objectsAdded>0&&a?.id>=9100&&a.id<=9199&&['cone','chicane'].includes(a.kind)
+    if(!Array.isArray(f.objects)||f.objects.length>20||!f.encounter&&!f.incidents&&!f.objects.every(added)||
```

```diff
- a?.object===true&&(['football'
+ a?.object===true&&(added(a)||['football'
```

**hazard-mesh.js**

```diff
- if(a.kind==='chicane'){
+ if(a.kind==='cone'){
+   mesh(body,new T.ConeGeometry(.17,.72,28),mat(0xe8641b,.6),0,.38,0)
+   mesh(body,new T.CylinderGeometry(.118,.132,.11,28),mat(0xf2efe8,.6),0,.4,0)
+   block(body,mat(0x26262a),0,.02,0,.42,.04,.42)
+   const shade=contact(obj,0,0,.5,.5);shade.material=shade.material.clone()
+   return obj
+  }
+  if(a.kind==='chicane'){
```
3. data.js `validateManifest`: the two data.js lines above allow `f.objects` when `meta.augment.render.objectsAdded>0` and the object ids are 9100-9199 of kind cone or chicane. Without them roadworks/busy street fail with "Invalid encounter object" (the engine can be told `caps` to leave them out).
4. Nothing to wire for `sim.aug`: `view.update(state)` receives the manifest frame (replay and renderVariant alike), and `frame.aug` carries the directives (parked cars to hide, pose).
5. Not drawn yet by any renderer (the ops skip with "renderer cannot draw this yet" unless `caps` lists them): lane `markings`, `streetLamps` lamps, `speedSigns`, `signalProgram` offsets. `augment.renderSupport` lists what is drawn.

## Measured (lab: 10 s zone-0 clip, 2 cameras, CAM_F0 with depth and instance maps, 100 images per variant, GPU shared with other sessions)
- Tests: 20 of 20 pass (Node, about 60 s).
- 24 variants of one clip (domain randomisation x8, repaint/model swap, colour mix, risky behaviour, busy street, 9 sensor variants): all ZIPs valid (`unpack` + `validateManifest`), reopened in the app (200 rows, `augment:true`), 0 page errors.
- Ground truth at the busiest frame: instance-map pixels agree with the projected labels, coverage 1.0, 0 orphan ids for the source and all 24 variants.
- Render time per variant: 6-20 s once assets are loaded (first one 35-66 s); sensor variants with canvas work or motion blur 3-8 min while the machine was loaded. Size about 22-43 MB per 100-image variant (JPEG q .92 + 16-bit PNG maps, stored).
- Diversity (20 s clip, 3 variants per preset): colour distance 0.33-0.72 (colour mix 0.57-0.72), weather distance 0.37-0.91 (weather sweep 0.85-0.91). Source colour entropy 2.66 bit, pooled with variants about 3.9 bit.
- Panel in the browser (screenshots in evidence): split preview with draggable divider, actor pick, 4 variants rendered in 49 s, result opened through `openRun`.

## Honest limits
- Two renders of the same variant are not bit-identical in pixels (sizes differ by a few bytes of 31 MB); manifests, labels and maps' ids are deterministic. Seeds fix the choices, not the GPU.
- Repaint only repaints cars and vans (scan paint material); buses, trucks, people's clothes follow other paths. Repaint of non-photo mode is approximate.
- Dense traffic rejects many cut-ins, twins and added actors (overlap, ground). That is the audit working; use `only` or other seeds.
- markings, lamps, signs, signal offsets are recorded but not drawn (see above). Snow tracks are not added when snow is added after the fact.
- Pose jitter leaves the nominal rig calibration in the file unchanged (the jitter is a per-tick error the model must live with).
- Motion blur averages in sRGB over 3-5 renders and uses an intermediate JPEG q=1.
- reDrive is first-world only and discards modifications after the chosen frame; unsupported with encounter, incidents, parking, route, cityScan, zones 25+.
- Single-clip ZIPs only (no multi-part sessions or TAR). The fleet cache grows by one mesh per distinct look.
- Second-world frames: extra fields (`site`, `body`, `config`) are kept opaque; presets also ran on a Palm Promenade drive in Node, but were not rendered in Chrome.
