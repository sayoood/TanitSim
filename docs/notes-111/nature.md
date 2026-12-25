# Nature, street furniture and two-wheelers (0.111, topic `nature`)

Files: `src/nature.js`, `src/nature-data.js` (generated), `src/nature-places.js`, `src/street-kit.js`, `public/nat-*`, `public/moto-*.glb`, `public/bike-*.glb`,
`tools/nature-bake/` (bake pipeline), `tools/nature-lab.mjs` + `tools/nature-studio.js` (studio pictures), `tests/nature111.test.mjs`. Licences: `docs/notes-111/nature-assets.md`.
New download: 15.0 MB (budget 45). Pictures: `docs/notes-111/nature-evidence/`.

## Status, honestly
Tested in a private studio scene (real sun with 4096 shadow map, haze, 20k trees, 9k ground plants), NOT yet inside the real `net-world.js`: `illuminance.affect` is called
but was stubbed in the studio. All materials are patched with `onBeforeCompile` first and `affect(m,'site-plain')` afterwards, so they should accept it; a shader error there is the first thing to check.

## Integration (net-world.js, site-furniture.js)
```js
import {nature} from './nature.js'
import {streetKit} from './street-kit.js'
import {undergrowth,streetPlaces} from './nature-places.js'
const nat=await nature({illuminance,lightField,adopt}); scene.add(nat.root)      // once; nat.root holds the near pools
const kit2=await streetKit({illuminance,adopt})
// in load(w): const under=undergrowth(w), street=streetPlaces(w); sort both into chunks like the other lists (cell(x,z).under/.street)
// in build(c), replacing extra.plant(group,c.trees):  nat.plant(group,c.trees)      // trees: kind 'fir'|'leaf'|'street'; 'shrub' goes to scatter
//                                                     nat.scatter(group,c.under)    // records of undergrowth()
//                                                     kit2.place(group,c.street)    // one T.LOD per prop
// in update(sim,w,far,day,photo):  nat.update({eye:sim.ego,time:sim.time,wind:w.wind,snow:w.snow,wet:w.rain,season:w.season,photo})
```
`plant(group,list,origin)` and `scatter(...)` register the group; they stop drawing a group that is hidden or removed (`group.visible`, `group.parent`).
The impostors are per chunk instanced meshes; the near level is one global pool per variant (nearest 72 trees, 48 broadleaf) rebuilt when the eye moved 1.2 m. Plants: pools per kind and level, rebuilt every 5 m.
Hide the old trees (`trees.leaves.visible=trees.bark.visible=false`, and stop calling `extra.plant`). `site-furniture.js` is not edited.
Solids: add `rec.solid` of every record of `undergrowth()` (rocks, stumps, logs) and of `streetPlaces()` to `w.solids` before `w.grid=index(w.solids)`. `undergrowth()` needs `w.grid` for its own blocking test, so call it a second time after, or accept that the first call skips the check.

## What the pipeline does (`tools/nature-bake`)
`tree.mjs`: reads the real glTF (fir_tree_01 variants a, b; tree_small_02), splits the foliage triangles (2.2 to 4.1 M) by a median split into 190 clusters, fits a plane by PCA, renders each
piece orthographically with a software rasteriser (alpha-tested twig textures, 2x2 supersampling) into a 2176x1664 atlas (colour jpg + `d` png: octahedral normal, baked occlusion, alpha at half resolution),
puts 190-210 slightly curved cards at the true cluster positions, fits a 12-sided trunk tube to the real trunk and clusters the real boughs (about 1.3k triangles). It also renders 12 azimuths at 10 deg
and 4 azimuths at 38 deg of the whole tree (28 px/m) for the impostor. Normals are the card normal mixed with the radial direction (volume shading). `export-tree.mjs`, `pack.py`, `make-data.mjs` write GLB, images and `nature-data.js`.
Blender 5.2 headless does plants (`bl_plants.py`: weld, collapse-decimate to 2 levels, 512 px textures with alpha merged), scans (`bl_ph.py`), props (`bl_street.py`) and vehicles (`bl_veh.py`).

Shading: foliage is MeshLambertMaterial (no white specular on needles), wood and rocks MeshStandardMaterial. Cross-fade near/impostor 40-54 m (`FADE` in nature.js) by screen-door dither with the same noise in both levels;
impostor azimuth frames are blended, ring (10/38 deg) by dither. Depth/shadow passes use `customDepthMaterial` with the same vertex hook and alpha test (also valid for `pixels.js`, which re-uses its `onBeforeCompile`; macros are inlined for that reason).
Uniforms in `update`: `time,wind` (same law as `arbor.js`), `snow` (white on up-facing normals), `wet` (darker), `season` ('spring'|'summer'|'autumn'|'winter' or -1..2; broadleaf turns yellow/orange in autumn and sheds in winter; conifers stay).
Colour: baked colour is the scan; `tint` in `nature-data.js` (fir 0.40/0.48/0.44, broadleaf 0.62/0.70/0.50) darkens and desaturates it, tune there.

## Measured (RTX 4060, 1600x900, headless Chrome, studio, 8 frames median incl. readPixels)
| view | ms | draw calls | triangles |
|---|---|---|---|
| forest road, 20k trees registered, 4 near trees | 2.7-3.4 | 10 | 48k |
| forest, 23 near trees | 3.0-3.5 | 10 | 97k |
| same + 9000 undergrowth records (plants, rocks) | 5.7-7.7 | 51-54 | 1.8-2.1M |
Trees alone meet the 4 ms goal (shadow map included). With dense undergrowth the budget is exceeded in the studio: the level-0 plant meshes (1.2-1.8k triangles) and rocks dominate; lower `fade` and `cap` per kind in `bake/plants.json` (then `make-data.mjs`).
Triangles: tree near level 2.1k (fir_b) to 3.2k (fir_a) including trunk and boughs, impostor 2 per tree.

## Files and variants
Trees: `fir_a` (18.8 m, scale 1.2), `fir_b` (14 m, scale 1.35), `bl_a` (broadleaf 4.5 m, scale 2.0, used for `leaf` and `street`; no big temperate broadleaf scan exists on Poly Haven; pine_tree_01 is 958 MB to download and was skipped; fir_tree_01 variant c has no UV on its trunk and was dropped; the fir_sapling and island_tree were downloaded but not baked).
Plants (`PLANTS` in nature-data.js): shrub, lowshrub, fern, grass, tuft, weed, nettle, dandelion, mossrock, mossstone, boulder, pebble, stump, log, branches; one or two variants each.

## Street kit (`streetKit` -> `{prop(kind),place(group,list,origin),kinds,triangles,footprints}`)
Footprints (m): w across, l along the facing direction, h height; round props are `r`. Collision solids come ready in each `streetPlaces` record (`rec.solid`).
| kind | w | l | h | district | model |
|---|---|---|---|---|---|
| hydrant | .26 | .28 | .80 | US | scan |
| mailbox (blue) | .52 | .62 | 1.14 | US | modelled |
| newsbox | .52 | .49 | 1.00 | US | modelled |
| bin_us | .82 | .58 | .95 | US | scan |
| meter | .16 | .15 | 1.33 | US | modelled |
| cone | .40 | .40 | .67 | all | modelled |
| busbench | 1.90 | .56 | 1.01 | US | modelled |
| utilitypole (transformer) | 2.2 | .77 | 10.5 | US | modelled |
| letterbox (yellow) | .34 | .30 | 1.74 | DE | modelled |
| litfass | 1.24 | 1.29 | 3.07 | DE | modelled |
| bikestand (5 loops) | 2.10 | .30 | .92 | DE | modelled |
| stadtbank | 1.90 | .54 | .95 | DE | modelled |
| bin_de | .54 | .54 | .96 | DE | modelled |
| planter | 1.01 | 1.02 | 1.31 | DE | modelled |
| busstop (sign) | .40 | .40 | 2.70 | DE | modelled |
| busshelter | 3.30 | 1.40 | 2.61 | DE | modelled |
| beertable | 2.20 | 1.50 | .76 | DE | modelled |
| sharedbikes (6) | 2.40 | 1.82 | .99 | CN | modelled |
| ebike | 1.74 | .56 | 1.13 | CN | modelled |
| greenbin | .62 | .64 | .91 | CN | modelled |
| lantern (red, on pole) | .34 | .49 | 3.14 | CN | modelled |
| elbox | .96 | .52 | 1.56 | CN | modelled |
| guardbooth | 1.40 | 1.40 | 2.30 | CN | modelled |
| fruitstall | 2.60 | 1.50 | 2.10 | CN | modelled |
| picnic | 3.02 | 2.24 | .75 | service | scan |
| bin_big | .74 | .74 | 1.09 | service | modelled |
| airstation | .56 | .54 | 1.37 | service | modelled |
| tyrestack (2x5 tyres) | 1.26 | .60 | .81 | race | scan |
| marshalpost | 2.40 | 2.40 | 3.55 | race | modelled |
LOD0 340-7.7k (bikes), scans up to 5.6k; LOD1 all <= 1.5k. `streetPlaces(world)`: furniture strip beside the kerb (`kerb+.35+depth/2`), only where the sidewalk leaves a free walkway
(`need` per rule in RULES), not within 5 m of a crosswalk, 14 m of a road end, near lamps, street trees or the guessed door position of a building (front centre). Parking meters by the parking lane, tyre stacks and marshal posts outside the race corners.
Result on the ring world: 591 records in 70 ms (43 poles, 204 meters, 54 lanterns ...). Not placed: `litfass`, `busstop`, `beertable` (sidewalks 2.6-2.8 m are too tight with the current rules; relax `need` in RULES if wanted), `fuelpump` (the lead's pump prop stays).

## Undergrowth (`undergrowth(world)`)
30k records in 430 ms (ring world): park floor on a 4.6 m jittered grid by soil and noise patches (fern in damp noise), rocks/logs/stumps in 15 m cells, verges and embankments of the country roads and the motorway (up to 11-16 m from the road edge), plants under trees within 70 m of a road or in the park.
Never on a road (`net.locate`), never within 4.3 m of the trail axis, never in the pond, on pads or on slopes below 0.74 (rocks 0.6). 1.8k records carry `solid` (rocks, stumps r; logs box with `h,w,l`). Density: `undergrowth(w,{density:1.5})`.

## Two-wheelers
GLB, metres, rear +Z, front -Z, origin on the ground between the wheels. Nodes: `wheel_rear`, `wheel_front` (child of `steering`, pivot on the axle, spin about X), `steering` (pivot on the steering axis, rotate about Y), `crank` (bicycles, rotate about X), `pedal_l`, `pedal_r` (children of the crank, counter-rotate), empties `seat`, `grip_l`, `grip_r`, `peg_l`, `peg_r`. Material `frame` can be recoloured.
Triangles: city 6.9k, race 6.0k, naked 8.5k, scooter 5.4k. World positions (glTF, metres, from the files):
| | seat | grip_l / grip_r | pegs (l/r) | crank (BB) | rear axle | front axle |
|---|---|---|---|---|---|---|
| bike-city | 0,1.04,.30 | -.3,1.05,-.10 / .3 | - | 0,.29,.12 | 0,.34,.55 | 0,.34,-.55 |
| bike-race | 0,.90,.225 | -.21,.72,-.32 / .21 | - | 0,.27,.11 | 0,.335,.50 | 0,.335,-.50 |
| moto-naked | 0,.85,.42 | -.375,1.03,-.37 / .375 | -.23,.26,.12 / .23 | - | 0,.31,.70 | 0,.31,-.72 |
| moto-scooter | 0,.62,.25 | -.34,.82,-.36 / .34 | -.15,.20,-.12 / .15 | - | 0,.20,.46 | 0,.20,-.60 |
Pedals at rest: l (-.105,.17,0) r (.105,-.17,0) relative to the crank; crank length .17.

### Patch for `riders.js` (not applied; I did not edit it)
```js
import {GLTFLoader} from '../vendor/GLTFLoader.js'
const veh={}
export async function loadVehicles(){for(const k of ['bike-city','bike-race','moto-naked','moto-scooter'])veh[k]=(await new GLTFLoader().loadAsync('public/'+k+'.glb')).scene}
const pick=(k,color)=>{const g=veh[k].clone(true),n=x=>g.getObjectByName(x);g.traverse(o=>{if(o.isMesh){o.castShadow=true;if(o.material.name==='frame'&&color!=null){o.material=o.material.clone();o.material.color.setHex(color)}}})
 return {g,wr:n('wheel_rear'),wf:n('wheel_front'),steer:n('steering'),crank:n('crank'),pedals:['pedal_l','pedal_r'].map(n).filter(Boolean)}}
function bicycle(id){const racing=id%5===3,v=pick(racing?'bike-race':'bike-city',frames[id%frames.length]);const BB=racing?[0,.27,.11]:[0,.29,.12]
 v.g.userData={wr:v.wr,wf:v.wf,steer:v.steer,crank:v.crank,pedals:v.pedals,BB,R:racing?.335:.34,kind:'bike'};return v.g}
function motorbike(id){const v=pick('moto-naked');v.g.userData={wr:v.wr,wf:v.wf,steer:v.steer,kind:'moto',R:.31};return v.g}
function scooter(id){const v=pick('moto-scooter');v.g.userData={wr:v.wr,wf:v.wf,steer:v.steer,kind:'scooter',R:.20};return v.g}
```
`rider()` numbers (the model stands with front at -Z like the old ones; wheel rotation, steer, crank code stays):
- bicycle city: `pelvisAt=S=>[0,1.04+.0*S-.06,.30]` (saddle top 1.04), `hands=side=>[side==='R'?.3:-.3,1.07,-.10]`, `feet` unchanged with `BB=[0,.29,.12]`, crank radius `.17`. Race: pelvis `[0,.90-.06,.225]`, hands `[±.21,.72,-.32]`, `lean:.8`, `headUp:.5`, BB `[0,.27,.11]`, radius `.1725`.
- motorcycle: pelvis `[0,.85-.03+.1*S-.1,.42]`, hands `[±.375,1.03,-.37]`, feet `[±.23,.26,.12]`.
- scooter: pelvis `[0,.62-.03+.1*S-.1,.25]`, hands `[±.34,.82,-.36]`, feet `[±.15,.20,-.12]` (feet on the floor, flat), `lean:.1`.
`loadVehicles()` must be awaited before the first `rider()` (call it where `people` are prepared). The scooter wheel speed uses `R` as before.

## Limits
- Not run in the real world yet (see Status). `nature.js` and shaders are verified in WebGL2 headless Chrome only; no photo-mode float target test.
- Impostors are camera-facing quads with 28 px/m and no parallax or depth; dither between frames/levels shows as fine hatching on crowns at 40-54 m (visible in `forest-road.jpg`).
- Baked canopy is the scan: fir_tree_01 is an open, light pine-like conifer, not a dense spruce; forests look right in mass, not in species. Broadleaf is a small 4.5 m scan scaled 2x (leaves 2x too large).
- Wind on cards is the same sway law as the old trees; there is no per-card branch wave in the impostor.
- Plant LOD1 are collapse-decimated meshes, not cards. Dense undergrowth exceeds 4 ms in the studio.
- Street props use flat PBR colours without textures; text, logos and posters are absent on purpose. Vehicles are procedural-quality: tubes, discs, 5-spoke cast wheels; naked motorcycle tail and tank are simple.
- `riders.js` is unchanged; the patch above is untested against the IK.

## Cleanup log
Deleted at the end (own scratch, re-creatable by tools/nature-bake from the CC0 sources; the shipped results are in public/): scratchpad/nature/dl (about 750 MB raw glTF downloads), raw, out (baked atlases), tmp, pk. Kept: scratchpad/nature/pub, vehout, shots (a few MB).
