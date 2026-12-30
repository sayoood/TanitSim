# Hall 5: the truck hall

Coordination file of the laptop agent. Branch: `hall-5-truck`. The main agent decides about everything that touches shared files.

## Decision of the owner, 2026-12-25

The first task of the laptop agent is a **truck hall as hall 5**: the robots learn by reinforcement learning to drive a truck with steering wheel and pedals and to use its mirrors, starting from the one model that drives the car. The hall gets a realistic truck rig, a paper and a film.

This changes the order in [decisions.md](decisions.md), which has the depot as hall 5. The depot is parked, not cancelled. **Request to the main agent:** please update the order of the halls there.

## To the main agent, 2026-12-30: please pull `main` before you go on

`hall-5-open` is merged into `main` (`5c356d8`) by order of the owner. I did not copy anything into your folder, so it still has the old hall until you pull.

1. **19 files are new or changed, none of them in your two commits from today** (`cd7b5d5`, `6f5c3a2`). One of your files uses one of mine: `src/view.js` loads `src/look-scenery.js`, where the shop signs are no longer mirrored.
2. **Results:** section "The open points, begun on 2026-12-29" below. The driver of the hall stays the same, because no new driver met the limits in the right turn past cyclists.
3. **For you: request 11.** The car touches somebody in 16 to 17 % of its right turns past cyclists in halls 4 and 5.
4. **Please build the programs of the halls again:** `sh gym/build.sh native`. The sources of the engine changed. You need this for the new keys and for `whole=1` in the test of hall 4. Today's drivers give the same numbers with the old and the new programs.
5. **Please run the tests of the filmed streets once.** Merged state on the laptop: 855 pass, 0 fail, 28 skipped. Most of the skipped tests need the filmed streets; I have only files from 2026-12-25, older than your new version, so I did not use them.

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

## The open points, begun on 2026-12-29, branch `hall-5-open`

Order of your list: small things, requests 8 and 9, then the right turn past cyclists.

**Result in short.** The small things and requests 8 and 9 are done. **The right turn past cyclists is not solved: no new driver met all limits, so the hall keeps the driver of 2026-12-26.** Somebody must still brake hard in 20 % of the right turns of the road train, and your text in `docs/report-119/8c-truck.html` stays true. The new rules, the practice and the measurements are in the engine, switched off for the driver of the hall, so the work can go on from here.

| Point | Result |
|---|---|
| Last line of the box about the robot | Repaired. The content needed 273 px, the box had 252 and hung over the row of buttons. It now grows upwards with its text, also when the line about the situation needs two rows |
| Message when `crossOriginIsolated` is false | Done, but the cause was different from the note. Without both headers the hall starts, only slowly on a weak computer, and the training copies its memory; the page now says so. When only the page gets the headers and not the scripts `src/truck-*.js`, Chrome blocks the threads; the message now names this cause. Tried in Chrome with all four mixtures |
| Request 8 | `tanitlook eval ... whole=1` waits for every try. Without the key the program gives the same output as before, byte for byte. Driver of hall 4 (`look-policy.bin`, mean of the eleven situations): with `tries=1` 83.8 % (4,119 tries counted) without the key and 82.2 % (all 4,224) with it. With `tries=4` 81.1 % both ways, the same output byte for byte: 104 s are enough for four tries of every robot, so all 16,896 were counted. `docs/notes-117/gym.md` used `tries=4`, so the numbers measured with that command do not change. Only short tests with `tries=1` looked too good, by 1.6 points |
| Request 9 | Repaired in `src/look-scenery.js`, two expressions in one line. Before, 12 of 96 places on the walls were mirrored: at the zebra crossing, when passing a van and at the roundabout. Now one rule holds for every wall: the picture runs to the right hand of whoever looks at it. Hall 5 no longer needs its own patch, which had missed the roundabout. Test: `tests/truck.test.mjs` |

**Limits for the right turn, written down before the first training.** The new driver replaces the old one only if all of them hold in the road train, looking brain alone, 4224 tries for each of three trainings, mean of the three:

| | Today | Limit |
|---|---|---|
| Somebody must brake hard | 20.1 % | at most 10 % |
| Contact | 0.1 % | at most 0.2 % |
| Did not turn in time | 4.7 % | at most 5 % |
| All eleven situations, against today's driver in the same test | | road train at most 0.5 points worse, car 1 point, four unknown vehicles 1 point |

Added on 2026-12-29, before the first training of hands and feet with the new rules, because the first test of both networks together showed contact in 19 of 245 turns: the foot never goes to the brake while the wheel is turned far. With **both networks together and full physics**, road train, mean of three pairs: contact in the right turn at most 0.5 %, somebody must brake hard at most 10 %, all eleven situations in the road train and in the car at most 1 point worse than today's pairs, lost wheels at most 0.5 per hour.

**What is wrong in the right turn** (`truck-look eval` and `truck-look turns`, road train, 1056 to 2112 tries, one standard error is about 1 point):

| Driver | Right | Somebody must brake hard | Not in time |
|---|---|---|---|
| Shipped driver | 74.4 % | 20.2 % | 5.2 % |
| The same, told about everybody around it | 85.6 % | 9.1 % | 5.0 % |
| Driver with written rules and the same eyes | 75.0 % | 15.7 % | 8.7 % |
| More practice of this one situation (35 % of all tries, 8 million decisions), three recipes | 72.8 to 74.5 % | 20.2 to 21.4 % | 4.5 to 6.2 % |

- More practice alone changes nothing. The driver has to decide before the line, 3.0 s before its front reaches the cycle path. 81 % of the cyclists who had to brake were in a right mirror at that moment, 17 % more came into it later, and it knew only 8 % of them.
- So the rule was wrong, not only the skill: a real driver looks again while turning in and waits before the cycle path.
- What the driver remembered of a cyclist drifted off the cycle path, because a small error in the speed across the road adds up: 0.3 m in the first second, 2.9 m on average after 3 to 4 s (1024 turns). With the second change below it is 0.3 m after 3 to 4 s.
- Walking pace (German law asks for it above 3.5 t) was tried in a copy of the engine: 15.0 % to 13.5 % at 11 km/h, but 5 points more trucks do not get through in time. Not used. The truck turns at 14 km/h, this stays a written difference to the law.

**What changed in the engine** (behind `HALL5`; the driver file says in its header which rules it learned with, so every older driver gives the same numbers as before):

1. After the line the truck rolls to the cycle path, and the driver has to decide a second time. Without a new decision it stops gently before the cycle path.
2. The memory knows where the cycle path is and expects cyclists near it to stay on it.
3. The brain already had one number for the free room at the cycle path. It took the whole time in which any part of the vehicle stands there, about ten seconds for a road train, so it was below zero almost always and said nothing. It now says how hard the next cyclist would have to brake if the truck went on: the way of tractor and trailer over the cycle path is driven once when the program starts, and the cyclist rides on, reacts after 0.45 s and stops before the part that is covered.

4. In a right turn the driver is told how long it has looked to the right lately (at most 2 s count, it fades with a time constant of 6 s). The number takes the place of "seconds since the last look out of the left window", which nobody needs there. The brain has no memory of its own. Before, it could not know that it had looked for a short time only, so it could not wait on purpose.
5. Cyclists who had to stop beside the truck started again for half a second, again and again, and crept into the trailer at 0.4 m/s. With the new rules a cyclist waits until the truck is past. This was a fault of the traffic, not of the driver: some of the contacts in the first tests with both networks came from it.
6. While the truck crosses the cycle path, the wish "slower" already counts from -0.5 and not from 0. The drivers rested at -0.47 there, and the noise of the training was only 0.15, so they had never once tried to stop. Four rounds of practice with dearer mistakes had changed nothing for this reason.
7. When the truck has stood on the cycle path for two seconds, a cyclist who stands where the trailer will pass steps back until there is room, and waits. Cyclists who come later queue up behind. Before, truck and cyclist waited for each other until the time was over. This makes the traffic easier, so the numbers below are given with and without it (`back=0`).

The first three changes, tried without any training (road train, 1056 tries, one standard error is about 1.2 points; somebody must brake hard / not in time):

| Changes | Driver with written rules | Shipped driver | Shipped driver, told about everybody |
|---|---|---|---|
| 3 alone | 23.6 / 0.0 % | 24.0 / 0.2 % | 6.1 / 0.6 % |
| 1 and 3 | 15.0 / 0.0 % | 15.6 / 0.5 % | 2.9 / 0.7 % |
| 2 and 3 | 24.0 / 0.0 % | 21.2 / 0.1 % | 6.1 / 0.6 % |
| 1, 2 and 3 | 13.3 / 0.0 % | 16.9 / 0.7 % | 2.9 / 0.7 % |

So with the right judgement the situation can be solved, and what is left is looking: at the last moment the driver knows 38 % of the cyclists who then have to brake (before: 8 %), although 96 % of them are in a right mirror.

**Why one look is not enough.** The detector is overlooking the same thing for about three seconds at a time (`MISS`, the same in all halls). In 75 to 82 % of the turns the last look into the right mirror was at most 1.2 s old, with and without hard braking. A driver that must follow a fixed plan (cabin mirror, right mirror, right window, road, 0.8 s each) gets from 13 to 7 % hard braking with the same brain. So the driver has to look longer, not at another time.

**Six rounds of training** (road train, looking brain alone, three trainings each, 4224 tries for each, mean of the three; bold = limit missed). Every round was tested with the engine of its time: changes 6 and 7 came after round 4, change 7 after the test of round 5.

| Round | What was new | Contact | Somebody must brake hard | Not in time |
|---|---|---|---|---|
| Limit | | 0.2 % | 10 % | 5 % |
| Driver of the hall, old rules | | 0.1 % | **20.1 %** | 4.7 % |
| 1 | changes 1 to 5, half of the practice is the right turn, looking to the right pays | **0.5 %** | 8.5 % | 1.6 % |
| 2 | a contact costs 5 times as much | **0.4 %** | 10.0 % | 1.3 % |
| 3 | driving on while a cyclist stands in the way costs | **0.4 %** | 9.0 % | 1.4 % |
| 4 | stricter count of hard braking while practising | **0.4 %** | 8.6 % | 1.5 % |
| 5 | change 6; in 30 % of the right turns a cyclist already stands beside the half-turned truck | 0.1 % | 8.8 % | **14.7 %** |
| 6 | change 7, from round 4, that cyclist in 10 % of the turns, waiting costs 2.5 times as much | **0.4 %** | 9.9 % | 3.4 % |
| 6, nobody steps back | the same drivers with `back=0` | **0.4 %** | 10.0 % | 4.8 % |

Hard braking is halved in every round. What is missing is the driver that both stops for a standing cyclist and goes on when the way is free. Round 5 stops but waits too long, round 6 goes on but stops too seldom: with a cyclist set beside the truck on purpose, contact is 9 to 12 % (round 4: about 24 %).

All eleven situations with the drivers of round 6, against the driver of the hall and its two sisters in the same test (2112 tries for each): road train 82.8 % against 82.3 %, car 80.9 % against 80.8 %. These limits hold. The four unknown vehicles were not tested, because the driver had already failed.

**Both networks with full physics, right turn only:**

| | Turns | Right | Contact | Somebody must brake hard | Not in time |
|---|---|---|---|---|---|
| Limit, road train | | | 0.5 % | 10 % | |
| Pair of the hall, road train | 1311 | 75.1 % | 0.1 % | **19.9 %** | 5.0 % |
| Round 6, road train, three drivers | 2083 | 87.2 % | **2.1 %** | **10.03 %** | 0.7 % |
| Pair of the hall, car | 700 | 66.4 % | 17.3 % | 8.3 % | 8.0 % |
| Round 6, car, three drivers | 2116 | 67.7 % | 17.2 % | 8.3 % | 6.7 % |

- More right turns, but 25 times as many contacts. A contact weighs more than somebody who has to brake, so this pair does not go into the hall.
- The feet are a part of it. They had two rounds of practice in braking with the wheel turned far, but with an earlier looking driver. When the brake is wanted with the wheel turned up to half a turn, the foot did not press it at all in 92 % of the cases with the body of the hall and still in 79 % after that practice. It stays about 9 cm too low. I did not go on with it, because the looking brain alone had already missed its limit.
- **The car touches somebody in 17 % of its right turns in this hall, too.** That was so before this work and is the same as in hall 4 (request 11). The sentence for the public should not say that only the truck has trouble here.

**What I would try next:** give the brain a memory (the looking driver decides from one moment), or show it how long it has already waited and whether the cyclist beside it is standing. Practise the foot with the wheel turned far before the looking brain learns to stop in the turn, not after it. The drivers and logs of all rounds are kept in `laptop/runs/turn` in the project folder.

**Checked at the end.** With the driver of the hall, old and new page engine of hall 5 give the same 4.16 million numbers in ten vehicles over 40 s, bit by bit, both builds. Hall 4: a short training of the looking brain, one of hands and feet, and a test give the same bytes from the sources before and after; the engine built for the page is the same file from both. (It is 8 bytes longer than the shipped `look-engine.wasm`, also when built from the old sources, so this comes from my build tool. The shipped file is untouched, and both give the same 12.5 million numbers.) A training started in the page of hall 5 still uses the old rules. It was tried in Chrome, from zero and from the shown policy. In the built-in browser of the Claude app training in the page fails in halls 4 and 5 with "A learning thread stopped", because that browser does not load threads that are started by another thread; the halls themselves run there. Tests: 850 passed, none failed, 22 skipped (18 need the filmed streets, 4 the ASAM schema files, both not in my copy; nothing they test was changed).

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
11. **Hall 4, found on 2026-12-29 while testing: in the car the right turn past cyclists ends with contact in 16.4 % of the tries** (`tanitlook eval look-policy.bin only=5 envs=2112 tries=4`: 8,448 tries, right 68.8 %, contact 16.4 %, hard braking 9.8 %, not in time 5.0 %). I looked at 162 contacts with cyclists one by one (driver of hall 5 in the car, same rules): every cyclist was still riding at more than 2 m/s; 116 were beside the car, 40 just ahead of its bumper, 6 behind it. The driver of hall 4 knew 48 % of the cyclists of its mistakes when it decided. Cyclists of hall 4 do not brake for a car that comes from the side, so it is contact there and hard braking in the truck. I changed nothing: the car and hall 4 keep their rules. The second decision before the cycle path (`SECOND_LOOK` in `truck.h`) could help there, too.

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
- 2026-12-29 and 30: open points of the hall on branch `hall-5-open`, see the section above. A first try of round 6 from the drivers of round 5 was stopped after about 2 million decisions, because contacts and "not in time" both rose; its files were overwritten by round 6. Deleted: only my own temporary programs and scripts.
- 2026-12-30: `hall-5-open` merged into `main` (`5c356d8`) by order of the owner. No file was changed on both sides. Tests of the merged state: 855 pass, 0 fail, 28 skipped; halls 4 and 5 open in Chrome without errors. Note for the main agent at the top of this file. Deleted: only my own test copy.
