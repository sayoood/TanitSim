# Two new robot halls, a library of models, and the technical report

[Watch the film](../evidence/TaniWorld-0114-halls-film-1080p.mp4) · [Technical report (PDF)](../reports/TanitSim%20technical%20report.pdf) · [Halls 2 and 3](notes-115/gym.md) · [Tests](../evidence/gym114/tests.txt)

> **Corrected in build 0.115.0:** in this build the right hand was not on the steering wheel, and the robots swayed when they got out. The numbers below are correct, but they did not show it. See [iteration-115.md](iteration-115.md).

**Build 0.114.0 adds two halls to TanitRLGym.** In hall 2, Unitree G1 robots learn to open a car door, sit down, close the door and get out again. In hall 3, one single network gets in, drives and gets out. A library holds all trained models, methods and checkpoints. A technical report explains the whole simulator.

## What was asked and what was done

| Request | Result | Notes |
|---|---|---|
| Hall in which robots learn to open a door, sit down, close it, and to leave | Hall 2 with 4 to 240 robots. After 30 minutes of training from zero, 99.2 % get in and 97.2 % get out without help | [gym.md](notes-115/gym.md) |
| Representative rig with one door, parts of the chassis and a seat, own place for each robot | Slice of the car with working latch, seal, door check, foam seat, steering wheel that moves away. 48 rigs at 60 frames per second in Full HD | [gym.md](notes-115/gym.md), section 2 |
| Realistic rig, based on the Q4 | Door skin, handle, glass, mirror, frame, fender and roof edge are parts of the Q4 model, at 78 % for a robot of 1.32 m | [gym.md](notes-115/gym.md), section 2 |
| Suitable AI architecture, rewards, state of the art | Motion plan that waits for the robot, corrective policy, critic with extra knowledge, starts from every second of the task, adaptive practice, average of the networks | [gym.md](notes-115/gym.md), sections 3 and 4 |
| Correct physics, falling and standing | Own engine with contacts between robot, car and floor. Robots fall in the first minutes and lie on the floor before they try again | Film, chapter "Before the training" |
| Library of models, methods, checkpoints | 19 models with 6 methods (PPO, SPO, AWR, A2C, distillation, distillation + PPO) and saved states. Each one works in its hall with one click, can be saved, loaded and trained further. Weak results are in it too | Button **Library** in both halls |
| Hall 3: getting in, driving and leaving with one model | One network of 116,511 weights does the whole trip in 92.8 % of the tries with pushes and sensor noise. It copied two teachers, then practised with them at its side: 27 minutes, after 50 minutes for the teachers | [gym.md](notes-115/gym.md), section 5 |
| Attractive hall | Dark hall with light frames, oak fins, live displays on three walls, curved cinema screens in hall 3 | `/rig.html?hall=2`, `?hall=3` |
| Documentation and film | This page, notes, film | See the links above |
| Technical report about all of TanitSim | 35 pages: design, philosophy, speed, features, realism, mathematics, RL | [PDF](../reports/TanitSim%20technical%20report.pdf), [HTML](technical-report-115.html) |

## Results

| Test | Getting in | Getting out | Whole trip | Steering error |
|---|---|---|---|---|
| Hall 2, own engine, 4,096 robots with pushes and sensor noise | 99.2 % | 97.2 % | | |
| Hall 2, in and out in one go | | | 98.5 % | |
| Hall 2 in MuJoCo, 12 plans, without pushes | 12 of 12 | 12 of 12 | | |
| **Hall 3, one network**, own engine with pushes and sensor noise, seed not used for the choice | 99.5 % | 97.0 % | 92.8 % | 7.4° |
| Hall 3 in the browser engine, 12 plans, without pushes | | | 11 of 12 | 0.8° |
| Hall 3 in MuJoCo, 12 plans, without the drive | 12 of 12 | 12 of 12 | not tested | not tested |

**Learning over time (hall 2):** 0 % after 4 minutes, half of them after 10 minutes, 97 % after 12 minutes, 99 % after 30 minutes.

**The four learning methods with 10 minutes each:** PPO 64 and 92 % in two runs, AWR 75 and 91 %, SPO and A2C 0 % in one run. With 30 minutes PPO 98.5 %, AWR 91.8 %, one run each. All settings were tuned with PPO, so this is no ranking.

**Speed:** one processor thread simulates 3,410 robots with car in real time (physics only). A step takes the same time for eight robots as for four. The training makes 153,000 decisions per second on 8 threads. **Tests:** 690, of these 686 passed, 4 skipped because they need extra programs, none failed.

## For the next developer

| Topic | Where | Notes |
|---|---|---|
| Everything about the two halls | [notes-115/gym.md](notes-115/gym.md) | Files, task, training commands, traps |
| New model for the library | `gym/tools/rig-log.mjs` | Copies the file, tests it, writes `src/rig-log.js` |
| Film of the halls | `gym/tools/film-gym.mjs --set=rig` | Shots in `film-rig-shots.mjs` |
| Technical report | `tools/report.mjs`, `docs/report-115/` | Chapters are HTML parts, numbers in `data.json` and `src/rig-log.js`. `TEMML=<temml.cjs> TANI_MODULES=<folder with playwright-core> node tools/report.mjs docs/report-115/data.json docs/report-115/pictures docs/technical-report-115.html <out.pdf>`. Temml 0.14.1 (MIT) comes from npm |
| Tools that were deleted at the end | Python with `mujoco`, `numpy`, `pillow`, `scipy`, `ziglang`; npm `playwright-core`; the folder `unitree_ros/robots` | Install them again when needed, see `docs/notes-113/gym.md` |

## Things found on the way

- **The first policy failed in the second simulator.** Getting out worked for 5 of 12 plans in MuJoCo, although our own engine said more than 90 %. The pushed door rolled on to its end stop, and the hand did not find it any more. In our engine the fingers had braked it. A door check as in real cars, half the speed for this push, and a hand target that follows the real door solved it.
- **Two states of one training differ much more than the reward shows.** Getting out worked in 91 % of the tries, and a few minutes later in the same training only in 37 %. The saved network is now an average over the last hundred rounds.
- **A small reward for progress teaches waiting.** With a weight of 0.5 the robots leaned on the car. With 2.0 they get in.
- **Hall 3 steered less exactly than hall 1.** Beyond about 70° of wheel angle one wrist motor was at its limit. Two causes were found: the steering torque did not depend on the speed as in hall 1, and the penalty for hands that slide on the rim was too high. With both changed, the error after 120 s of training was 13° instead of 22°. We tried 14 variants, one run each and none repeated, and took the best one. So 13° is probably a little too good. All runs are in [gym.md](notes-115/gym.md), section 5.
- **Line endings.** An edit script had turned some files of this round into Windows line endings. The repair was too wide and first changed 561 files. All 515 untouched ones were restored byte for byte from `evidence/source-0.113.0.zip`. Older Markdown pages (`docs/iteration-11*.md`, `docs/notes-111` to `notes-113`) are not in that archive; some of them may now have LF instead of CRLF, with the same text.
- **One run proves little.** In the first round of the method comparison AWR beat PPO by 11 points. A second run of both turned the order round, and two equal runs of PPO differ by 28 points. The report, the film and the hall now show every run.
- **Free practice made hall 3 worse.** After copying the two teachers, 92.4 % of the trips worked. After 30 minutes of practice without teachers it was 89.8 %. With the teachers at its side it was 93.3 %. We ship the last one; its lead over the plain copy may be chance.
- **The displays would have failed with a policy from the library.** Found while writing the test for them. Each library entry now brings its own training log.

## Open points

- **The robots know where door, handle and seat are.** The next stage is a student that sees with cameras.
- **One car.** Seat height, door size and handle place are fixed.
- **The order of the steps is given by the plan.** The policy corrects it, it does not invent it.
- **Driving limits hall 3.** About 5 % of the drives fail under pushes and random friction. The next work should go into the driving teacher.
- **The page trains hall 3 without teachers.** That is the way that made the policy worse in our test. Long further training of the hall 3 policy in the page may do the same. The program on the command line has the teachers (`teacher= teacher2= bc=.3`).
- **Few repeated runs.** Only PPO and AWR were trained twice. Most choices rest on one run each.
- **Hands do not change their place on the wheel.** Large wheel angles stay less exact than small ones.
- **No test with a real robot.**
- **The Q4 model has no licence on record.** The halls use parts of it. For a publication or sale it must be replaced or licensed. This was parked on request.
- **The effect of the pictures on real perception is still not tested.** See the technical report, chapters 6 and 11.

## Deleted temporary data

Everything here was made by this work and can be made again. Checked before the deletion: films, policies, model, plans and engine in the project are equal to the deleted copies (sha256), and the report was built again from the project with the same bytes. Kept as evidence: all training logs and tests, 36 saved states of hall 2 and the second runs of PPO and AWR (`evidence/gym114/hall2-states.zip`).

| Path | Size | What it was |
|---|---|---|
| `C:/Users/Admin/AppData/Local/Temp/claude/s/977782174111/scratchpad/film4` | 4.4 GB | Single shots and working copies of the film |
| `.../scratchpad/urepo` | 339 MB | Download of the Unitree robot models |
| `.../scratchpad/car` | 320 MB | Trainings, test programs, short experiments |
| `.../scratchpad/shot, q4, ztest, film3, ui2, snapq, run7, rig, diag` and small files | about 400 MB | Test pictures, intermediate car parts, older states, test of the archive |
| `F:/tmp/tanitsim/gymenv, uv-cache` | 1.2 GB | Python test environment |
| `F:/tmp/tanitsim/zig, zigl` | 0.2 GB or more | Compiler cache |
| `F:/tmp/tanitsim/films, node` | 111 MB | Raw versions of the road films, browser control for tests |

Not deleted: `F:/r` (1.5 GB) and `F:/tmp/tanitsim/ros` (18 MB), the ROS 2 test installation of 0.113. A safety rule of the development tool refuses this path.
