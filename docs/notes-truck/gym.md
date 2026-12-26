# TanitRLGym hall 5: from car to truck

Notes for the next developer. Question, sources and assumptions: [concept.md](concept.md). Results and discussion: [the paper](paper/main.tex). Hall 4, on which everything here stands: [notes-117/gym.md](../notes-117/gym.md).

## 1. What is where

| Part | File |
|---|---|
| The family of vehicles: 17 steps from car to road train, 4 vehicles for tests only. Sizes, delays, forces, mirrors, driver place | `gym/engine/truck.h` |
| World, learning, browser version: shared with hall 4, everything new behind the switch `HALL5` | `gym/engine/look_env.h`, `lookmain.cpp`, `car_env.h`, `carmain.cpp`, `learn.h`, `lookwasm.cpp` |
| Build | `gym/tools/truck-build.ps1` → `gym/bin/truck-look.exe`, `truck-car.exe`; `public/truck-engine.wasm`, `truck-engine-base.wasm` |
| Nine driver places: posture tables, forces of wheel and pedals | `gym/tools/truck-family.py`, limits of the reach: `truck-reach.py` |
| What the mirrors show, compared with UN R46 | `gym/tools/truck-mirrors.py` |
| Models of van and truck cab, own work, built from curves in Blender | `gym/tools/truck-rig.py`, `truck-shape.py`; pictures: `truck-view.py`, `truck-pose.py`; for the page: `truck-pack.py` → `public/truck-rig.bin`, `truck-cabs.bin` |
| Training and test, looking brain | `gym/tools/truck-train.ps1`, `truck-eval.py`, `truck-curves.py` |
| Training and test, hands and feet | `gym/tools/truck-body.ps1` |
| Both together with full physics | `gym/tools/truck-test.mjs` |
| Check in MuJoCo | `gym/tools/truck-mujoco.py` |
| Proof that halls 1 to 4 stay the same | `gym/tools/truck-same.mjs` |
| Results → wall displays, paper | `gym/tools/truck-log.py` → `src/truck-log.js`, `results.json`; `truck-paper.py` → figures and tables |
| Page | `truck.html`, `src/truck-main.js` (page), `truck-hall.js` (hall), `truck-stations.js` (rigs), `truck-street.js` (street, mirrors, trailer), `truck-board.js` (walls), `truck-cabin.js` (displays in the cab), `truck-core.js`, `truck-worker.js`, `truck-show.js`, `truck-trainer.js` (engine) |
| Film | `gym/tools/truck-film.mjs`, `truck-film-shots.mjs`, `truck-film-page.js`; cut and music: `film-gym.py` |
| Tests | `tests/truck.test.mjs` |

## 2. The idea in five sentences

One number says where a vehicle stands between the car (0) and the 40 t road train (16). Size, weight, delays, mirrors, wheel and pedals change with it, all together. The two networks of the car get new inputs that describe the vehicle; their weights start at 0, so at first the driver is exactly the driver of the car. While they learn, the newest vehicle moves on step by step; half of the practice is in the newest, half in all smaller ones. A hold pulls the networks towards the car driver: full in the car, zero in the road train.

## 3. Do it again

All commands from any folder outside of the repository. `<robots>` is `unitree_ros/robots`.

```powershell
powershell -File gym/tools/truck-build.ps1 -What 'look,car,wasm,wasmplain'
python gym/tools/truck-family.py --robots <robots> --out cabs
truck-look.exe widen look-wide.bin from=public/look-policy.bin
powershell -File gym/tools/truck-train.ps1 -Out look -Car look-wide.bin -Python python -Seed 1
powershell -File gym/tools/truck-body.ps1 -Out body -Cabs cabs -Look <looking brain> -Iters 2000 -Seed 1
node gym/tools/truck-test.mjs look=<looking brain> body=<hands and feet> json=whole.json
python gym/tools/truck-mujoco.py --robots <robots> --exe truck-car.exe --cabs cabs --look <looking brain> --body <hands and feet> --json mj.json
python gym/tools/truck-log.py <folder with run.json>
```

A round of the looking brain (three ways side by side, 60 million decisions each) takes a bit more than an hour on a laptop with 6 threads, a round of hands and feet (two ways, 2000 steps) about 30.

## 4. Things that cost us time

- **Hands and feet are the hard part, not the eyes.** The car's looking brain does fairly well in the truck without any training. Its hands lose the wheel.
- **Practise the whole drive.** With tries of 25 s the truck never reached the turn itself, and the success in the log was false. 75 s for hands and feet, `gamma=.995` for the looking brain.
- **The cut between two situations must be possible for hands.** The wheel is handed over at a human speed (`hand` in `car_env.h`). Before, the wanted angle jumped.
- **Wheel speed belongs to the wheel.** The limit (`WR` in `truck.h`) once hung on the length of the vehicle. The tractor without trailer has the big wheel but is short; it asked for the speed of a van, and the robot let go.
- **Check a test vehicle, too.** Our city bus had a turning circle of 26 m and did not get through the roundabout. A real one has 23 m.
- **New vehicles need the old ones.** In our first trainings without the hold, hands and feet finished only 83 % of the drives in the car afterwards. With the final recipe they finish them, but both networks together do only 60 % right in the car instead of 80 %.
- **Same input, same scale.** `still=1` keeps the scales of the old inputs. If they follow the data, the car driver sees his own car with other numbers.
- **`truck-test.mjs` pairs its lists.** Two bodies with one looking brain need that brain twice: `look=a,a body=x,y`.
- **`threads=1` for exact repetition.** With more threads hands and feet share a counter, and two runs differ.

## 5. Not done

Turning hand over hand, driving backwards, docking, real camera pictures as input in the truck (the detector of hall 4 was trained with the mirrors of the car), a rolling body that can tip over, a walking pace in the right turn. See section 5 of the [concept](concept.md).
