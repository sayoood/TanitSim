# TanitRLGym: robots learn to drive (TaniWorld 0.113)

A hall full of simulated Unitree G1 robots. Each one sits at a real driver place, sees a drive that was recorded in TaniWorld and learns to repeat the steering wheel, throttle and brake of that drive with its own motors. The policy does not look at the picture: it gets the target values. Learning to see is a later step.

Open it with the button **Gym** in TaniWorld, with `/gym.html`, or drive to the hall with the Navigator (see [hall.md](hall.md)).

## 1. What is simulated

| Part | Model |
|---|---|
| Robot | Official Unitree G1 with 29 joints and two Dex3-1 hands: 43 motors, 34.4 kg. Masses, inertias, joint limits and torque limits are those of Unitree's file (BSD-3, `unitree_ros`, commit 743b282f). Motor stiffness and rotor inertia from `unitree_rl_mjlab` (Apache-2.0) |
| Steering wheel | 300 mm rim, free to turn, friction and inertia of the TanitDriverBot rig, force feedback 0.5 to 8 N·m per rad that grows with speed. The hands hold it by friction only |
| Pedals | Springs, damping and travel of the TanitDriverBot rig. The plate leans away from the driver, parallel to the sole |
| Seat | Foam (pressure per contact sphere), backrest, belt as six springs |
| Policy | 159 inputs, two layers of 128, 43 outputs, 50 times per second. An output moves the target angle of one motor |

One robot needs 472 bytes of state. The engine is our own C++ (`gym/engine/`), no library: articulated bodies as one sparse matrix, contacts as stiff springs that are solved together with the motion (no iterations), 5 ms steps, eight robots per SIMD register. The same code runs as a program, as a Python module and as an 83 kB WebAssembly file in the browser.

## 2. Feet, pedals and wheel (fault reported by the user, solved)

The plate leaned towards the driver (−25°) while the sole leaned away (63° from the floor). 52° between both: only an edge touched and the foot cut through plate and floor.

| Change | Before | Now |
|---|---|---|
| Plate to sole at rest | 52° apart | parallel (sole 56°, plate 34° from the vertical) |
| Left foot | 63° | 48° on a rest with the same angle |
| Plate length | 110 mm | 174 mm, ends 15 mm above the foot board |
| Foot board | 180 mm in MuJoCo, endless in our engine | 340 mm in both and in the picture |
| Height of the wheel centre | 665 mm | 700 mm |

**Long plate.** With the short one the toes slipped under it in a fast change from brake to full throttle and the foot stayed caught: throttle error 31 % on one drive in MuJoCo and up to 28 % on a real drive. With the long plate the same drives have 1.9 % and 0.7 %.

**Guiding the foot.** The reward now also guides the ball of the foot to the place where the plate should be. Without it some runs held the foot in front of the brake and never pressed it. A third of the drives start with a misplaced right foot, so the robot learns to find its place again.

**No part goes through another part.** The engine has no contact between the parts of one robot. A check with the official meshes (`gym/model/clearance.py`) found hands 25 mm inside the thighs and forearms 39 mm inside the chest in tight turns. The wheel is 35 mm higher now and there is a new punishment, "Arms touch the own body". Smallest distances over all test drives: arms to thighs 3 mm, arms to chest 46 mm, left to right arm 133 mm, left to right foot 29 mm (`evidence/gym113/clearance.txt`).

## 3. Training goals

| Goal | What counts |
|---|---|
| 0 Full drive | Wheel, throttle and brake |
| 1 Steering | Only the wheel, both hands stay on it |
| 2 Pedals | Only the pedals, the foot changes between them |
| 3 Smooth driver | Full drive, jerky and strong motion costs more |
| 4 Strong wheel | Full drive against 3 to 8 N·m per rad |

Reward per step: closeness of wheel, throttle and brake (narrow and wide curve), grip of both hands, foot at the right pedal. Punishment: hand slips on the rim, both pedals at once, fast changes, torque, joint speed, bad posture, arms that touch the own body, and −4 when the wheel is lost. All weights can be changed on the page.

Method: PPO, one pass per batch, step size adapts to the change of the policy, no batch normalisation tricks. Every robot gets its own friction, seat, pedal springs, motor strength, sensor noise, force feedback and drive.

Drives: 109 recordings of 60 s from both worlds (Audi Q4 model, standard driver of the simulator), 101 for training and 8 for the test. The 8 test files hold 5 different drives; doubles are counted once.

## 4. Results

**Training from zero (goal 0), measured on the i9-12900F with 8 threads:** 8.1 minutes, 182.5 million steps = 1,014 hours of driving, 138 MB of memory. Wheel below 3° after 55 s, throttle error below 8 % after 55 s, brake error below 6 % after 91 s. Log: `evidence/gym113/training-full.txt`. The same task in the browser (2,048 robots, 16 threads): 1.0° and 3.6 % after 160 s, 107 MB.

**Drives it has never seen, own engine, no trial noise** (`tests/gym113.test.mjs`): steering 0.17°, throttle 1.0 %, brake 0.9 %, no lost wheel. Strong wheel with 8 N·m per rad: 0.21°. An untrained policy: 25°.

**The same policy in MuJoCo 4.2** (1 ms steps, other solver, other contact model, never used for training), 60 s each:

| Drive | Wheel | Throttle | Brake | Strict scene: wheel |
|---|---|---|---|---|
| Museum Turn | 0.30° | 0.8 % | 1.5 % | 0.16° |
| Viaduct Drop | 0.23° | 1.9 % | 1.5 % | 0.20° |
| Little Germany, drive 11 | 0.27° | 0.8 % | 1.0 % | lost after 55 s |
| Little Germany, drive 12 | 0.24° | 0.8 % | 1.3 % | 0.22° |
| Tanit Ring | 0.25° | 0.8 % | 1.4 % | 0.27° |
| **Real car, drive 1** | 0.11° | 0.7 % | 1.0 % | 0.22° |
| **Real car, night and curves** | 0.16° | 0.7 % | 1.0 % | 0.16° |
| **Real car, motorway exit** | 0.14° | 0.4 % | 0.7 % | 0.08° |
| **Mean** | **0.21°** | **0.9 %** | **1.2 %** | |

The strict scene uses the official collision meshes of the hands and a wheel with spokes. There the robot loses the wheel once in eight drives, in a turn with 118° at the wheel. The cause is mechanical: at about 115° the wrist reaches the end of its joint and its full torque of 5 N·m, because the robot keeps its grip and does not change hands. More training with tighter turns did not help (tried, 71 million steps, rejected). Changing hands on the wheel is the next step for turns beyond 110°.

The real drives are recordings of the TanitDriverBot project. Files: `evidence/gym113/mujoco-*.txt`.

## 5. Limits on this PC

Intel i9-12900F, 32 GB, RTX 4060 with 8 GB. Measured on the quiet machine in the night of 23 December, 30 s for each row, one after the other. One step is one robot for 20 ms (four physics steps of 5 ms). All numbers of TanitGym include the learning. Repeat with `gym/tools/limits.py`.

**Number of robots** (8 threads)

| Robots | Steps per second | Faster than real time | Memory of the whole program |
|---|---|---|---|
| 256 | 358,000 | 7,200 times | 24 MB |
| 1,024 | 444,000 | 8,900 times | 42 MB |
| 4,096 | 486,000 | 9,700 times | 116 MB |
| 16,384 | 479,000 | 9,600 times | 408 MB |
| 65,536 | 503,000 | 10,100 times | 1,580 MB |
| 131,072 | 498,000 | 10,000 times | 3,142 MB |

**Number of threads** (4,096 robots)

| Threads | Steps per second |
|---|---|
| 1 | 102,000 |
| 2 | 200,000 |
| 4 | 373,000 |
| 8 | 502,000 |
| 16 | 387,000 |
| 24 | 387,000 |

- **Eight threads are enough.** With all 24 threads the processor reaches its power or heat limit and lowers its clock, from 4.6 to 1.9 GHz for seconds at a time. In a second test of 40 s per row, 8 threads gave 474,000 to 518,000 steps and 24 threads 469,000 to 478,000.
- **Windows slows down programs without a window.** The program now asks for full speed. That gave 519,000 instead of 339,000 steps with 8 threads and 101,000 instead of 79,000 with one.
- **The number of robots hardly changes the speed.** So 2,048 to 4,096 robots are a good choice: with both the robots learn the task in about a minute. The limit is the memory: about 24 kB for each robot, most of it for the learning data of one round.
- **Smaller portions of work for each thread** (`parts=`) gave 15 % with 12 threads and nothing with 8 or 24. The default did not change. The result of a training depends on `parts`, not on `threads`: the same training with 8 and with 22 threads gives the same policy, byte for byte.

**In the browser** (WebAssembly, 2,048 robots learn, 480 robots are drawn at the same time, 15 s per row)

| Threads | Steps per second | Pictures per second |
|---|---|---|
| 4 | 151,000 | 60 |
| 8 | 226,000 | 60 |
| 12 | 214,000 | 46 |
| 16 | 213,000 | 39 |
| 20 | 190,000 | 31 |

So the page uses eight threads by default. The recorded training in the film shows 173,000 to 190,000 steps per second, because pictures were taken at the same time.

**Time from zero until wheel error below 2° and pedal errors below 6 %** (average of five log rows, six runs with different random numbers): 58 to 96 s, median 71 s. With 2,048 robots 76, 60, 58 s, with 4,096 robots 67, 96, 75 s.

**The same robot at the same driver place in MuJoCo 4.2**

| Engine | Setting | Steps per second | Content |
|---|---|---|---|
| TanitGym | 4,096 robots, 5 ms, 8 threads | 486,000 | physics and learning |
| MuJoCo | 5 ms, 24 threads | 53,000 | physics only |
| MuJoCo | 5 ms, 1 thread | 3,605 | physics only |
| MuJoCo | 1 ms, 24 threads | 11,000 | physics only |
| MuJoCo Warp, RTX 4060 | 1,024 robots, 5 ms | 101,000 | physics only |
| MuJoCo Warp, RTX 4060 | 4,096 robots, 5 ms | 113,000 | physics only |
| MuJoCo Warp, RTX 4060 | 8,192 robots, 5 ms | 108,000 | physics only |

This comparison has limits. TanitGym knows only this scene and uses a simpler contact model with fewer contact points. MuJoCo is a general engine. Warp ran on a small graphics card. The value of the comparison is this: for this task one processor is faster than the graphics card of the same PC with a general engine, and the result holds in MuJoCo (section 4).

## 6. The page

- Choose a goal, the number of robots that learn and the threads, press **Start training**. The robots in the hall use the policy that is being learned.
- **The walls are displays.** At the end stands a video wall with task, learning curve, numbers of the training and every robot. Six kinds of large displays hang along both long walls: also the comparison with other engines and the policy with its strongest nodes. During a training they show the running training, otherwise the stored training of the policy in the hall. Code: `src/gym-board.js`. All displays of one kind share one picture, and only pictures in view are drawn.
- The light over each monitor is the reward of this robot: green is good, red is bad.
- Click a robot: targets and actual values of wheel, throttle and brake, grip and foot force, motor power.
- Switch between first tries, half trained, trained and the own training. Save and load policies, save the table of the training as CSV.
- Every robot on the screen has its own physics. When the processor is too slow the hall runs slower than real time and says so in the header.

## 7. Files

| File | Task |
|---|---|
| `gym/engine/` | Physics, training and WebAssembly interface in C++. `sh gym/build.sh [native\|wasm\|python\|all]` needs only the `ziglang` package |
| `gym/model/build_model.py` | Driver place around the official robot, posture, export |
| `gym/model/make-all.sh` | Everything that depends on the shape of the driver place, in the right order. Train again afterwards |
| `gym/model/transfer.py` | Test of a policy in MuJoCo |
| `gym/python/tanitgym.py` | Python: `TanitGym(4096)`, or `make_vec()` for Gymnasium |
| `gym/tools/limits.py` | The measurements of section 5 |
| `gym/tools/film-gym*.mjs`, `film-gym.py` | The film |
| `src/gym-*.js`, `gym.html` | The page. `gym-stations.js` and `gym-show.js` are also used by the hall in TaniWorld |

Training on the command line:

```
tanitgym train g1.bin drives.bin policy.bin goal=0 envs=4096 iters=1800 std=.7 kl=.02 epochs=1 mb=8 snap=20 log=run.jsonl
```

## 8. What this does not show

- No real robot was used. MuJoCo is a second simulator, not reality. The torque limits are respected, heat, gear play and the delay of the real motor bus are not modelled.
- The policy gets the target values, not the picture. It repeats a drive, it does not decide.
- In training the hands touch the rim with a few contact spheres. The strict scene in MuJoCo tests the real shape.
- The seat is a simple foam model. The belt holds the pelvis.
- The parts of one robot do not push each other away in the engine. A punishment in the training keeps them apart, see section 2.
