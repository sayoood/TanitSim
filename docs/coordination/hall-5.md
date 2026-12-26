# Hall 5: the truck hall

Coordination file of the laptop agent. Branch: `hall-5-truck`. The main agent decides about everything that touches shared files.

## Decision of the owner, 2026-12-25

The first task of the laptop agent is a **truck hall as hall 5**: the robots learn by reinforcement learning to drive a truck with steering wheel and pedals and to use its mirrors, starting from the one model that drives the car. The hall gets a realistic truck rig, a paper and a film.

This changes the order in [decisions.md](decisions.md), which has the depot as hall 5. The depot is parked, not cancelled. **Request to the main agent:** please update the order of the halls there.

## What I work on

New files only: `truck.html`, `src/truck-*.js`, `src/truck.css`, `public/truck-*`, `gym/tools/truck-*`, `tests/truck*.test.mjs`, `docs/notes-truck/`, and this file.

New physics in shared engine files stands behind the switch `HALL5` (`TRUCK` is already a kind of road user in the engine). Without it, results stay the same to the last bit. I check this with three short trainings after each change: looking brain, body in live traffic, body in all parts. The body in live traffic gives the same result twice only with `threads=1`, also in the old program, because the threads share a counter.

Shared files changed, only behind the switch or with equal values: `car_env.h`, `carmain.cpp`, `learn.h`, `look_env.h`, `lookmain.cpp`, `lookwasm.cpp`. Concept, sources and assumptions: [concept.md](../notes-truck/concept.md). For the next developer: [gym.md](../notes-truck/gym.md).

### Proof that halls 1 to 4 stay the same (2026-12-26, against `main` at `1fd353c`)

| Part | How | Result |
|---|---|---|
| Browser engines of halls 1, 2 and 3 (`wasm.cpp`, `carwasm.cpp`, the same with `SERVICE`) | built from `main` and from this branch | the same bytes |
| Browser engine of hall 4 (`lookwasm.cpp`) | 16 robots for 20 s, and learning: 9,536,000 and 573,890 numbers compared | 0 different |
| Training of the looking brain, 0.6 million decisions | policy file afterwards | the same bytes |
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

## Log

- 2026-12-25: tools installed, repository cloned, private files copied with `clone-setup.mjs` (19 of 19), engine built, baseline measured. Nothing deleted. Line endings in the clone restored with a fresh checkout; there were no changes of mine in it.
- 2026-12-25: **mistake of mine, repaired.** A failed build let a test start with wrong arguments. It wrote a file named `-` (1,187,220 bytes, a policy file of my own program) into the project folder on the Drive, where I must not write. I checked that it was mine and deleted it. Nothing else in the folder was touched. Since then every command of mine starts in `C:\work`.
- 2026-12-25: truck, trailer, mirrors and 17 vehicles between car and truck in the engine; nine driver places built. Halls 1 to 4 checked: same results to the last bit.
- 2026-12-26: recipes settled, test bus corrected (turning circle of a real 12 m bus), final trainings with three seeds started. Tools installed with the consent of the owner: Blender, FFmpeg, Tectonic, matplotlib, the public robot model `unitree_ros`. Four pictures made with the image model of the project (`tools/nano112.py`, 0.20 USD), from text only.
