# TanitRLGym halls 2 and 3: car door, seat, whole trip (TaniWorld 0.115)

Hall 2 (`rig.html?hall=2`): every robot has a slice of a car with door, seat, sill, roof edge and dashboard. It learns to open the door, get in, sit down, close the door, and to do all of it backwards. Hall 3 (`rig.html?hall=3`): one network gets in, drives a recorded drive with wheel and pedals, and gets out. The positions of door, handle and seat are given; there is no camera in the task.

Results, films and open points: [iteration-115.md](../iteration-115.md). The mathematics: chapter 8 of the [technical report](../technical-report-115.html).

## 1. Files

| Part | File |
|---|---|
| Physics of robot, car, door | `gym/engine/body.h` |
| Task: plan, inputs, reward, resets | `gym/engine/car_env.h` |
| Networks, objectives, Adam, distillation | `gym/engine/learn.h` |
| Program for training and tests | `gym/engine/carmain.cpp` |
| Browser version (WebAssembly) | `gym/engine/carwasm.cpp` → `public/rig-engine.wasm`, `rig-engine-base.wasm` (without SIMD) |
| Second opinion in MuJoCo | `gym/engine/cartransfer.cpp`, `gym/model/car_transfer.py` |
| Car model for physics, 12 motion plans | `gym/model/car_rig.py`, `car_plan.py` |
| Car model for the picture (Blender) | `gym/model/bake_rig.py` → `public/gym-rig.glb` (4.3 MB) |
| Packing for the page | `gym/tools/pack-rig.mjs` → `public/rig-model.bin`, `rig-model.js`, `rig-plans.bin` |
| Page | `rig.html`, `src/rig-*.js`, `src/rig.css` |
| Numbers and library | `gym/tools/rig-log.mjs` → `src/rig-log.js` (never edit by hand) |
| Pictures and film | `gym/tools/rig-shots.mjs`, `film-gym.mjs --set=rig` with `film-rig-shots.mjs` |
| Do hands hold, is the body calm? | `gym/tools/rig-contact.mjs` |
| Does the drawn robot go through the drawn car? | `gym/model/look_through.py` |
| Picture of all contact shapes | `gym/model/car_shapes.py` |
| Tests | `tests/rig114.test.mjs`, `tests/rig-board114.test.mjs`, `tests/rig-contact115.test.mjs` |

## 2. The rig

The robot is 1.32 m tall, so the car is an Audi Q4 of TaniWorld at 78 %. Real parts of the model: door skin, outer handle, glass, mirror, window frame, fender, roof edge, pillars. Made for the rig: inner door with handle and armrest, seat, sill, floor, dashboard, wheel, pedals. The cut faces glow.

| Part | Physics |
|---|---|
| Door | 16 kg, 4.5 kg·m² around the hinge, dry friction 2.6 N·m, viscous 0.8 N·m·s, seal 55 N·m/rad below 3.4°, end stop 68° |
| Door check | holds the door at 52° (energy 1.14 J, width 4°, up to 14 N·m). Constants `CHECK_*` in `body.h` and `DOOR` in `car_rig.py`: change both |
| Latch | opens when a **hand** pulls 12 N at the outer handle or presses the inner one outwards; other parts of the body do not work it. Locks below 0.46°, also while a hand still pulls the door shut |
| Seat | foam 7 N/mm, backrest 12 N/mm at every contact sphere |
| Wheel | moves 6 cm forward and 9 cm up while the robot gets in or out ("easy entry"), 300 mm rim |

**Contact.** 94 balls on the robot (21 on each hand and wrist) against 38 shapes and the rim (a torus). Four frames: 0 car, 1 door, 2 wheel, 3 steering column (`frame=` in `car_rig.py`). Hub, three spokes, two paddles, column and stalks are solid. 112 pairs of balls keep the links of the robot apart. Stiffness 4e4 N/m at handles and rim, 3e4 elsewhere, foam as above. Fingers hold by contact and friction. Nothing is attached.

The shapes follow the drawn car: `look_through.py` compares the drawn surfaces with the convex hulls of the official robot meshes and does not use the contact shapes. Run it after every change of `car_visual.py`, `driver_place.py` or `car_rig.py`.

## 3. The task

**Plan.** 12 plans of 18 s (901 states) from inverse kinematics, with different starts and foot places. Nine stages: walk, grip, pull open, push wide, step in, sit, lift the legs, pull shut, hands on the wheel. Leaving is the same plan backwards. `car_plan.py` refuses a plan in which links overlap each other or a hard part of the car by more than 25 mm (`LIMIT`, `--anyway` for tests). At the wheel the arms follow a table of 125 postures (−155° to 155°) that keeps the hands at their place on the rim; it is stored behind the plans in `plans.bin`. The phase of the plan runs with 0 to 100 % speed, depending on the largest tracking error (`pace()`, `rate`). While the door is pushed open from inside it runs at half speed. The target of the left hand turns with the real door. The plan waits until a hand is within about 40 mm before it closes, and it is stricter beside the wheel and while a foot passes over the sill.

**Policy.** 238 inputs, layers of 256 and 192, 31 outputs, 50 Hz. Output = correction of the plan angle, one unit is a quarter of the motor's torque limit; two outputs close the hands. The critic sees ten more numbers (friction, motor strength, pushes, hidden forces).

**Reward.** See `terms()`. Largest parts: place of body, feet and hands, progress of the plan (weight 2, the most important one: with 0.5 robots learned to lean and wait), angle of the door and state of the latch, firm grip while pulling. `fine` pays for the last centimetres of a hand at handle, door edge and rim. Costs: falls (4), torque, jerky actions, joint limits, self-contact, hard bumps, slipping feet, and `calm`: turning and speed of the pelvis that the plan does not ask for. While driving: both hands at the points where they gripped, force on the rim, wheel and pedals. The drive is lost when a hand is more than 60 mm from the rim for 0.6 s. Getting in only counts with both hands on the rim.

**Start of a try.** Random plan, random second, both directions, with noise (15 % of it when a hand already holds something: a closed hand that starts inside the rim stays there); the door up to 14° away from the plan. 40 zones, difficult zones are drawn more often. A try ends after a fall, or after three seconds without progress.

**Random world.** Friction 0.6 to 1.1, door friction 0.6 to 1.5 times, motors ±8 %, sensor noise, pushes.

## 4. Training

```
run.exe train car.bin plans.bin out.bin envs=4096 seconds=2100 epochs=1 kl=.02 std=.5 stdend=.12 raw=1 snap=25 log=log.jsonl
run.exe eval  car.bin plans.bin resume=out.bin envs=4096 horizon=45           whole task from the start, both directions
run.exe eval  car.bin plans.bin resume=out.bin chaintest=1 envs=2048 drives=drives.bin drive=.35    in, drive, out
```

| Key | Meaning |
|---|---|
| `algo=` | `ppo`, `spo`, `awr`, `a2c` |
| `teacher= teacher2=` | policies to copy: door and seat, driving |
| `bc=-1` | only copying; `bc=.3 bcend=400`: PPO with a pull to the teacher that ends after 400 s |
| `ema=.99` | average of the networks, this is what is saved. `raw=1` also saves the newest one |
| `h1 h2 c1 c2` | sizes of the layers. `resume=` needs the same sizes |
| `stdend=.12` | exploration noise at the end, lowered in the last quarter |
| `origin=` | method that is written into the file |

Build: `gym/build.sh` (needs zig, see `docs/notes-113/gym.md`). `wasm` builds the browser version. The program uses AVX2.

**The four methods, 600 s each, same settings (tuned with PPO).** Mean success of getting in and out. PPO and AWR were tested with the seeds 11 and 12 (about 8,400 tries).

| Method | Run 1 | Run 2 (training seed 2) | 2,100 s, one run |
|---|---|---|---|
| PPO | 99.0 % | 67.8 % | 99.3 % (door expert) |
| AWR | 66.4 % | 51.5 % | 98.8 % |
| SPO | 0 %, still improving | | |
| A2C | 0 % | | |

Two equal runs differ by up to 31 points after 600 s, almost only in getting out. **Never compare methods or settings with one run each on this part of the curve.** In 0.114 the order of the two was different. With the full time and `stdend=.12` they are equally good.

**Nothing else may run on the PC during such a comparison.** The trainings stop after a fixed time. In a first round films were rendered at the same time, and AWR and SPO got 15 % less practice than PPO. That round was thrown away. (PPO reached 95.2 % in it.)

**What helped, in this order:** progress reward; starts from every second; one pass over the data per iteration with 8 batches (more passes were worse); average of the networks; smaller steps in the last 40 % of the time; hand target that follows the door.

**What did not help:** 16 threads (memory bandwidth, slower than 8), more passes over the data, a larger network, a reward for time.

## 5. Hall 3: one network

1. Teacher 1 is the policy of hall 2. Teacher 2 learns only wheel and pedals in this car (`only=2 drive=1`), 1,200 s.
2. The student starts as a copy of teacher 1. It acts itself, and in each state the teacher for this part of the trip is asked (`bc=-1`), 420 s.
3. PPO over all parts for 1,200 s with small steps (`std=.2 lr=.0002 kl=.008`). The pull to the teachers stays until the end (`bc=.3`, no `bcend`). 45 % of the tries are driving. A finished part goes on with the next one, so changes between parts are trained too.

**Four variants, each trained once.** Whole trip = in, drive, out without a fall, 2,112 tries per number, with pushes and sensor noise. **The drive only counts when the steering error stays below 5° (root mean square) and the pedal error below 5 % (mean).**

| Variant | File in the library | Seed 11 | Seed 12 | Seed 13 |
|---|---|---|---|---|
| Copy, 420 s | `rig-lib-copy.bin` | 95.9 % | 95.8 % | 95.7 % |
| Longer copy, 420 + 1,200 s | `rig-lib-copy2.bin` | 96.9 % | 96.5 % | 96.5 % |
| **Practice, teachers stay, 420 + 1,200 s** | **`rig-policy-3.bin`** | **96.8 %** | **97.1 %** | **96.4 %** |
| Practice, teachers fade out in 400 s, 420 + 1,800 s | `rig-lib-free.bin` | 80.1 % | 80.6 % | 80.4 % |
| For comparison: door expert, never learned to drive | `rig-policy-2.bin` | 0.4 % | | |
| For comparison: network of 0.114 | | 83.2 % | 83.0 % | |

The rule was fixed before the results: choose with the seeds 11 and 12, publish seed 13. With the seeds 11 and 12 the chosen one did 4,094 of 4,224 trips, the longer copy 4,085: no real difference. The plain copy did 4,049. The loss after free practice is large: most of these robots do not let go of the wheel when they should get out. **What still fails:** 205 of 6,336 trips in three tests, about 94 of them because the drive was outside the limits, the others while getting in or out.

**Steering accuracy.** The driver of 0.115 has an error of 0.4° (0.114: 5.8 to 6.3° in the same test), because both hands hold the rim and the arms follow a table of postures. The rest of this part is history of 0.114, when one hand steered alone. It is kept because the lessons about single runs stay true.

**0.114: what was tried.** The first driving teacher (600 s) had an error of 1.4° for wheel angles below 15°, but 14° above 90°. There the pitch motor of the wrist was at 97 to 100 % of its torque. Each line is one training of 120 s, tested with 1,024 robots. The error is the root mean square over the whole drive.

| Run | Change | Finished | Steering error |
|---|---|---|---|
| A | none | 93.0 % | 22.3° |
| B | smaller penalty for fast actions | 95.6 % | 19.3° |
| C | no penalty for bumps and self-contact | 94.8 % | 20.2° |
| D | shorter view ahead, 3 passes | 80.8 % | 31.3° |
| E | B, C and D together | 81.9 % | 30.4° |
| F | wheel 2 cm lower | 95.7 % | 18.7° |
| G | slip penalty 0.05 instead of 0.3 | 97.8 % | 15.6° |
| H | larger range of the grip, looser start | 95.4 % | 18.6° |
| I | wheel 4 cm lower | 98.2 % | 14.6° |
| J | F, G and H together | 92.7 % | 16.8° |
| K | steering torque depends on speed, as in hall 1 | 96.4 % | 18.3° |
| **L** | **K and G, this is in the build** | **97.8 %** | **13.1°** |
| M | L and wheel 2 cm lower | 98.4 % | 14.8° |
| N | L, B, 2 passes, smaller batches | 83.2 % | 29.2° |

How to read this table: no run was repeated, so the spread between two equal runs is not known. Differences of a few degrees can be chance, and the best of 14 looks better than it is. Two things are supported by two comparisons each: the lower slip penalty (A to G, K to L) and the steering torque (A to K, G to L). More passes over the data were worse in all three runs that had them. The lower wheel helped alone (F, I) but not together with L; it would also have changed the car. The steering error as an extra input is in the build, but the learning curves with and without it were the same.

The final driving teacher of 0.114, tested in the browser engine without pushes (96 robots, 12 drives, 18 s):

| | First teacher, 600 s | Final teacher, 1,200 s |
|---|---|---|
| Median of the steering error | 1.17° | 0.20° |
| 90 % of the time below | 10° | 0.96° |
| Root mean square | 6.6° | 3.6° |
| Mean error above 90° of wheel angle | 14° | 3.0° (90° to 105°) |

The final one has both changes and twice the training time, so this table does not say how much came from which. Above 120° the error is still 32°; the drives are there for less than 1 % of the time. The test program with pushes, sensor noise and random friction (`eval`) gives a root mean square of 6.5° for the same policy. Never compare a number of one test with a number of the other.

In the hall the drives follow the time of the films on the screens (`tg_show_film`), so the wheel fits the picture.

## 6. The page

`globalThis.gym` gives access for tests: `S` (state), `train(kind)`, `stage(name)`, `use(policy)`, `library`, `rebuild()`. Address: `?hall=2|3&robots=4…240&quality=low|medium|high&place=start|mixed&stage=beginner|half|trained&library`.

Policy file: 12 whole numbers (mark, version, sizes, steps, iteration, method), scaling of the inputs, weights, optional critic. `readPolicy` refuses damaged files and files of another robot.

**Library entry**: `rig-log.mjs` copies the file, tests it with 4,096 robots and writes the entry. To add a model: put it into the training folder, add a line in `rig-log.mjs`, run it.

## 7. Traps

- **A good steering error says nothing about the hands.** In 0.114 one hand turned the wheel and the other one hung in the air, and no test noticed. Look at the picture from close by, and run `rig-contact.mjs`.
- **Give every test a robot that must fail.** The test of the whole trip said 98 % for a robot that had never learned to drive: it sat there, held the wheel and steered nothing. The steering error was printed beside it, but it did not count. `rig114.test.mjs` now lets this robot take the test, and it must fail.
- **A test must count one try per robot** (`count()` in `car_env.h`). Before, a second try was only counted when it failed early, which made all numbers up to 1.5 points worse.
- **A plan that the physics has to repair is a wrong plan.** An elbow inside the chest was reported by the check and ignored. Now the check stops the build.
- **Use a list of contacts when robots hang.** Three causes looked the same in the reward and were very different: a hand started inside the rim, the latch did not lock while a hand pulled, a forearm kept the latch open.

- **Further training of the hall 3 policy in the page has no teachers.** In our test 30 minutes without teachers lowered the whole trip from 95.8 to 80.4 %. Use the program with `teacher= teacher2= bc=.3` instead.

- After a change in `body.h` or `car_env.h` rebuild all: program, WebAssembly **and** the bridge for MuJoCo. An old bridge gives wrong results without an error.
- Door constants exist twice (`body.h`, `car_rig.py`).
- Two states of one run can differ a lot in the success rate although the reward is equal. Always test, never choose by reward.
- Our own engine has softer finger contacts than MuJoCo. Something that works only because a finger brakes the door will fail there. Run `car_transfer.py` for every policy that is shipped.
- The page server only knows `index.html`, `gym.html`, `rig.html` and no JSON files. Data for the page goes into JavaScript modules.
- `l.at` of an array hides `Array.at`.
