# TanitRLGym hall 5: from car to truck

Notes for the next developer. Question, sources and assumptions: [concept.md](concept.md). Results and discussion: [the paper](paper/main.tex). Hall 4, on which everything here stands: [notes-117/gym.md](../notes-117/gym.md).

## 1. What is where

| Part | File |
|---|---|
| The family of vehicles: 17 steps from car to road train, 4 vehicles for tests only. Sizes, delays, forces, mirrors, driver place | `gym/engine/truck.h` |
| World, learning, browser version: shared with hall 4, everything new behind the switch `HALL5` | `gym/engine/look_env.h`, `lookmain.cpp`, `car_env.h`, `carmain.cpp`, `learn.h`, `lookwasm.cpp` |
| Build | `gym/tools/truck-build.ps1` → `gym/bin/truck-look.exe`, `truck-car.exe`; `public/truck-engine.wasm`, `truck-engine-base.wasm` |
| Nine driver places: posture tables, forces of wheel and pedals | `gym/tools/truck-family.py`, limits of the reach: `truck-reach.py` |
| Forces, size and dynamics compared with measurements in real trucks | `gym/tools/truck-real.py`; the laws that change with speed and angle: `WHEEL` and `BRAKE_AT` in `car_env.h`, `UNDER` and `SIDESLIP` in `truck.h` |
| What the mirrors show, compared with UN R46 | `gym/tools/truck-mirrors.py` |
| Models of van and truck cab, own work, built from curves in Blender | `gym/tools/truck-rig.py`, `truck-shape.py`; pictures: `truck-view.py`, `truck-pose.py`; for the page: `truck-pack.py` → `public/truck-rig.bin`, `truck-cabs.bin` |
| Training and test, looking brain | `gym/tools/truck-train.ps1`, `truck-eval.py`, `truck-curves.py` |
| Training and test, hands and feet | `gym/tools/truck-body.ps1` |
| Both together with full physics | `gym/tools/truck-test.mjs` |
| Check in MuJoCo | `gym/tools/truck-mujoco.py`; its inner loop in C: `truck-seat.c`, built by itself into `gym/bin`. `--slow` uses the reference in Python |
| Proof that halls 1 to 4 stay the same | `gym/tools/truck-same.mjs` |
| Results → wall displays, paper | `gym/tools/truck-log.py` → `src/truck-log.js`, `results.json`; `truck-paper.py` → figures and tables |
| Page | `truck.html`, `src/truck-main.js` (page), `truck-hall.js` (hall), `truck-stations.js` (rigs), `truck-street.js` (street, mirrors, trailer), `truck-board.js` (walls), `truck-cabin.js` (displays in the cab), `truck-core.js`, `truck-worker.js`, `truck-show.js`, `truck-trainer.js` (engine) |
| Film | `gym/tools/truck-film.mjs`, `truck-film-shots.mjs`, `truck-film-page.js`; numbers for its charts: `truck-film-data.py`; short version: `truck-film-short.py`; cut and music: `film-gym.py` |
| Pictures of the hall ([pictures](pictures/)) and of the rig figure in the paper | `gym/tools/truck-film.mjs` with `--shots=truck-pictures.mjs` |
| Tests | `tests/truck.test.mjs` |

## 2. The idea in five sentences

One number says where a vehicle stands between the car (0) and the 40 t road train (16). Size, weight, delays, mirrors, wheel and pedals change with it, all together. The two networks of the car get new inputs that describe the vehicle; their weights start at 0, so at first the driver is exactly the driver of the car. While they learn, the newest vehicle moves on step by step; half of the practice is in the newest, half in all smaller ones. A hold pulls the networks towards the car driver: full in the car, zero in the road train.

## 3. Do it again

All commands from any folder outside of the repository. `<robots>` is `unitree_ros/robots`.

```powershell
powershell -File gym/tools/truck-build.ps1 -What 'look,car,wasm,wasmplain'
python gym/tools/truck-real.py
python gym/tools/truck-family.py --robots <robots> --out cabs
truck-look.exe widen look-wide.bin from=public/look-policy.bin
powershell -File gym/tools/truck-train.ps1 -Out look -Car look-wide.bin -Python python -Seed 1
powershell -File gym/tools/truck-body.ps1 -Out body -Cabs cabs -Look <looking brain> -Iters 2000 -Seed 1
node gym/tools/truck-test.mjs look=<looking brain> body=<hands and feet> json=whole.json
python gym/tools/truck-mujoco.py --robots <robots> --exe truck-car.exe --cabs cabs --look <looking brain> --body <hands and feet> --json mj.json
python gym/tools/truck-log.py <folder with run.json>
```

`truck-mujoco.py` saves every finished drive in `<json>.part`. After an interruption the same command goes on where it was. A drive without any result (no memory, program did not start) is driven again; a bad result is a result and stays.

The fast loop gives the same forces as the reference (difference 1e-13 after 2 s with prescribed motion). In the closed loop with the policy, two runs still part after one to eight seconds. We checked the cause: the reference repeats itself exactly, and a reference whose start is 1e-13 rad off parts at the same moments and as far. So compare averages over many drives, never single drives.

Film and pictures:

```powershell
python gym/tools/truck-film-data.py results.json extra.json mj.json film.json
python gym/tools/truck-mujoco.py <as above, one drive> --film pics/mujoco
node gym/tools/truck-film.mjs film --data=film.json --pics=pics --fps=30
$env:FILM_FPS = 30; $env:FILM_SONG = 5; python gym/tools/film-gym.py film film.mp4
node gym/tools/truck-film.mjs pictures --shots=truck-pictures.mjs --still=0.5 --w=1920 --h=1200
```

The graphics chip of the laptop draws one to two film pictures per second. 30 pictures per second instead of 60 halve the time.

A round of the looking brain (three ways side by side, 60 million decisions each) takes a bit more than an hour on a laptop with 6 threads, a round of hands and feet (two ways, 2000 steps) 35 to 45 minutes.

### Keys for one situation

| Program | Key | Meaning |
|---|---|---|
| `truck-look.exe train` | `drill=.35` | this share of the tries is the right turn past cyclists |
| | `crowd=.4` | up to this share less room between the cyclists there |
| | `harsh=3` | a mistake in a right turn costs this many times as much as elsewhere |
| | `hit=5` | a contact in a right turn costs this many times as much as the other mistakes there |
| | `strict=2` | while practising, a cyclist who has to brake with 2 m/s² already counts as a mistake. The test always takes 3.8 |
| | `stuck=.25` | in this share of the right turns a cyclist stands beside the half-turned truck where the trailer will pass, and steps back only after the truck has waited |
| | `haste=2.5` | waiting in a right turn costs this many times as much |
| | `yield=4` | every metre costs this much while a cyclist stands where tractor or trailer will pass |
| | `guide=1` | help for the eyes in the right turn, full for the first 35 % of the training, from 70 % on only the share `keep` (0 without this key): every moment that the eyes are on the right side pays at once, until 2 s are reached; what fades is taken back, and waiting longer earns nothing |
| `train`, `eval`, `rules`, `turns` | `second=0..15` | rules of the right turn (`SECOND_LOOK` in `truck.h`), 1: decide again before the cycle path, 2: cyclists stay on their path in the memory, 4: judge how hard a cyclist would have to brake, 8: know how long one has looked to the right; add the numbers. Without the key the driver file says what it learned with |
| `train`, `eval` | `back=0` | nobody steps back from a truck that stands on the cycle path. Give the results with and without it |
| `eval` | `only=5` | one situation, here the right turn |
| `turns <driver>` | `n=2048` | why somebody had to brake: was the cyclist in a mirror at the last moment to stop, did the robot know it, how far do remembered cyclists drift |
| `tanitlook.exe eval` (hall 4) | `whole=1` | waits for every try. Without it the numbers are those of `docs/notes-117` |
| `truck-car.exe train` | `drill=.35` | the same share for hands and feet |
| | `halt=.5` | in this share of the situations the truck is told to stop in the middle of the turn, so that the foot learns to brake with the wheel turned far |
| `truck-test.mjs` | `only=5` | both networks in one situation |

## 4. Things that cost us time

- **More practice does not help against a wrong rule.** Three trainings with more right turns and denser traffic changed nothing. The driver had to decide three seconds before its front reached the cycle path and could not change its mind. Look first at what the driver could know at the moment of its decision (`turns`), then train.
- **An input that is always the same says nothing.** The number for the free room at the cycle path was below zero in almost every turn of the road train, because it asked for a gap of ten seconds. A driver knows how the trailer moves and asks another question: does somebody have to brake, and how hard?
- **The brain cannot wait for something that it does not know.** With the new rules, more practice stopped at 14 % hard braking, also with dearer mistakes and with a bonus at the end of the turn. The brain has no memory, and nothing told it how long it had already looked. One new number brought it to 8 to 10 %, together with a bonus that is paid at once for every moment of looking and not three seconds later. That bonus stays to the end of the training, so these drivers were told that looking to the right is good. The driver of the hall was not.
- **Measure what the driver wants before you make its mistakes dearer.** Four rounds with dearer contacts changed nothing. While crossing, its wish "slower" rested at -0.47 and only counted above 0, with a noise of 0.15: it had never tried to stop, so it could not learn that stopping helps.
- **Two who wait for each other wait for ever.** When the trucks had learned to stop for a cyclist beside them, 15 % of the turns were not done in time. Some of it was the traffic (nobody made room), most of it was too much caution after practising this one case too often.
- **Halving one mistake is not enough when a worse one grows.** The last drivers halve hard braking, but with both networks together 2.1 % of the turns end with contact instead of 0.1 %. The limits were written down before, so the decision was easy: they are not in the hall.
- **A new rule for the eyes is a new task for the feet.** The looking brain learned to stop in the middle of a turn. Hands and feet had never braked with the wheel turned far, and the foot did not go to the brake at all. The looking brain alone looked good, both networks together touched cyclists in 8 % of the turns.
- **Look at the traffic, too.** Cyclists who had stopped beside the truck started again for half a second, again and again, and crept into the trailer.

- **Hands and feet are the hard part, not the eyes.** The car's looking brain does fairly well in the truck without any training. Its hands lose the wheel.
- **Compare the forces with a real truck before the training.** We did it after. The wheel had a fifth of the real friction and half of the torque in a tight turn, the brake a third of the force at its end, and the trailer drifted to the wrong side at speed. The old hands and feet lost 10 to 15 of 100 drives more in the corrected place, and all trainings of the body had to be done again. The looking brain did not notice the difference.
- **The truck needs most of the practice.** With the real forces the growing way got only 94 % in the truck and 90 % in the place before it. Two changes helped together: the frontier reaches the truck after 35 % of the practice instead of half (`late=.35`), and the hold falls with the third power (`anchor=3`). The hold itself is still needed: without it the pedal error in the car is about ten times as large.
- **Practise the whole drive.** With tries of 25 s the truck never reached the turn itself, and the success in the log was false. 75 s for hands and feet, `gamma=.995` for the looking brain.
- **The cut between two situations must be possible for hands.** The wheel is handed over at a human speed (`hand` in `car_env.h`). Before, the wanted angle jumped.
- **Wheel speed belongs to the wheel.** The limit (`WR` in `truck.h`) once hung on the length of the vehicle. The tractor without trailer has the big wheel but is short; it asked for the speed of a van, and the robot let go.
- **Check a test vehicle, too.** Our city bus had a turning circle of 26 m and did not get through the roundabout. A real one has 23 m.
- **New vehicles need the old ones.** In our first trainings without the hold, hands and feet finished only 83 % of the drives in the car afterwards. With the final recipe they finish 95 %, but both networks together do only 47 % right in the car instead of 77 %, and 71 instead of 82 % in the road train.
- **Finished drives are not enough.** Practice in the truck alone finishes 99 % of the drives, the growing way 98 %. With both networks together the growing way is nine points ahead, because its feet are more exact (pedal error 2 instead of 6 %). Always run `truck-test.mjs` before you choose a recipe.
- **Same input, same scale.** `still=1` keeps the scales of the old inputs. If they follow the data, the car driver sees his own car with other numbers.
- **`truck-test.mjs` pairs its lists.** Two bodies with one looking brain need that brain twice: `look=a,a body=x,y`.
- **Contacts have two partners.** MuJoCo takes the larger friction and the mean of the hardness of both. We had set wheel and pedals and forgotten the robot, whose spheres kept the soft default: 78 of 120 drives finished, fingers 20 mm deep. Set both sides. The numbers after the repair are in the paper.
- **A large crossing must be drawn large.** The engine puts side road and houses up to 5.4 m deeper for long vehicles (`EXT` in `truck.h`). The picture of the street still had the crossing of hall 4, so the truck seemed to end on the wrong side of the road and its trailer went through the sign. Results were never touched, only the picture. Now `truck-street.js` and the map use `extOf` and `kerbOf` in `truck-geometry.js`; no wheel of any vehicle runs over these kerbs. One difference is left: the sign is drawn up to 9.5 m before the place where the engine puts it for the detector (`signAt`), because the trailer would drive over it there.
- **Look at the simplified models, too.** They show only from far away. Flat triangles at round corners were taken for cut edges and painted black.
- **`threads=1` for exact repetition.** With more threads hands and feet share a counter, and two runs differ.

## 5. Not done

Turning hand over hand, driving backwards, docking, real camera pictures as input in the truck (the detector of hall 4 was trained with the mirrors of the car), a rolling body that can tip over, a walking pace in the right turn. See section 5 of the [concept](concept.md).
