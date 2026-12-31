# Asset sources and adaptation notes

## Ego vehicle

[Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) by Eric Chadwick of Darmstadt Graphics Group GmbH, 2024. The design is based on a public domain model by Unity Fan. The geometry and material package are provided under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the [original license notice](https://github.com/KhronosGroup/glTF-Sample-Assets/blob/main/Models/CarConcept/LICENSE.md) and [technical production notes](https://github.com/KhronosGroup/glTF-Sample-Assets/blob/main/Models/CarConcept/README.md).

The preparation tool removes the two logo textures and their material references. Trademark rights remain with their respective owners. The modified package has a new file name, concept.glb. Runtime modifications include neutral paint, instrument graphics, synthetic plate, running lights, brake response, a video rear-view mirror, wheel steering and rotation, removal of showroom steering offset, rescaling, coordinate conversion and mesh consolidation. The cabin uses the central driving position. This is a styling reference with a synthetic vehicle response. It has no claimed performance equivalence to a production vehicle.

To rebuild from the [upstream GLB](https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/CarConcept/glTF-Binary/CarConcept.glb), place it at references/CarConcept.glb and run `node tools/prepare-ego.mjs`. The converter checks the expected input SHA-256.

## Vehicles and people

The following Mint assets are listed as CC0 on the source pages. The local copies preserve each original filename. They use textured meshes with baked details. The simulator standardizes dimensions and poses, changes tints, adds contact shadows and plates, and animates pedestrians with a vertex shader. These assets do not establish optical or anthropometric fidelity.

- [realistic-modern-car](https://mint.gg/free-3d-models/realistic-modern-car)
- [black-car](https://mint.gg/free-3d-models/black-car)
- [luxury-station-wagon](https://mint.gg/free-3d-models/luxury-station-wagon)
- [white-delivery-van](https://mint.gg/free-3d-models/white-delivery-van)
- [cream-hatchback-car](https://mint.gg/free-3d-models/cream-hatchback-car)
- [brown-hatchback-car](https://mint.gg/free-3d-models/brown-hatchback-car)
- [walking-pedestrian-woman](https://mint.gg/free-3d-models/walking-pedestrian-woman)
- [walking-pedestrian-man](https://mint.gg/free-3d-models/walking-pedestrian-man)
- [cyclist-riding-road-bike](https://mint.gg/free-3d-models/cyclist-riding-road-bike)

The later site pack includes the following assets. The city transit bus runs a scheduled service with three stops per direction. A procedural rear skin adds the route, an original event advertisement, lamp clusters and ventilation panels. Side windows, wheel detailing, plates and route displays are separate geometry. Construction equipment and the two workers are static. The Blender and GLB tools keep assets at the local source scale or set an explicit scene scale in fleet.js. The packer retains the original geometry and reduces the resolution of selected JPEG material channels.

- [mini-excavator](https://mint.gg/free-3d-models/mini-excavator)
- [land-surveyor](https://mint.gg/free-3d-models/land-surveyor)
- [female-construction-worker](https://mint.gg/free-3d-models/female-construction-worker)
- [city-transit-bus](https://mint.gg/free-3d-models/city-transit-bus)
- [european-house](https://mint.gg/free-3d-models/european-house)
- [italian-stone-farmhouse](https://mint.gg/free-3d-models/italian-stone-farmhouse)
- [red-brick-cottage](https://mint.gg/free-3d-models/red-brick-cottage)
- [old-farmhouse](https://mint.gg/free-3d-models/old-farmhouse)

## Streets and surroundings

Poly Haven distributes [CC0 assets](https://polyhaven.com/license). Meshes here use selected components with welded vertices and a reduced triangle count. The Blender scripts in tools/acquire-props.ps1 and tools/prepare-props.py describe acquisition and conversion. The final GLBs are local to the project. Original sources follow.

- [concrete_road_barrier_02](https://polyhaven.com/a/concrete_road_barrier_02)
- [fire_hydrant](https://polyhaven.com/a/fire_hydrant)
- [modular_chainlink_fence](https://polyhaven.com/a/modular_chainlink_fence)
- [modular_electricity_poles](https://polyhaven.com/a/modular_electricity_poles)
- [painted_wooden_bench](https://polyhaven.com/a/painted_wooden_bench)
- [power_box_01](https://polyhaven.com/a/power_box_01)
- [shrub_03](https://polyhaven.com/a/shrub_03)
- [street_lamp_02](https://polyhaven.com/a/street_lamp_02)
- [grass_medium_01](https://polyhaven.com/a/grass_medium_01)
- [planter_box_02](https://polyhaven.com/a/planter_box_02)
- [rock_07](https://polyhaven.com/a/rock_07)
- [asphalt_02](https://polyhaven.com/a/asphalt_02)
- [pavement_02](https://polyhaven.com/a/pavement_02)
- [grass_path_3](https://polyhaven.com/a/grass_path_3)
- [kloofendal_48d_partly_cloudy_puresky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky)

Additional surface maps in the third build use [Stone Wall](https://polyhaven.com/a/stone_wall), [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock), [Worn Asphalt](https://polyhaven.com/a/worn_asphalt) and the original Asphalt 02 normal and roughness maps. The material and Mint acquisition scripts stage eligible assets under references. Run `node tools/pack-scenery.mjs` to produce the smaller local packs with FFmpeg.

The original facade and tree atlases, the four hotel podium textures in resort.png and the four low planting cutouts in planting.png were generated for this world. Palm trunks use photographs from [Palm Tree Bark](https://polyhaven.com/a/palm_tree_bark), packed as one 1,024 pixel wide color texture and a 512 pixel wide normal texture. Fronds, leaf masks and the wind response are procedural. The glass tower shader, transit information, bridge and signs were authored locally. Road signs, procedural buildings, lane markings and synthetic vehicle numbers were created locally. Images from the user's REFe showcase served as visual references only. The renderer does not replay reference images as sensor outputs.

The seventh build adds a second set of CC0 photographs from Poly Haven, packed with tools/acquire-rural.ps1 and tools/pack-rural.mjs. Near trunks use [Tree Bark 03](https://polyhaven.com/a/tree_bark_03). The verge blends [Leafy Grass](https://polyhaven.com/a/leafy_grass), [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02), [Gravel Road](https://polyhaven.com/a/gravel_road) and [Forrest Ground 01](https://polyhaven.com/a/forrest_ground_01). Bridge surfaces use [Concrete Wall 009](https://polyhaven.com/a/concrete_wall_009) and [Concrete Wall 005](https://polyhaven.com/a/concrete_wall_005). Crown and verge RGBA atlases were generated for this project. Trees, girder decks, concrete caps, W-beam rails, gantries and direction boards are locally authored procedural geometry. [Motorway photographs](https://fr-academic.com/dic.nsf/frwiki/1832607) and [Goux-sous-Landet](https://www.routedescommunes.com/doubs/saint-vit/goux-sous-landet) served as visual references only. The locations, distances and sign destinations form a fictional corridor.

The eleventh build adds [Water Manhole Cover](https://polyhaven.com/a/water_manhole_cover) and [Road Damaged Clean](https://polyhaven.com/a/road_damaged_clean) from Poly Haven plus [Asphalt Damage Set 001](https://ambientcg.com/view?id=AsphaltDamageSet001) from ambientCG. All three are CC0. The water cover retains separate frame and lid meshes packed into a local GLB with reduced texture sizes. The renderer instances the merged geometry and reduces the vertical profile at road level. A packed mask contains the two asphalt scans. The joint, branching and wear patterns, gratings, skywalk details and vehicle track history are generated locally. See `tools/acquire-surfaces.ps1` and `tools/prepare-surfaces.mjs`.

## Software and model access

Three.js and fflate notices are stored with their JavaScript modules in vendor. The version-matched GLTFLoader uses local paths. The original C1 implementation in tools/c1_model.py and weights are private user resources. Keep them private. This project has no public deployment.

Version 0.12 adds horizontal sections and wheel envelopes derived from the scaled Car Concept geometry credited above, licensed CC BY 4.0. The output in `src/contact-profile.js` and `evidence/curb-profile.json` is a computed reduction of the adapted GLB. The generator is `tools/contact-profile.mjs`. Its profiles use the assembled car's vertical origin of 16 mm and the four local wheel hubs from `src/ego.js`. The current model retains the original geometry attribution and license in this register.

## Shopping streets

The four illustrated shopfronts in `public/atelier.png` are original AI-generated texture artwork. No photograph, brand or photographed address was extracted. Architectural references include the street photographs in [Le Progrès on Rue de Marseille in Lyon](https://leprogres.shorthandstories.com/lyonruedemarseille/index.html). The street is fictional. Textures depict a grocer, a glass shop, a snack bar and a pharmacy. The four previous façade sheets remain in the rotation. Shop lettering, lights, hardware, shadows, grille patterns and depth details are custom browser geometry or materials.

The original slatted bench design uses published dimensions from [Le Lyonnais](https://www.discount-collectivite.com/banc-public/4998-banc-de-ville-le-lyonnais.html). The four-sided tree grate uses the proportions of [BP Urbain's 1500 mm square design](https://www.bpurbain.fr/nos-produits/mobilier-urbain-acier/grille-d-arbre/). These are geometric interpretations. The earlier CC0 bench model remains in the assets folder for reproducibility. The current build no longer loads it. The original walking figures are still used, with a coat-specific color treatment.

## Motorway freight vehicles

The [White Box Truck](https://mint.gg/free-3d-models/white-box-truck) mesh from Mint's CC0 collection ships as `public/white-box-truck.glb`, 19,880 source triangles. [Original file](https://mint.gg/free-3d-models/download/white-box-truck.glb), SHA-256 `3470e2137bf9109bf27fb97809f6266c77d3505328da6918f2be21b969bf81f5`. The loader normalizes its size to 2.45 × 3.18 × 6.25 m with the cab toward negative local Z. The runtime plate, reflectors, rails, handles and lamps extend the longitudinal envelope. The simulation uses 6.32 m for the body-box length. The fictitious Verger des Cimes livery and shutter-door texture atlas `public/verger.png` are original AI-generated material art. Switching liveries leaves the same truck body and dimensions. Wheels, mirrors and the cab are rigidly attached to that mesh.


## Vineyard district

The four canopy sections in `public/vines.png` are original AI-generated foliage textures for a fictional Gamay vineyard. The trellis assemblies, vine stems, seasonal shading, field geometry, walls, estate plaques and bend markers are original geometry and materials. The surface materials reuse the licensed ground, masonry and wood textures documented above. [Destination Beaujolais](https://www.beaujolais-tourisme.com/les-villages-des-pierres-dorees.html) informed the warm stone color and vineyard landscape. The places, estate names, signs and course are fictional. No photographed French location has been reconstructed.

## Junction materials in 0.23

The two new asphalt channels come from Poly Haven [Asphalt 07](https://polyhaven.com/a/asphalt_07) and [Asphalt 01](https://polyhaven.com/a/asphalt_01). The paver texture comes from [Concrete Pavement](https://polyhaven.com/a/concrete_pavement). These are [CC0 assets](https://polyhaven.com/license). The existing Asphalt 02 roughness remains in the green channel. The shader also uses a low-resolution scalar texture derived from four manually identified road-only quadrilaterals in three local driving frames. No full frame, horizon, readable label, actor or audio is distributed as a texture. Keep this derivative private until the source footage rights are confirmed for redistribution. No pixels were copied from YouTube. The LEDs, ramp profiles, visors and curb mesh are procedural.

The material acquisition, extraction and packing recipes are in tools/acquire-street.ps1, tools/surface-samples.mjs and tools/pack-street.mjs. The private images are needed only to rebuild the alpha channel. PNG SHA-256 03176378db8e54491350fa6a63db8013d13eed8d501dd443c30a2a9aaa46f9f9. Paver JPEG SHA-256 89ad07cc2e6f2a1b1592bf7fff98cd75805c97611a43a637d8b8cd6a65623e25.

## Photographic image in 0.110

All photographs in this section are CC0. Skies from Poly Haven, packed by `tools/skies110.py`: [kloofendal_48d_partly_cloudy](https://polyhaven.com/a/kloofendal_48d_partly_cloudy), [kloofendal_43d_clear](https://polyhaven.com/a/kloofendal_43d_clear), [kloofendal_38d_partly_cloudy](https://polyhaven.com/a/kloofendal_38d_partly_cloudy), [syferfontein_18d_clear](https://polyhaven.com/a/syferfontein_18d_clear), [table_mountain_2](https://polyhaven.com/a/table_mountain_2), [syferfontein_6d_clear](https://polyhaven.com/a/syferfontein_6d_clear), [kloppenheim_06](https://polyhaven.com/a/kloppenheim_06), [qwantani_dusk_2](https://polyhaven.com/a/qwantani_dusk_2), [overcast_soil](https://polyhaven.com/a/overcast_soil), [kloofendal_overcast](https://polyhaven.com/a/kloofendal_overcast), [kloofendal_28d_misty](https://polyhaven.com/a/kloofendal_28d_misty), [kloppenheim_02](https://polyhaven.com/a/kloppenheim_02), [kloppenheim_07](https://polyhaven.com/a/kloppenheim_07). The dome uses JPEG files, the light uses `public/sky-base.hdr`.

The road in `public/tarmac.jpg` and `public/tarmac-n.jpg` uses [Asphalt Pit Lane](https://polyhaven.com/a/asphalt_pit_lane) and [Asphalt 04](https://polyhaven.com/a/asphalt_04). `public/turf.jpg` uses [Leafy Grass](https://polyhaven.com/a/leafy_grass) and [Withered Grass](https://polyhaven.com/a/withered_grass). Both are packed by `tools/tarmac110.py`.

`public/foliage.png`, `public/foliage-n.jpg` and `public/bark.jpg` are composed by `tools/foliage110.py`. The leaves come from ambientCG [Leaf001](https://ambientcg.com/view?id=Leaf001) and the leaf maps of the Poly Haven models [Island Tree 02](https://polyhaven.com/a/island_tree_02), [Jacaranda Tree](https://polyhaven.com/a/jacaranda_tree) and [Fir Tree 01](https://polyhaven.com/a/fir_tree_01). The bark comes from [Bark Platanus](https://polyhaven.com/a/bark_platanus) and [Bark Brown 02](https://polyhaven.com/a/bark_brown_02). The tree geometry is original.

`public/fox.glb` is the [Fox](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Fox) from the Khronos glTF samples. Model by PixelMannen (CC0). Rigging and animation by tomkranis, conversion by AsoboStudio and scurest, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Surface normals are computed when the file is loaded.

The user's reference photographs served for measurement only. They are not part of the project.

## Second world, people, robots and vehicles in 0.111

Every file name, source address, author, licence and checksum is in the registers below. They are part of this product and must be passed on with it.

| Content | Source and licence | Register |
|---|---|---|
| 17 vehicles, `car-*.glb` | Authors on Sketchfab, through Objaverse 1.0. CC BY 4.0, single files CC0 | [cars](notes-111/cars-assets.md) |
| Motorcycles, scooters, helmets, `moto-*.glb`, `helmet-*.glb` | Authors on Sketchfab, through Objaverse 1.0. CC BY 4.0 | [motorcycles](notes-111/moto-assets.md) |
| 30 people and their motion, `person-*.glb`, `people-motion-*.glb` | [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT | [people](notes-111/people-assets.md) |
| Unitree G1 and H1, `robot-*.glb`, `robot-motion.js` | [MuJoCo Menagerie](https://github.com/google-deepmind/mujoco_menagerie) and [unitree_rl_gym](https://github.com/unitreerobotics/unitree_rl_gym), BSD 3-Clause | [robots](notes-111/robots-assets.md) |
| Trees, shrubs, rocks, street props, `nat-*` | [Poly Haven](https://polyhaven.com), CC0, and own models | [nature](notes-111/nature-assets.md) |

The models were changed: scaled, split into parts, simplified and given the materials of the simulator. Names of makers belong to their owners. The simulator is not connected with them. Speeds and geometry of the Euro NCAP scenarios follow the public protocols, the lidar tables follow public data sheets. The sources are in the [scenario](notes-111/scenario.md) and [sensor](notes-111/sensors.md) notes.

## Hall 4 in 0.116

Nothing new was downloaded for the page. Hall 4 uses models and pictures that were already part of the product, in new files:

| File | Made from | By |
|---|---|---|
| `public/look-rig.glb`, `look-rig-shadow.png` | the whole front of the Audi Q4 of TaniWorld with both doors, windows and mirrors. **No licence is on record for this model, see above** | `gym/model/bake_rig.py` |
| `public/look-traffic.bin` | eight cars, van and coach from `car-*.glb` and the cyclist `cyclist-riding-road-bike.glb`. Authors and licences in the [register of cars](notes-111/cars-assets.md) and above | `gym/model/traffic_pack.py`, `gym/model/traffic_fine.py` |
| Facades in the ring of light | `public/facades.png` of the first world | `src/look-street.js` |
| Unitree G1 | `public/gym-g1.glb`, BSD 3-Clause | see robots above |

The thin versions of the cars are made with [meshoptimizer](https://github.com/zeux/meshoptimizer) (MIT). It is a tool and not part of the page.

## New files in 0.118

One download: the fine robot meshes of the maker. Everything else is own work or made from files that were already part of the product.

| File | Made from | By |
|---|---|---|
| `public/look-people.bin`, `look-people.jpg`, `look-people-a.jpg` | people of Microsoft Rocketbox (MIT) on the bikes, motorcycles and scooters of TaniWorld, and walking people. Authors and licences in the registers of [people](notes-111/people-assets.md) and [motorcycles](notes-111/moto-assets.md) | `gym/model/people-bake.mjs`, `gym/model/people_pack.py` |
| `public/look-traffic.bin` | as in 0.116, without the old cyclist; the coach now faces forwards | `gym/model/traffic_pack.py`, `traffic_fine.py` |
| `public/look-arms.glb` | arms, hands and legs of the Unitree G1 from [unitree_ros](https://github.com/unitreerobotics/unitree_ros), BSD 3-Clause | `gym/model/robot_mesh.py` |
| `public/look-rig.glb`, `look-rig-shadow.png` | car front as in 0.116, with an **own new cabin**: steering wheel, dashboard, displays, vents, console, cabin mirror. The rule for the car model stays the same: **no licence is on record for it, see above** | `gym/model/cabin_fine.py`, `bake_rig.py` |
| `public/cabin-wheel.glb` | the new steering wheel for the car of the main simulator, own work | `gym/model/cabin_wheel.py` |
| `public/charge-station.glb`, `charge-flap.glb`, `charge-shadow.png` | charging station, plug, cable holder, parking marks, flap and socket, own work. The outer face of the flap follows the shape of the car body | `gym/model/charge_visual.py`, `charge_bake.py` |
| `public/look-eye.bin` | weights of the own detector, trained only with pictures of this simulator | `gym/eye/train.py`, `export.py` |
| `public/charge-policy-1.bin`, `charge-policy-2.bin`, `look-policy*.bin` | own policies, trained only in this simulator | `gym/engine/` |

The numbers of real cameras in the camera presets come from published data sheets and one published EMVA 1288 measurement. Sources: [automotive cameras](notes-117/automotive-cameras.md).

## New files of hall 5 (truck hall)

No model, picture or sound was downloaded for the hall. Tools and their licences: [Blender](https://www.blender.org/about/license/) (GPL, a tool and not part of the page), robot model for the computation of the postures: [unitree_ros](https://github.com/unitreerobotics/unitree_ros) (BSD 3-Clause).

| File | Made from | By |
|---|---|---|
| `public/truck-rig.bin` | cabs of van and truck, seats, dashboard, wheel, mirrors, chassis: **own work**, built from curves by a program | `gym/tools/truck-rig.py`, `truck-shape.py`, `truck-pack.py` |
| `public/truck-cabs.bin` | nine driver places: sizes, forces, postures of the robot, computed | `gym/tools/truck-family.py`, `truck-pack.py` |
| `public/truck-policy*.bin`, `truck-body.bin` | own policies, trained only in this simulator. They begin with the policies of hall 4 | `gym/tools/truck-train.ps1`, `truck-body.ps1` |
| `public/truck-engine.wasm`, `truck-engine-base.wasm` | own engine with the switch `HALL5` | `gym/tools/truck-build.ps1` |

Vehicle 0 of the family is the car front of hall 4 (`public/look-rig.glb`). The rule for it stays the same: **no licence is on record for this model, see above**. Names on the truck are our own; no maker is shown. Sizes come from published data sheets, see [concept.md](notes-truck/concept.md).

One picture in the film and four pictures of the first idea were made with the image model of the project (`tools/nano112.py`) from text only. They are marked as "Idea" and are not used in the hall. The pictures in `docs/notes-truck/pictures/` and the figures of the paper come from the page and from our own programs.

## Camera converter (`camera.html`)

No video, model or picture was downloaded. The numbers of the imagers come from data sheets, papers and open drivers, see [imagers.md](notes-convert/imagers.md).

| File | Made from | By |
|---|---|---|
| `public/convert-drive.mp4` | example drive, 2.5 s: **own rendering** of TaniWorld (zone of the day drive), seen by a simulated phone and compressed as H.264. Rendered with `--free`: a plain grey stands for the texture `streetRough.png`, whose rights are not confirmed | `tools/convert-drive.mjs`, `tools/convert-drive.cpp` |
| `docs/report-convert/figures/fig-page.jpg`, `fig-truth.jpg` | **own renderings**: the page with the example drive, and one picture of the night drive. The night drive was rendered with the normal world, like the street pictures in `docs/report-118/`; the texture file `streetRough.png` itself is not in it | `tools/convert-film-walk.mjs`, `tools/convert-film.mjs` |

The pictures in the report `docs/report-convert/` and in the film come from the same drives and from the page itself.

## AI agents (`agent.html`, `docs/report-agent/`)

No picture, model or video was downloaded.

| File | Made from | By |
|---|---|---|
| `docs/report-agent/figures/page.jpg` | **own rendering**: the page of the agents with a run in 3D. A plain grey stands for the texture `streetRough.png`, whose rights are not confirmed | `agent.html` |
| `docs/report-agent/figures/fig-*.pdf` | own charts from `docs/notes-agent/data/` | `tools/agent-report.py` |

## Build 0.120, large map

No model, picture or video was downloaded.

| File | Made from | By |
|---|---|---|
| `public/site-road.jpg` | eight road surfaces, pictures of the image model of the project from neutral text only; light and shade taken out, edges closed | `tools/nano112.py`, own script |
| `public/trailer-curtain.glb`, `-reefer`, `-tank`, `-box`, `-tipper` | **own models** in three levels of detail | `tools/rigs120.py` (Blender 5.2) |
| `public/trailer-prints.jpg` | prints of six invented companies: three pictures of the image model, lettering drawn by a program | `tools/nano112.py`, own script |

11 pictures of the image model were made for this build. None shows a real place, and none was made from the filmed streets.

## Operation center (`ops.html`, `docs/report-ops/`)

No picture, model or video was downloaded for this hall. The taxi, the bot and the hall are our own designs. Their sizes follow published data of real systems; no real product was copied.

| File | Made from | By |
|---|---|---|
| `public/ops-taxi.glb`, `ops-taxi-low.glb` | **own model**: TanitTaxi, a small bus for four guests | `tools/ops-taxi.py`, Blender |
| `public/ops-bot.glb`, `ops-bot-low.glb` | **own model**: TanitBot, a delivery robot with six wheels | `tools/ops-bot.py`, Blender |
| `public/ops-hall.glb`, `ops-desk.glb` | **own model**: building, rooms and desks | `tools/ops-hall.py`, `tools/ops-hall-pack.py`, Blender |
| `public/ops-hall-light.webp` | **own calculation**: light of the hall | `tools/ops-hall-light.py`, Blender Cycles |
| Humanoid robots in the fleet | Unitree G1 and H1, see robots above | `src/robots.js` |
| `src/ops-town-table.js` | **own measurement**: ways and times between the stops in TaniWorld | `tools/ops-town-table.mjs` |
| `docs/report-ops/figures/pic-*.jpg` | **own renderings** of the running page. A plain grey stands for the texture `streetRough.png`, whose rights are not confirmed | `tools/ops-film.mjs` |
| `docs/report-ops/figures/fig-*.pdf` | own charts from `docs/report-ops/results/` | `tools/ops-report.py` |
