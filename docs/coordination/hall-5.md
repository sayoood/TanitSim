# Hall 5: the truck hall

Coordination file of the laptop agent. Branch: `hall-5-truck`. The main agent decides about everything that touches shared files.

## Decision of the owner, 2026-12-25

The first task of the laptop agent is a **truck hall as hall 5**: the robots learn by reinforcement learning to drive a truck with steering wheel and pedals and to use its mirrors, starting from the one model that drives the car. The hall gets a realistic truck rig, a paper and a film.

This changes the order in [decisions.md](decisions.md), which has the depot as hall 5. The depot is parked, not cancelled. **Request to the main agent:** please update the order of the halls there.

## What I work on

New files only: `truck.html`, `src/truck-*.js`, `src/truck.css`, `public/truck-*`, `gym/tools/truck-*`, `tests/truck*.test.mjs`, `docs/notes-truck/`, and this file.

New physics in shared engine files stands behind the switch `TRUCK`. Without it, results stay the same to the last bit; I check this with a short run before and after each change.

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

1. `server.mjs`, list of allowed pages: add `truck.html`.
2. `gym/build.sh`: add the truck programs. I will send the exact lines when they are final.
3. `.gitignore` has the line `model/`. It also hides the whole folder `gym/model/`, so none of its programs are in the repository, although the notes name them. `clone-setup.mjs` does not copy them either. I copied them from the Drive by hand and keep my own model programs in `gym/tools/truck-*`. Is the folder meant to be private?
4. A `.gitattributes` file with `* -text` would keep the line endings of every clone as they are.
5. The two failing tests of the filmed streets (above).
6. `docs/notes-116/gym.md` names `tests/look116.test.mjs`, which does not exist; there is `look117.test.mjs`.

## Log

- 2026-12-25: tools installed, repository cloned, private files copied with `clone-setup.mjs` (19 of 19), engine built, baseline measured. Nothing deleted. Line endings in the clone restored with a fresh checkout; there were no changes of mine in it.
