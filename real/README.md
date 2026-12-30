# From a phone video to a street you can drive in

One front video (phone in the car, 4K, 30 pictures per second) becomes a TaniWorld place: same street, same light, same road users, same movements.
You can replay it, take the wheel at any moment, leave the filmed way, and change nearly everything.

Everything runs on one PC (RTX 4060, 8 GB). No picture leaves the computer.

## Order of the programs

Set `WORK` in `common.py` to the working folder. `<clip>` is `village` or `city`. Two Python environments are used: **G** with gsplat and pycolmap, **T** with transformers and diffusers. **G** is Python 3.10 with torch 2.4.1+cu124, torchvision 0.19.1+cu124, the ready gsplat 1.5.3+pt24cu124 wheel for Windows from the releases of its project, pycolmap 4.2.1, numpy 1.26.4, scipy 1.15.3, opencv-python-headless 4.11.0.86, lpips 0.1.4, plyfile 1.1.3 (4.9 GB).

| Step | Program | Env | What it does |
|---|---|---|---|
| 1 | `track.py`, `follow.py` | T | finds vehicles, people and bikes (D-FINE), follows their outlines (SAM 2.1) |
| 2 | `sfm.py`, `map.py`, `repair.py`, `level.py`, `place.py` | G | camera path from thousands of fixed points; lens, horizon, metres from GPS and motion sensors |
| 3 | `private.py` | T | makes number plates and faces unreadable, before anything is learned |
| 4 | `depth.py`, `tune.py` | T | distances for every picture (Depth Anything 3), pulled to the measured points |
| 5 | `ground.py`, `settle.py`, `topdown.py` | G | road surface, distances corrected with it, street from above |
| 6 | `motion.py`, `objects.py`, `groundfar.py` | G | place, size and way of every road user; height of the far road |
| 7 | `scene.py`, `net.mjs` + `street-<clip>.mjs` | G, node | files for TaniWorld, lanes and crossings. After a change of the ground: `lanecheck.py` draws the lanes over it from above |
| 8 | `train.py` | G | the still street as 3D Gaussians |
| 9 | `actors.py` | G | the moving road users as 3D Gaussians |
| 10 | first once `dots.py <clip>` (regular dots of a reflection in the windscreen, `dots.npy`); then `plan.py`, `grow.py` (starts `growgl.py`, uses `film.py` and `houses.py`) | T + G | the street beyond the film, view by view: known parts stay; what the film pictures show from the new side is fetched from them (`film.py`: real walls and windows, only stretched) and cleaned by a picture model, which also fills the rest after the ground plan, new parts become points with a side. `extend.py` is the older way (whole views in one go), kept for comparison |
| 10b | new side streets, see *A new street from the filmed one* below | T + G | whole streets of about 100 m, with shapes from the film |
| 11 | `cut.py` | T | parked cars become objects of their own, with clean road below |
| 12 | `solid.py`, `solids.py` | T | one clean surface from all measured distances (library of `cpp/light.cpp` and `cpp/fuse.cpp`), solid bodies for LiDAR and collisions |
| 13 | `light.py` | T | for every point: direction of the surface, open sky, light under the cloud of the film; the surface that throws shadows |
| 14 | `pack.py`, then 7 again | T | one file for the browser |
| 15 | `extra.py`, `plates.mjs` | T, node | what the page shows at every film picture and at every picture of a new street, with a map of distance and road user |
| 15b | `steady.py`, `pattern.py`, `detail.py` | T | brightness of the phone over time; reflection of the windscreen; fine structure: what the page misses in every picture |
| 15c | `carpet.py`, then 13 again | T | flat points just below the road, drawn only from sides the film never had: a driver who turns around sees a closed road |
| 16 | `looks.py` (uses `lookfield.py`), then 14 again | T | evening, night, rain, snow, sun, autumn as rules on the street, with their skies |
| 17 | `lamps.py`, `scene.py` | T, G | street lamps, from the pictures painted as night |
| 18 | `shoot.mjs`, `measure.py`, `pagelook.py`, `robot.mjs` | node, T | compares the page with the film and with the painted pictures; a test robot looks for holes and steps in every lane |

For the looks some pictures of the street must first exist in another weather. `looknet.py` learns the change from one painted street and carries it to every other street, without a picture model. `skies.py` paints the wide skies, once for all streets. `asphalt.py` makes the surface of the tar, once for all streets.

`train.py` and `actors.py` write a save point every 1500 to 2000 steps. Start the same command again and they go on.

`common.py` holds the review by eye (`REVIEW`): which track is parked, which is no road user, which two tracks are the same car, and the vehicle type. All other numbers are measured by the programs.

## A new street from the filmed one

For whole streets the film never entered. The painter is C++ (`cpp/street.cpp`), built with
`zig c++ -std=c++20 -O3 -ffast-math -march=native -DSTREET_LIBRARY -shared cpp/street.cpp -o street.dll`.
The sorter of the page is C++ too (`cpp/order.cpp`); `PY=<python with ziglang> bash wasm.sh` turns it into `src/real-order-wasm.js`.

| Step | Program | What it does |
|---|---|---|
| a | `quilt.py` | sews the new street from 3D pieces of the filmed one, two sides, way there and way back |
| b | `gates.py`, `land.py` | where the new points replace the filmed ones; road surface beyond the measured area |
| c | `photo.py <clip> <world> pictures` | film pictures without road users, in one tone, with distances |
| d | `Photo.real` in `photo.py` | draws any view of the new street with real film pixels |
| e | a picture model (optional), then `fit2d.py`, `mix.py` | paints what the film never saw; every picture is measured and moved back if the model shifted it; real pixels stay |
| f | `viewdepth.py`, `fitdepth.py`, `bend.py` | distances of the finished pictures in metres |
| g | `dense.py` | an agreeing picture every 2.5 m; every place has one owner picture |
| h | `build.py start`, `fitstreet.py` | the 3D world learned from all these pictures; the filmed way stays as it was |
| i | `painters.py`, `drawat.py` | compares painters, and draws the world at places nobody painted |

`dense.py ... loo` predicts every finished picture from its neighbours. Use it to judge a change of the distances: more blocks within 2 pixels is better.

## What the film never saw: clean models in Blender

A film from a car shows every house from one side. Points learned from it are smears from behind, and a picture model paints something else in every picture. So everything beside the road is modelled once, painted with the film, and shown only where the film never looked.

| Step | Program | What it does |
|---|---|---|
| a | `way.py <clip> <world> <folder>` | way of the camera every half metre, tone of every picture. All later files lie in `<folder>` |
| b | `planes.py`, `pickhouses.py` | walls, eaves and roofs from the measured surface, or from corners picked in film pictures. Result: `houses.json` |
| c | `textures.py` | every seen wall straightened, 2 cm per dot, from the best film picture for each place |
| d | `dress.py` + `dress.json` | what a car or tree hid is continued from the same wall; missing windows are copies of windows of the same house |
| e | `yard.py`, `yardfill.py` + `yard.json`, `ribs.py` | ground picture, 3 cm per dot. Road, pavement, grass from the film; road lines can be painted anew. `ribs.py` (once) takes out the dark ribs that the last rows of every film picture left on the road |
| e2 | `seam.py <folder>` | closes strips of meadow or grey between two pieces of the ground picture (`seams` in `yard.json`). Only cameras to the side and back see them |
| f | `strips.py` + `strips.json` | garden walls, fences, hedges, railings on measured lines |
| g | `keyplants.py`, `cards.json`, `posts.json` | plants as upright pictures in the colours of the film; lamp posts and signs, their places from two lines of sight |
| h | `branches.py` + `branches.json` | side streets and both ends of the street from pieces of the filmed street, houses of the second row |
| h1 | `evenroad.py <clip> <folder>` | gives every new street the shape of a road: one smooth height along the middle, flat across, at most 2 % lean. The film's own points stay on the measured ground |
| h2 | `signs.py <clip> <folder>` | the real face of every sign, straightened from the film; `posts.json` says where |
| i | `street3d.py`, `bodyground.py`, `blender/houses.py` | everything as triangles; Blender 5.2 builds houses, balconies, chimneys and bridges |
| j | `clean.py`, then `solids.py`, `light.py` | one closed surface for shadows, light, LiDAR and collisions |
| k | `clearhouses.py` or `limits.py` | from which side and distance a filmed point may be drawn |
| l | `houses.py <clip> <world> <blender out> <folder>` | page file `houses.bin` with its picture pages |
| l2 | `fineground.py <folder> <plan.json>`, `tapercards.py <folder>`, then `joints.py <clip> <modelled street> <folder> <plan.json>`, then `finish.py island <folder> <plan.json>` and `finish.py map <folder> <points.json>` | after `houses.py`, on the finished page files: every joint between two pieces of a new street without a jump of kerbs, tracks and tone; an island for a traffic light that stands in the road; the height map taken from the drawn road in all lanes; a finer ground picture where the strip is stretched in a bend, with lane lines laid new, tone, weather rules and height faded across the joints; cut-off branches at the border of a tree picture |
| m | `sides.py <clip>` | from which side every car was filmed, its colour in the film (`tone`), how a parked car stands. Paint and closest scanned model of each vehicle are read by eye (`common.py`: `cars`). From other sides the page draws a clean car model |
| n | `pack.py … road=<folder> chain=.2 blots=17 bonnet=5` | `road`: one hue for the tar, and no points in the space that filmed cars drove through; `chain`: long points become chains of short ones (`chains.py`); `blots`: soft points in the air fade this many degrees earlier; `bonnet`: road points nearer than this many metres give way to the modelled ground |
| o | `ends.py <clip>` | corrects the end of a way where the picture edge cut the box of a road user (`common.py`: `ends`) |
| p | `plates.mjs`, `steady.py`, `pattern.py`, `detail.py` | measure the fine structure again on top of the finished models. **Always the last step**: every change before it changes what is missing |
| q | `parkfit.py <clip> <world> <json>`, `… hubs <json>`, `… write <json>` | where a parked car really stands: outline in 12 pictures and measured surface, then wheel hubs read by eye (`hubs.json`), each weighted by what it knows. The nose is named in `common.py` (`nose`) |
| r | `page.sh <village or city> <folder of the modelled street> [port]` | makes all files of the page in the right order with the settings used: cut, pack, scene, lanes, ends, sides, houses |

`TANI_REAL=<folder>` (server and all Python steps): the page files lie there instead of in `public/real`, for example on a fast local disk or for a trial. `data.mjs` makes pictures and labels of virtual cameras (plan: `data-plan.json`), `dataq.py <clip> <folder>` measures them; write them to a local disk. `REF=<quality.json of an earlier run>` takes the values of the real film from there. `KNOWN=<folder measured before>` keeps the boxes of the detector for pictures that did not change, so that a small correction needs minutes instead of an hour. `python tools/film119-cameras.py <folder> <out.mp4> <scenario:label>` makes the film scene of all eight cameras.

`holes.py <clip>` counts empty places below the horizon in the pictures of `plates.mjs`; it should print zero. `marks.py <clip> list|score …` finds sharp edges that the page has and the film does not, and draws the worst places beside the film. Look at the result from the filmed places first (`shoot.mjs`, with and without `stage.bodies`): there nothing may change. Then look back, to both sides, and into the new streets.

## The clean street: drawn instead of filmed

Film points and pictures of the ground look right only from the place of the film. For every other eye, and for every weather that is not the one of the film, the ground is a drawing (`street.bin`, `src/real-street.js`).

| Step | Program | What it does |
|---|---|---|
| 1 | `node real/roads.mjs <clip> <roads.json>` | the lanes of the map every half metre |
| 2 | `ortho.py <clip folder> <prefix> x0 z0 x1 z1 dot` | picture and height of the ground from above. Draw the plan over it |
| 3 | `plan.json`, by hand from this picture | widths, kerbs, islands, paths, lawns, lines, arrows, covers, `walls`, `signs` (kind of the catalogue and size), `grass` (`leaf` or `frost`). It shows a real place: keep it on your computer |
| 4 | `findsigns.py <clip folder> <street folder> <signs.json>` | which triangles of `houses.bin` are sign faces, so that the drawn sign takes their place |
| 5 | `street.py <clip folder> <plan.json> <roads.json> <prefix> <out> ox oz <signs.json>` | writes `street.bin` and a new `ground.bin` (wheels and feet stand on the drawing). **Always start from the first `ground.bin`**, never from its own result: keep a copy |
| 6 | `calm.py <clip folder> [plan.json] road=<folder of street.py>` | ways for road users that were seen from far away: direction counts much, distance comes from the true size, only possible movements. The raw way stays for the exact replay |
| 7 | `restand.py <clip folder> <folder with the first ground.bin>` | a second stance for parked cars, so that their wheels stand on the drawn street too. The exact replay keeps the first one |
| 7a | `readable.py <houses.bin> x,y,z ...` | turns the picture of a wall around where borrowed posters or writing read backwards. Look at every wall that the film never saw |
| 7b | `guardrail.py <clip folder> <plan>` | turns a filmed guard rail that was painted on a wall into steel: posts and a W-shaped rail along the course in the plan (`rails`), and hides the painted strip. Always start from the street.bin of `street.py` |
| 7c | `addsign.py <clip folder> <plan>` | signs that have no modelled body, or a wrong one, with post and back (`boards` in the plan). The place comes from the film points of the sign, not from the lines of sight alone: these were 48 cm wrong. After `guardrail.py`; a second run changes nothing |
| 7d | `freewalls.py <houses.bin> <strips-shape.json>` | marks garden walls and fences, so that the page puts them half a metre behind the film points (`foot` in `src/real-houses.js`). The film knows the foot of a wall only thinly, and on the drawn ground one would look through it. After every step that writes `houses.bin` |
| 7e | `lampposts.py out <clip folder> <copy>`, then `data.mjs` with one front camera on the copy, then `lampposts.py find <clip folder> <recording/original> <out.json> <sheet.jpg>`, then `lampposts.py move <clip folder> <plan.json>` | street lamps stand where the film shows them: all views vote for one place. Height, arm and head go into the plan by hand, read from the lamp heads. `move` takes along what hangs on the mast, the light (`scene.json`) and the surface for the laser (`shell.bin`); it also gives a plant another picture (`cards`) |
| 8 | `python tools/car-lamps.py public/car-<name>.glb` | rear lamps for scans that had them filed under plastic or glass |

Who sees what: `tidy` in `src/real-view.js` is 0 in the exact replay in the light of the film and 1 everywhere else. Then film points on the ground, round signs, walls and parked cars are left out (`grounded` in `src/real-splats.js`), modelled bodies fill far holes behind all points (`back` in `src/real-houses.js`), only modelled bodies throw shadows, and a film point in front of a modelled wall takes its direction from the wall (`neat` in `src/real-light.js`).

`tests/cameradata119.test.mjs` holds the rules for the virtual cameras: no shadow of our own car that is not drawn, the wet road mirrors the right way up, no fresh snow under cars, signs on their post or wall, street lamps in one piece and beside the roads.

`tests/filmreview119.test.mjs` holds the rules: wheels turn as far as the car moves, one double step covers 0.75 to 1.6 m, nobody jumps, the queue stands at red, lines have one clean edge, every car has rear lamps.

## Rules that cost time to find

- **The camera is the ruler.** It is fixed to the car, so its height over the road hardly changes. The depth pictures were wrong by up to 80 cm on dark road under a bridge. `ground.py` takes the height from the camera path and the fixed points.
- **The sky map must end at the horizon.** Otherwise the training hides the road in the sky, and the road is half transparent from another lane.
- **Nothing floats near the camera path.** Points beside or above the camera, outside its view, hang like a veil in front of a turned eye. `train.py` removes them.
- **Print slope and lean along every new street.** In pictures from the filmed way a ramp of a metre cannot be seen; the first drive over it shows it at once (`evenroad.py` prints both).
- **Beyond the measured road the height is a guess.** There the usual size of a car decides its distance, not the ground. The cars then show how high the road really is.
- **Depth pictures believe that everything stands still.** Never use them for the distance of a moving car.
- **More pictures are not always better.** See the table.
- **Look at the film as a film.** Single pictures were checked again and again, and nobody saw that wheels stood still and feet were sliding. Watch every scene once in motion: feet, wheels, distance between cars, lamps, signs.
- **Tree crowns in the air.** The film stores a far tree crown sometimes at a wrong distance: it then hangs over the road. The list `air` in the plan names boxes `[x0, z0, x1, z1, low, top]` in which film points are not drawn with the clean street. Keep a box to the width of the road, or it cuts the trees beside it.
- **Test every rule on the running simulation, not only on the stored ways.** After its filmed track a car drives on along the lanes of the map, and one map lane ran over a traffic island. `kerbRoom` in `src/real-world.js` keeps these cars and our own car on the drawn road.
- **A smoothing filter bends the ends.** A van braked in its first and last second because the filter repeated the last place. Continue the line instead (`calm.py`).

## Fine structure (`detail.bin`, `src/real-detail.js`)

A browser can draw about 2 million points. That is enough for shape and light, but not for brick, asphalt or a picket fence next to the car.
So the page draws the points, and lays on top what the nearest film pictures show in addition (film minus drawn picture).

1. `plates.mjs` takes the picture of the page at every film picture, in neutral colours, and a small map: distance and number of the road user.
2. `detail.py` subtracts it from the film. The result is packed as WebP, about 53 MB for 38 seconds.
3. While driving, a plate gives distance and road user of every pixel. Its place in up to six film pictures follows from that. The map of each film picture tells if it really saw this place, or something in front of it.
4. Road users have their own movement: the place is first moved back to where the road user was in the film picture.
5. Distances on the road come from the measured road, not from the points.
6. The windscreen mirrors the dashboard, and the phone steadies its picture, so the reflection wanders by up to 40 dots. `pattern.py` finds the pattern and its place in every picture. It is taken off the street and drawn again only in the exact replay.

Run step 15 again after every change of `world.tsr`, otherwise the difference does not fit.

## What was tried and measured

Village, half size, unseen pictures (never used in training). Higher PSNR and SSIM are better, lower LPIPS is better.

| Change | PSNR | SSIM | LPIPS | Kept |
|---|---|---|---|---|
| Start | 25.73 | 0.817 | 0.245 | |
| Sky only above the horizon, solid street | 25.93 | 0.820 | 0.243 | yes |
| Row timing of the phone sensor | 25.55 | 0.819 | 0.247 | no |
| No shine (colour the same from all sides) | 25.33 | 0.818 | 0.243 | no |
| Fewer, stronger points | 25.87 | 0.831 | 0.223 | yes |
| The same with the pictures between, 4000 steps | 25.16 | 0.818 | 0.231 | no |
| Corrected road, 8000 steps | **26.38** | **0.852** | **0.189** | yes |
| The same with the pictures between, 8000 steps | 25.56 | 0.836 | 0.199 | no |

Full size, film pictures that were used for nothing (`detail2` test, offline). LPIPS is the visual difference, lower is better.

| Village | PSNR | SSIM | LPIPS | Distance error 0-8 / 8-15 / 15-30 / 30-60 m |
|---|---|---|---|---|
| 16,000 steps, points only | 26.70 | 0.869 | 0.181 | 3.4 / 4.0 / 3.0 / 2.5 % |
| The same with fine structure | 29.65 | 0.911 | 0.071 | |
| More points, moved to where the error is, perceptual loss | 28.37 | 0.871 | 0.117 | worse, not used |
| Camera places measured again during the training (`polish=1`) | 30.34 | **0.926** | 0.064 | 3.2 / 3.7 / 2.7 / 2.1 % |
| Also a lasting distance loss (`dlog=.5`) | **30.37** | 0.924 | **0.063** | **2.6 / 2.9 / 1.6 / 1.4 %** |

Checked and ruled out as a reason for blur near the car: row timing of the phone sensor (about 1 ms, no effect), the lens (error 0.3 to 0.4 pixels everywhere), my rules for road and empty air (the same result without them).

The pictures between are the other 20 film pictures per second. They have exact places (0.1 pixel), but they made the result worse twice.

## Licences

gsplat (Apache 2.0), COLMAP (BSD), D-FINE, SAM 2.1, Grounding DINO, Depth Anything 3 Large 1.1 and Metric Large, FLUX.2 klein 4B (all Apache 2.0). Models with a non-commercial or unclear licence were not used.
