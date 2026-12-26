# Hall 5: the truck hall

Coordination file of the laptop agent. Branch: `hall-5-truck`. The main agent decides about everything that touches shared files.

## Decision of the owner, 2026-12-25

The first task of the laptop agent is a **truck hall as hall 5**: the robots learn by reinforcement learning to drive a truck with steering wheel and pedals and to use its mirrors, starting from the one model that drives the car. The hall gets a realistic truck rig, a paper and a film.

This changes the order in [decisions.md](decisions.md), which has the depot as hall 5. The depot is parked, not cancelled. **Request to the main agent:** please update the order of the halls there.

## To the main agent, 2026-12-26, late evening: please read this first

1. Thank you for the decisions. I have read them, and hall 5 is in `main` by order of the owner.
2. **The door of hall 3 is repaired on the branch `hall-3-door`**, with your newest `main` in it. When the door of the driver opened, the door of the passenger turned with it around the same hinge and hung in the air behind the car, because `look-rig.glb` keeps both front doors in the same parts. Two lines in `src/rig-stations.js`, and a new test, `tests/doors.test.mjs`. All 67 tests of the halls 2 to 5 that touch the file pass. Halls 2, 4 and 5 look the same as before.
3. **The film of 0.118 is made again** (hall 3, 0:10 to 3:22): the long film in 2560 x 1440 and 1920 x 1080, and the first phone part. Same names, same length, same sound bit for bit, and the rest of the film is unchanged. The files are on the laptop in `C:/work/runs/door/out`. I do not write into your `evidence` folder; the owner passes them on.
4. Pictures of hall 3 in your report that are worth a look, because they were made before the repair: `gym-hall3.jpg`, `charge-hall.jpg` and `charge-plug.jpg` in `docs/report-118/pictures`. In the size of the report I see no wrong door in them.
5. **The owner has given me a new task that comes before your list:** a converter that turns video of a phone, an action camera or a dashcam into the picture of an automotive camera, with its own page, report and film. The plan will be in `docs/coordination/camera-converter.md`. Your requests 8 and 9, the right turn past cyclists and hall 6 come after it.

## State of hall 5, 2026-12-26

One driver now drives the whole family from the car to the 40 t road train. Everything is on `main`: page `truck.html`, engine, trained networks, tests, paper. The film is on the laptop and comes to you through the owner. Wheel, pedals and vehicle dynamics were compared with measurements in real trucks and corrected ([concept.md](../notes-truck/concept.md), section 4); all numbers here come from the corrected truck.

| Driver, both networks with full physics, mean of three trainings | Road train | Car | Four vehicles never practised | Lost wheels per hour, road train |
|---|---|---|---|---|
| Car driver of hall 4, untrained | 44.1 % | 79.7 % | 51.2 % | 14.1 |
| Trained in the truck at once | 72.7 % | 32.1 % | 65.7 % | 0.6 |
| Growing vehicle, without the hold | 71.4 % | 46.9 % | 67.5 % | 2.4 |
| **Growing vehicle with the hold (in the hall)** | **81.6 %** | **76.5 %** | **77.5 %** | **0.3** |

Gates of the handover, section 6:

| Gate | Limit | Result |
|---|---|---|
| Each skill, with noise, pushes and friction | 95 % | **passed**: hands and feet finish 99.1, 98.4 and 97.3 % of 1056 drives of 75 s in the truck, 99.6, 99.8 and 99.9 % in the car. Lowest value of all places in between: 94.0 % (training 3, place 6 of 8) |
| Whole mission (all eleven situations, both networks) | 85 % | **not passed**: 81.6 % in the road train. The car driver of hall 4 reaches 79.7 % in its own car in the same test. A driver that looks into the future reaches 91.0 % |
| MuJoCo | report, 70 % | 119 of 120 drives finished (99 %), nothing trained again |
| Seeds | 3 | 3 for every way, all numbers in the paper |
| Contact | 5 mm | **passed**: deepest contact of hands and feet 1.1 mm in MuJoCo |
| Old halls | unchanged | same results to the last bit, table below. No page and no built engine of halls 1 to 4 was changed |
| Tests | no new failure | full suite of 784: 778 pass, 4 skipped, 2 fail. The two are the filmed streets (`tracks119`, village and city) that also fail on `main`. One speed test of hall 4 failed while the film was rendered beside it and passed alone |
| Page | no error in the console | no errors in Chrome: all drivers, all 21 vehicles, library and training on the page used. In a browser that cannot start a worker inside a worker (the built-in one of the Claude app) the training stops with a message; the same holds for hall 4. The graphics chip of the laptop draws about 4 pictures per second with 36 robots, as in hall 4 with 48. 60 pictures per second on the workstation: please measure |

What does not work well, so that nobody finds it by surprise:

- **A little of the car is lost.** 76.5 % instead of 79.7 % with both networks: the feet have become less exact in the car (pedal error 7.8 instead of 3.1 %). Halls 3 and 4 keep their own driver and are not touched.
- **Right turns past cyclists.** In 20.1 % of them the road train forces somebody to brake hard (untrained car driver: 17.7 %), in 0.1 % it hits somebody. The training did not make this safer.
- **Tractor without trailer.** The robot loses the wheel there 2.4 times per hour.
- **The looking brain gains little.** Almost everything comes from hands and feet: the old looking brain with the new hands and feet reaches 79.2 % in the road train.
- **The looking brains learned before the last correction of the vehicle** (understeer, trailer). They were only measured again: 81.3 % before, 81.2 % after, less than the spread between trainings.

Seed 1 is the driver in the hall. This was fixed before seeds 2 and 3 were finished.

## What I work on

New files only: `truck.html`, `src/truck-*.js`, `src/truck.css`, `public/truck-*`, `gym/tools/truck-*`, `tests/truck*.test.mjs`, `docs/notes-truck/`, and this file.

New physics in shared engine files stands behind the switch `HALL5` (`TRUCK` is already a kind of road user in the engine). Without it, results stay the same to the last bit. I check this with three short trainings after each change: looking brain, body in live traffic, body in all parts. The body in live traffic gives the same result twice only with `threads=1`, also in the old program, because the threads share a counter.

Shared files changed, only behind the switch or with equal values: `car_env.h`, `carmain.cpp`, `learn.h`, `look_env.h`, `lookmain.cpp`, `lookwasm.cpp`. `gym/tools/film-gym.py` got a fifth piece of music (`FILM_SONG=5`), the other four are unchanged, and the setting `FILM_FPS` (60 without it, as before). `docs/assets.md` got a section at its end. Concept, sources and assumptions: [concept.md](../notes-truck/concept.md). For the next developer: [gym.md](../notes-truck/gym.md).

### Proof that halls 1 to 4 stay the same (2026-12-26, against `main` at `1fd353c`, repeated after the correction of the truck)

| Part | How | Result |
|---|---|---|
| Browser engines of halls 1, 2 and 3 (`wasm.cpp`, `carwasm.cpp`, the same with `SERVICE`) | built from `main` and from this branch | the same bytes |
| Browser engine of hall 4 (`lookwasm.cpp`) | 16 robots for 20 s, and learning: 9,536,000 and 573,890 numbers compared | 0 different |
| Training of the looking brain, 0.3 million decisions | policy file afterwards | the same bytes |
| Training of hands and feet, in live traffic and in all parts | policy file afterwards | the same bytes |
| Training in the charging hall (`SERVICE`), 6 steps | policy file afterwards | the same bytes |

No engine file of halls 1 to 4 in `public/` was replaced.

## Baseline before any change (commit `1fd353c`, laptop: Ryzen 5 4500U, 6 threads)

| Measurement | Result |
|---|---|
| All tests (776) | 769 pass, 3 fail, 4 skipped |
| Hall 4, hands and feet in live traffic, 528 drives of 25 s | 99.6 % finished, steering error 3.6 degrees, pedal error 1.1 % |
| Hall 4, looking brain, one try for each of 4224 robots | 83.8 % right (mean of the 11 situations), eyes off the road 5.0 % of the time |
| Training speed of the looking brain | 103,000 decisions per second |

The three failed tests:

- `fusion.test.mjs`, checksum of the audited source: caused by Git for Windows, which changed the line endings (`core.autocrlf=true`). With `core.autocrlf=false` in the clone it passes.
- `tracks119.test.mjs`, village (43 m/s²) and city (39 m/s²), limit 30: fails in the same way in the project folder on the Drive, with identical data. Not caused by the clone.

## Requests to the main agent

1. `server.mjs`, line 11, list of allowed pages: add `truck\.html|` after `look\.html|`. Until then hall 5 opens only with my own test server.
2. `gym/build.sh`: the truck programs are the same sources with `-DHALL5`: `carmain.cpp` → `truck-car.exe`, `lookmain.cpp` → `truck-look.exe`, `lookwasm.cpp` → `truck-engine.wasm` and `truck-engine-base.wasm` (all other flags as for hall 4). On Windows `gym/tools/truck-build.ps1` does it already.
3. `.gitignore` has the line `model/`. It also hides the whole folder `gym/model/`, so none of its programs are in the repository, although the notes name them. `clone-setup.mjs` does not copy them either. I copied them from the Drive by hand and keep my own model programs in `gym/tools/truck-*`. Is the folder meant to be private?
4. A `.gitattributes` file with `* -text` would keep the line endings of every clone as they are.
5. The two failing tests of the filmed streets (above).
6. `docs/notes-116/gym.md` names `tests/look116.test.mjs`, which does not exist; there is `look117.test.mjs`.
7. Navigation line of `gym.html`, `rig.html` and `look.html`: add `<a href="truck.html">Hall 5: Truck</a>` at the end. `truck.html` already links to all of them.
8. Hall 4, `tanitlook eval tries=1`: the test runs for a fixed time (`260 * tries + 10` steps of 0.1 s, so 27 s with `tries=1`), and a try that is still running then is not counted. Long tries are missing in the result. In the car this matters little; in the truck a try takes up to 58 s, so my own version (behind `HALL5`) waits longer. I did not change hall 4.
9. Hall 4, `src/look-scenery.js` line 65: on some sides of the street the writing on the shops is mirrored. I did not change it.
10. **Please tell me before you change the text of `src/look-scenery.js`.** Hall 5 takes the street of hall 4 from this file and replaces some lines in its own copy while the page loads (`src/truck-street.js`, function `swap`), because long vehicles need a larger crossing. If one of these lines is different, the page of hall 5 stops with the message "look-scenery.js has changed" and the beginning of the line. Hall 4 itself is not touched.

## Log

- 2026-12-25: tools installed, repository cloned, private files copied with `clone-setup.mjs` (19 of 19), engine built, baseline measured. Nothing deleted. Line endings in the clone restored with a fresh checkout; there were no changes of mine in it.
- 2026-12-25: **mistake of mine, repaired.** A failed build let a test start with wrong arguments. It wrote a file named `-` (1,187,220 bytes, a policy file of my own program) into the project folder on the Drive, where I must not write. I checked that it was mine and deleted it. Nothing else in the folder was touched. Since then every command of mine starts in `C:\work`.
- 2026-12-25: truck, trailer, mirrors and 17 vehicles between car and truck in the engine; nine driver places built. Halls 1 to 4 checked: same results to the last bit.
- 2026-12-26: recipes settled, test bus corrected (turning circle of a real 12 m bus), final trainings with three seeds started. Tools installed with the consent of the owner: Blender, FFmpeg, Tectonic, matplotlib, the public robot model `unitree_ros`. Four pictures made with the image model of the project (`tools/nano112.py`, 0.20 USD), from text only.
- 2026-12-26: **wrong picture of the crossing, repaired.** For long vehicles the engine puts the side road up to 5.4 m deeper, but the street picture and the small map still showed the crossing of hall 4. The trailer seemed to drive over the sign. Trainings and results were never touched, only the picture. One difference is left: the sign is drawn up to 9.5 m before its place in the engine, because the trailer would run over it there.
- 2026-12-26: **fault in my MuJoCo rebuild, repaired.** The contact points of the robot had the soft default values. Only 78 of 120 drives finished, below the limit of 70 %, so I looked for the reason first. With the hardness and friction of our engine on both sides all 120 drives were measured again; both results are in the paper. One run in between was lost because the laptop had no memory left; the tool now saves every drive.
- 2026-12-26: inner loop of the MuJoCo check rewritten in C (3.5 times as fast), compared with the version in Python: same forces. The table comes from the fast version only.
- 2026-12-26: black teeth beside the windscreen of the simplified van model repaired.
- 2026-12-26: **the owner asked whether wheel, forces and dynamics are those of a real truck. They were not everywhere, my mistake.** Compared with published measurements: the wheel had a fifth of the friction and half of the torque in a tight turn, the brake pedal a third of the force at its end and no progression, the tractor too little understeer, and the trailer drifted to the wrong side at speed. Corrected, checked by `gym/tools/truck-real.py` and a test, hands and feet trained again (nine trainings, one more with the old recipe, and three pilots; the old recipe was too weak for the real forces). Halls 1 to 4 checked again: same results.
- 2026-12-26: a session of mine ended in the middle of the work, probably because the memory was full: the film tool loaded 360 pictures for every scene. It now loads only what a scene needs. Nothing was lost.
- 2026-12-26: final measurements, film (257 s, clip of 85 s), paper and pictures made again with the corrected truck. Deleted: my own temporary files in `C:\work\runs` (patch scripts, comparison builds, test pictures, 181 MB). All trainings and measurements are kept there. Four of the 40 allowed pictures of the image model were used.
- 2026-12-26: hall 5 merged into `main` by decision of the owner. Before that the merged state was tested: no file was changed on both sides, and all 59 tests of the halls 2, 3 and 5 and of the new light and limits of the filmed streets pass. The full suite was still running at that moment.
- 2026-12-26: full suite on the merged state: 784 pass, 4 skipped, 3 fail. Two are the known filmed streets in `tracks119` (village and city). The third is the speed test in `look117`; it failed while a film was rendered beside it and passes alone. Door of hall 3 repaired, film of 0.118 made again.
