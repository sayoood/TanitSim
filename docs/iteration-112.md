# Closer to real: road, markings, signals, signs, cars, people, forest, light

[Watch the film](../evidence/TaniWorld-0112-film-1080p.mp4) · [Before and after](realism112.html) · [Tests](../evidence/photo112/tests.txt) · [Performance](../evidence/photo112/performance.txt)

**Build 0.112.0 closes the list of visible faults of 0.111 and brings photographs into every surface of both worlds.** The pictures come from Nano Banana 3 and are baked into textures, so the live view needs no network. A new button turns the view on screen into a generated photograph.

## The list and what was done

| Fault in 0.111 | Now | Where |
|---|---|---|
| Tyres and rims | New wheel kit: tyre with tread and lettering, seven rim designs, brake disc and caliper. Rim size follows the class | `car-wheels.js` |
| Fine contrast below real footage | Measured against generated photographs of the same view, see below. No real footage was used for this | `photo-surface.js`, `site-materials.js` |
| Chinese plates in Little Germany | Plates follow the country, also after a change of place | `car-plates.js`, `view.js` |
| Black box over the ego car | Sensor housings sit on the roof | `cars.js` |
| Road markings not plausible | Lines are laid on the same facets as the asphalt and end at stop lines and crossings, after the rules of each country | `road-marks.js` |
| Empty cabins | Dashboard, wheel, seats, headrests, door panels and a driver | `car-interior.js` |
| Jagged wheel arches | A fitted outline with a rounded moulding | `car-arch.js` |
| Flat traffic lights | Housings, visors, hinges, lenses, mounts and weathered metal | `signals112.js`, `patina.js` |
| Arrows not realistic | Shapes and sizes in metres per country, worn paint from photographs | `road-glyphs.js` |
| Off-road track | Photographed track, trees and undergrowth | `photo-trees.js`, `photo-low.js` |
| Asphalt | Photographed history: cracks, repairs, tyre polish, stains, covers, gullies | `photo-surface.js`, `road-iron.js` |
| Signal masts in the middle of Chinese junctions | Masts stand at the corner, with a countdown | `signals112.js` |
| Wording of the signs | Every text checked and listed in [signs.md](notes-111/signs.md) | `signage.js`, `site-signs.js` |
| Hard edges between road and ground | The border crumbles, soil and grass lie on it. The race track has kerbs with a profile | `site-materials.js`, `road-iron.js` |
| Faces | Photographic skin, eyes, brows and hair for all 30 people, cloth for the 26 adults | `tools/people112.py` |
| Foot sinks into the crossing | The paint lies 4 mm above the road and no longer covers shoes | `road-marks.js` |
| Ghost wheel of the red motorcycle | A brake disc hung on the steering. Removed | `moto-sport.glb` |

Also new: the French boulevard has free-standing signals with a low repeater, enamel street names, bollards, bins, a menu board and a locked bicycle. They replace the American hydrants and the overhead masts at the stop line.

## For the next developer

| Topic | Where | Notes |
|---|---|---|
| Picture generation | `tools/nano112.py` | `make(out, prompt, size, ratio, refs)`. Reads the paid key from `Keys.txt` in memory only. `extra={'background':'transparent'}` returns a cut-out |
| Rebuild the textures | `tools/roads112.py`, `trees112.py`, `land112.py`, `walks112.py`, `metal112.py`, `paris112.py`, `people112.py` | Each writes its file in `public/` from a work folder |
| Photo pass on the command line | `tools/photo112.py out frame.jpg …` | Generates, checks that edges stayed in place, tries again, writes `photo-pass.json` |
| Photo pass in the app | `photo-pass.mjs`, `src/photo-ui.js` | `POST /photo-pass`. Answers only to its own page. One request at a time |
| Measure a picture | `tools/photostat112.py a.jpg b.jpg` | Brightness, saturation, contrast at 1, 4 and 16 pixels |
| Same place in two builds | `tools/pairs112.mjs` | Needs the older source unpacked |
| Time per picture in two builds | `tools/perf112.mjs` | Both builds open at once, short blocks in turns |
| Long drives without pictures | `tools/drive112.mjs` | Distance, contacts, longest stop |
| Film | see the last section | The board joins the shots of 0.110 and 0.111 with the new ones |

Traps that cost time:
- `illuminance.affect(material, type)` gives every material of one type the same program key. Two materials with different shader edits then share one program. Add an own key afterwards, as `own()` in `site-materials.js` and `patina()` do.
- `A.wood` is the timber texture of the first world. The photographed trees live in `A.treeSet`.
- The sun shadow needs `normalBias` .055. Below that, smooth car bodies show stripes.
- `clock` in `site-materials.js` holds rain and snow for the second world. The first world sets it in `parisStreet.update`.
- **Workers have no import map.** Everything that `scan.js` (Replay) and `rl-worker.js` (RL Lab) reach must not import `three`. A new signal module broke both, and no test noticed. The places of the signals now live in `signal-plan.js`, the drawing in `signals112.js`, and `tests/workers112.test.mjs` walks all worker imports.
- **Red and amber together** used to burn through most of every red phase in the second world, in all three countries. `signal()` in `traffic.js` tested only the start of the phase. Now it lasts one second before green, and only in Germany (`program.redAmber`, set in `net-build.js`). Pedestrians step out only on `red`, so they now really cross at signals, and the pilot no longer waits for minutes in Little Germany. The same seed gives other pedestrians than before.
- In the garage, the view from above hid the upper floors but not the cars on them. `view.js` keeps the floor in `userData.deck`. Do not search `fleet` by a plain number; its keys carry more than the id.
- Hidden objects cost time. The new cabins and wheels added up to 17,000 hidden objects, and Three.js updated each of them in every picture. `quick-scene.js` lets the parts of a hidden object wait. `scene.updateMatrixWorld(true)` still updates all of them; the lidar and the top view need that.
- Do not search a vehicle with `getObjectByName` in every picture. `view.js` keeps the lamp groups in `userData.lampGroups`.
- The lidar draws a material through its depth material. A cut-out shader must write `diffuseColor.rgb` there, or leaves reflect like white paint.
- At street corners the outer edge of the pavement had the texture position of the kerb, so the photograph was stretched over the whole width. `net-world.js` now takes the position of each point. The picture uses `shape.fine`, with three times as many points as the line that the simulation uses.
- Each shop pane carries the number of its picture (`1.01` to `1.24` in the attribute `room`). The list `goods` in `houses.js` gives every sign a picture that fits. If you add a name, add its picture there.
- Pictures behind glass must not mirror at their edges. In a small picture nobody sees it, close up it is a kaleidoscope.
- The far signal pair of the first world (`repeater`) keeps its place over the lanes. The camera-based signal assistance measures its distance from the 3.7 m between the two heads.

## Light and weather

- **Low sun.** Lens and windscreen scatter light after the glare law of the CIE at a quarter of its strength in the eye. A probe of one pixel measures how much of the sun stands free of houses and crowns. The exposure closes by 26 % when the sun is in the picture.
- **Rain.** Stones stand out of the water film. Their tilt keeps the mirror image weak on wet asphalt. Only puddles mirror fully. Soil and grass soak the water up.
- **Snow.** It now also covers grass and verges.

## Photo pass

The camera button in the tool bar sends the picture on screen to Google and shows the answer beside the rendered view. Nothing is sent before **Make photo** is pressed. A picture costs about $0.03 to $0.11, depending on the size.

The generated photograph is not part of recordings. `tools/photo112.py` checks two things: edges must stay in place, and no larger patch may change its colour. The second check was added after a bright median had turned into asphalt and a grass corner into pavement while all edges still fitted. It does not find a changed licence plate or a new small object far away. Use frames with `ok: true` and look at them before training.

| Frame | Median shift of edges | Largest changed patch |
|---|---|---|
| Central Boulevard | 0.20 px | 0.05 % of the picture |
| Little America | 0.18 px | 0.5 % |
| Little China | 0.17 px | 0.7 % |
| Little America, rain | 0.62 px | 0.7 % |
| People at a crossing | 0.15 px | 0.2 % |

## Measured

| What | Result | Evidence |
|---|---|---|
| Automatic tests | 591 of 591 pass | [list](../evidence/photo112/tests.txt) |
| Time per picture, 12 places | 34 % less than in 0.111 on average, between 9 and 59 % | [all places](../evidence/photo112/performance.txt) |
| Euro NCAP and US NCAP | 55 of 58 with assistance, the same three open cases as in 0.111 | Run again in the page |
| Pilot in dense traffic, 11 areas, 2 seeds | 76.2 km, 3 light contacts, longest stop in a town 21 s | [runs](../evidence/photo112/pilot.txt) |
| Lidar | Distances and intensities in five scenes like in 0.111 | Compared scan by scan |
| Generated pictures | 158 for textures, about 7.99 USD. Photo passes and tests, about 1.65 USD | [list](notes-112/pictures.md), [prompts](../evidence/photo112/prompts.jsonl) |

Fine contrast at 1, 4 and 16 pixels, against a generated photograph of the same view ([values](../evidence/photo112/contrast.txt)):

| Place | 0.112 | Photograph |
|---|---|---|
| Little Germany | 7.6 / 15.3 / 24.2 | 7.5 / 15.6 / 25.6 |
| Little America | 8.3 / 16.1 / 25.3 | 8.0 / 16.4 / 26.8 |
| Little China | 7.1 / 13.6 / 21.2 | 7.7 / 14.6 / 21.5 |
| Tanit Ring | 5.5 / 10.1 / 15.2 | 4.9 / 8.6 / 14.1 |

The road surface of Little China is still smoother than in the generated photograph (6.5 against 9.6 at one pixel), and that of the race track is rougher (10.3 against 7.1).

## Limits

- **People up close.** Hair of some people is blocky or looks like a cap, the police uniform shows patches, and walking cycles repeat.
- **Houses.** Shop windows are one flat photograph per pane. Roof tiles have no relief at the eaves. The walls of Little China are grey.
- **Vehicles.** A few panels of the scans are faceted (e-tron GT, Astra, F-150, Scania). There is no city bus with a free licence.
- **Driving.** With dense traffic the pilot touched another car lightly in three of 22 drives (Service Area once, Market Crossing twice).
- **Photo pass.** Small things far away can change. It is meant for single pictures, not for moving video.
- **Memory.** The faces and clothes need about 160 MB more.

## Film

The film tells the stories of the 0.110 and 0.111 films again in the new graphics and adds the new features.

16 min 21 s, 122 shots, 60 pictures per second. Master in 1440p: [TaniWorld-0112-film.mp4](../evidence/TaniWorld-0112-film.mp4).

| Time | Chapter | |
|---|---|---|
| 0:00 | TaniWorld 0.112 |  |
| 0:29 | A photographic world | All scenes drawn again |
| 1:58 | Closer to real | New in 0.112 |
| 3:20 | Signals and signs | New in 0.112 |
| 3:41 | Unscripted streets | All scenes drawn again |
| 4:54 | Random drives | All scenes drawn again |
| 5:22 | One world, many situations | All scenes drawn again |
| 6:31 | A second world | All scenes drawn again |
| 8:10 | People and robots | All scenes drawn again |
| 8:51 | Cars and riders | All scenes drawn again |
| 9:44 | Physics | All scenes drawn again |
| 10:25 | Parking | All scenes drawn again |
| 11:08 | Sensors | All scenes drawn again |
| 11:47 | NCAP City | All scenes drawn again |
| 12:37 | Scenario editor | All scenes drawn again |
| 13:12 | Reinforcement learning | All scenes drawn again |
| 14:06 | Data augmentation | All scenes drawn again |
| 14:31 | Working with the simulator | All scenes drawn again |
| 15:00 | Photo pass | New in 0.112 |
| 15:47 | Results |  |

The interface parts were recorded again as well. That found four faults which no test had shown: Replay and RL Lab did not start, red and amber burned together, cars of the floor above hung over the garage, and the pavement was smeared at street corners. All four are repaired, see the traps above.

```
set TANI_MODULES=<folder with playwright-core and three>
node tools/film111-ui.mjs --tree=. --out=<folder>/ui111
node tools/film110-ui.mjs --out=<folder>/ui110 --only=j01,j02,j03,j04
node tools/film112-ui.mjs --tree=. --out=<folder>/ui112      (one paid picture)
node tools/film111.mjs --board=storyboard112 --tree=. --out=<folder>
python tools/film111.py <folder> evidence/TaniWorld-0112-film.mp4
```

Restore 0.111.0 with [source-0.111.0.zip](../evidence/source-0.111.0.zip).

## Deleted after the work

Only temporary data of this work. Everything can be made again from the project or is banked in `evidence/photo112/sources-112.zip` (every file checked by sha256).

| Path | Size | What it was |
|---|---|---|
| `C:/Users/Admin/AppData/Local/Temp/claude/s/977782174111/scratchpad/tree` | 364 MB | Copy of the source for rendering |
| `C:/Users/Admin/AppData/Local/Temp/claude/s/977782174111/scratchpad/tree111` | 379 MB | Unpacked `source-0.111.0.zip` |
| `C:/Users/Admin/AppData/Local/Temp/claude/s/977782174111/scratchpad/venv` | 390 MB | Python packages, can be installed again |
| `C:/Users/Admin/AppData/Local/Temp/claude/s/977782174111/scratchpad/npm` | 62 MB | Node packages, can be installed again |
| `C:/Users/Admin/AppData/Local/Temp/claude/s/977782174111/scratchpad/road, gen, cars, houses` | 32 MB | Logs and test scripts. Prompts are in `evidence/photo112/prompts.jsonl` |
| `C:/Users/Admin/AppData/Local/Temp/claude/s/977782174111/scratchpad/people, signs, gen/*, houses/*` | 2.9 GB | Work folders of the texture work, deleted earlier |
| `Two browser profiles in the Temp folder` | 646 MB | Left over from test browsers of this work, deleted earlier |
| `One program log` | 145 MB | Deleted earlier |

Still there, and no longer needed: `F:/tanitsim112_tmp` (15.4 GB) with the film parts and the uncompressed master. A safety check of Claude Code does not delete folders that lie directly on a drive, so a person has to do it. The three films are in `evidence/`, the 4K photographs in `evidence/photo112/photo-4k/`, all compared by sha256.

## Comparison with other simulators (22 December 2026)

[Overview page](competitors112.html), built from the [report](../reports/TaniWorld%20competitor%20analysis.md) by `tools/competitors112.py`. Notes with sources are in `research_notes/TaniWorld competitor analysis/`; `verified_facts_and_synthesis.md` wins where notes disagree. The simulation code was not changed.

New measuring tools, results in `evidence/competitors112/`:

| Tool | What it measures | Result |
|---|---|---|
| `tools/ncap-grid112.mjs .` | All cells of all NCAP grids with the light runner | 905 cells in about 7 s on one core. Simple car, own brake function |
| `tools/speed112.mjs <folder>` | Full simulation without a picture | 15 to 29 times real time per core, 206 times on 24 threads |
| `tools/repeat-engines112.mjs [portable]` | The same drives in Node, Chrome, Edge, Firefox | Node differs from Chrome in the last digits. With `portable` all are identical |

**Trap: a run in Node is not the same run in Chrome.** Eight functions of `Math` (sin, cos, tan, atan, atan2, exp, log, tanh) give another last digit for 3 to 18 % of the inputs. The own versions in `repeat-engines112.mjs` solve it. They are not in the product yet, because they change every stored reference result. Do this before "run by link" (P4) and the test runner (P5).

Deleted after this work: test browser profiles `%TEMP%/tani-engine-*` (21 MB) and the scratch files of this study (below 20 MB). Everything needed is in the project.
