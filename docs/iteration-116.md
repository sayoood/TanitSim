# Hall 4: robots that learn where to look

[Watch the film](../evidence/TaniWorld-0116-hall4-film-1080p.mp4) · [Technical report (PDF)](../reports/TanitSim%20technical%20report.pdf) · [Notes for the next developer](notes-116/gym.md) · [Pictures or meaning? The investigation](notes-116/looking-investigation.md) · [Tests](../evidence/gym116/tests.txt)

**Build 0.116.0 adds a fourth hall to TanitRLGym.** Every Unitree G1 robot gets the whole front of a car with both doors, both windows and both mirrors. It drives in traffic with its real hands and feet, and it decides itself where it looks. It only knows what its own eyes have seen. No reward mentions looking.

## What the robots do now

| Looked there in the 3 s before the start | Left window | Left mirror | Road | Right mirror | Right window |
|---|---|---|---|---|---|
| Lane to the left | 0 % | **99 %** | **71 %** | 0 % | 0 % |
| Lane to the right | 0 % | 3 % | **99 %** | **91 %** | 4 % |
| Merge to the left before the lane ends | 0 % | **97 %** | 46 % | 0 % | 0 % |
| Crossing: give way | 0 % | **99 %** | **97 %** | **97 %** | 0 % |
| Crossing: no sign, right before left | 0 % | 0 % | 49 % | **100 %** | 0 % |
| Crossing: priority road | 0 % | 0 % | **100 %** | 0 % | 0 % |
| Crossing: green light | 0 % | 0 % | **100 %** | 0 % | 0 % |
| Turn right over the cycle path | 0 % | 0 % | **95 %** | **96 %** | 15 % |

The table shows the main result: **where they look depends on the situation and on the traffic rule.** They learned this from the driving task alone. At a crossing a look towards a mirror also shows the side road next to it, so they do not need the window for this.

## Results

| Test with 8,192 situations per row, without trial and error | Right | Crash, cutting off, red light | Did not go in time |
|---|---|---|---|
| **Brain of the hall**, with a simple model of hands and feet | **97.2 %** | 2.5 % | 0.3 % |
| The same after 40 seconds of training | 74.2 % | 20.6 % | 5.3 % |
| Goes at once, without looking | 57.1 % | | |
| Told about every car, not a fair driver | 97.8 % (mean of two trainings) | | |

By situation: Follow 99.9 %, Lane left 97.3 %, Lane right 98.9 %, Merge 97.5 %, Crossing 92.5 %, Turn right 97.1 %. "Give way" alone: 86.1 %.

**Whole system** with full body physics, where hands and feet really turn the wheel and press the pedals: 94.7 and 95.5 % in two tests with 64 robots and 4 minutes each. The wheel follows with an error of 1.3 to 1.7°, no robot fell.

**Training:** 300 million decisions in 17 minutes on 22 threads of an i9-12900F, that is 301,000 decisions per second and 8,300 hours at the wheel. 102 MB of memory, no graphics card.

### Was looking worth it?

| Head | 130 million decisions, every training | 300 million decisions | Eyes off the road |
|---|---|---|---|
| Told about every car: upper limit, not a fair driver | 97.5, 98.2 % | – | – |
| Learned where to look: with helpers at the beginning (this hall) | 94.4, 95.3, 95.0 % | 97.2, 95.7 % | 32 % |
| Learned without helpers: the same, nobody is told anything | 95.5, 94.9, 93.5 % | 97.3 % | 30 % |
| Driving school: a person wrote down where to look | 94.2, 95.3 % | 96.4 % | 22 % |
| Always the same round: five places, 0.6 s each | 94.0, 94.7 % | 96.2 % | 67 % |
| Eyes only on the road: the head never moves | 73.6, 74.1 % | – | 0 % |

Moving the head at all brings 21 points. Between the ways of looking the differences are small: at equal practice learned looking, written driving-school rules and a fixed round are 94.9, 94.7 and 94.4 %, closer together than two trainings that differ only in the random start. After long practice the picture is the same: 97.2, 95.7, 97.3 % for three trainings of the learned heads, 96.4 % for the rules and 96.2 % for the round, one training each. The brain of the hall is the best of these trainings, chosen with other test situations than the ones reported here. **What we can say: the robots found out by themselves something that is as good as the rules a person wrote for them.** Compared with the fixed round they also keep their eyes on the road more: the brain of the hall looks away for 14 % of the time, the round for 67 %.

**Helpers are not needed.** Drivers that are told about cars at the beginning helped as long as the learning was unstable. Now trainings without them are just as good (94.6 against 94.9 % on average).

## Pictures or meaning?

The user asked whether the brain should get pictures or an abstract level of the world. We tested five kinds of input in a small test world with the same learner:

| Input | Right after 6 minutes | Decisions per second |
|---|---|---|
| **Mental map** (in the build) | **92.8 %** | **215,000** |
| List of objects | 88.9 % | 176,000 |
| List with attention | 84.3 % | 93,000 |
| Coarse picture of meanings | 79.0 % | 64,000 |
| Colour pictures, the present one and two older ones | 66.9 % | 19,000 |

With the same number of decisions, pictures are still 10 to 15 points behind. Details, controls and limits: [investigation](notes-116/looking-investigation.md).

So the picture from the eyes is calculated and shown for every robot, but the brain gets the **meaning** of what lies in it: who is where, how fast, how long ago it was seen, and how much room this leaves.

## New in the build

- **Hall 4** (`look.html`, **Gym → Hall 4**): 12 to 96 robots, each with its own car, body physics and traffic. A ring of light around each place shows the street of this robot.
- **Eyes**: live picture from the head of every robot. The mirrors are real reflections with curved glass.
- **Displays**: what the robot sees, what it remembers, when it last looked where, what it wants to do.
- **Training in the browser** with five kinds of heads for comparison, and a library of policies.
- **Hands and feet** practised again in live traffic. With the policy of hall 3 the whole system did 74 % of the situations right, now 95 %.

- **Faster wall displays in all halls.** Sending a display to the graphics card took 24 of 43 ms per picture. The displays are now drawn in main memory and take turns. On the same PC with 70 % load from other programs, hall 4 went from 43 to 19 ms per picture and hall 3 from 25 to 18 ms (48 robots, Full HD, High).
- **Clean reflections in the glass.** Coarse surface normals had made the lights of the hall look like cracks in the windscreen.

**Speed:** all 96 robots run in real time. A training in the browser reached 88 % after 4 minutes with 8 threads.

## Faults found on the way

- **The task could not be solved.** A house hid the traffic beyond 41 m. A car needs 2.9 s from there, the robot 3.5 s to start. Written rules showed this within a minute. The houses now end 3.6 m before the line.
- **Driving blind paid off.** The way up to the crossing counted as waiting, so it was cheaper not to look.
- **The decision was final.** The robots chose 20 to 50 m before the line and could not change their mind. Now they can, as long as the car can still stop.
- **One good training proved nothing.** With the first "final" setup, three trainings that differ only in the random start gave 94.7, 88.8 and 91.1 %. The weak ones looked to one side only. There were three causes: looks that came for free by chance and vanished when the noise was cut, a price that made waiting for ever the best choice, and learning steps so big that they wiped out rare skills. Now the three trainings give **94.4, 95.3 and 95.0 %**, and all of them look to both sides. The whole path is in the [notes](notes-116/gym.md#one-good-training-is-not-enough).
- **Extra practice for giving way made everything worse** (93.2 to 87.2 %) and was dropped.

## Honest limits

- The robot recognises every car in its view. Distances have errors, but nothing is overlooked. A real camera would need a detector here.
- **Giving way in dense traffic is the weakest case: 86.1 %.** A driver with written rules and the same eyes gets 82 %.
- The result still depends a little on the random start of the training. All seeds are listed, not only the best one.
- The map contains human knowledge: roles of cars, times, room. The robot learns when to look where and when to go. It does not learn what a car is.
- The normal G1 has no neck joint. The limits of ±110° are those of the G1+, the speed of 286° per second is our assumption. The neck is a servo and not part of the body physics.
- Six situations, straight roads, no pedestrians, daylight. No test with a real robot.

## For the next developer

[Notes](notes-116/gym.md) contain files, formulas, commands and the table of causes. The next useful step is a small detector that works on the pictures of the eyes and replaces the perfect recognition. The rest of the system can stay as it is.

## Deleted after this build

Everything here was temporary data of this session, can be made again, or was replaced by a newer file. What was worth keeping is in `evidence/gym116/` (all training logs, tests, scene choice of the film).

| Path | Size | Why it can go |
|---|---|---|
| `C:/Users/Admin/AppData/Local/Temp/claude/s/977782174111/scratchpad/` (folders, films, pictures, trial programs) | 5,500 MB | raw film scenes, test copies, rejected policies, downloaded robot files of the maker |
| `F:/tmp/tanitsim/gymenv` | 4,758 MB | Python tools, versions in `gym/python-tools.txt` |
| `F:/tmp/tanitsim/zig`, `zigl`, `uv-cache`, `node` | 311 MB | compiler caches and Node tools |
| `docs/technical-report-115.html` | 6 MB | replaced by the report of 0.116; chapters, pictures and program are in `evidence/source-0.115.0.zip` |

To build the engine again: Python 3.12 with `ziglang` from `gym/python-tools.txt`, then `sh gym/build.sh`.

**Not deletable for the session, please delete by hand:** `F:/r`, `F:/tmp/tanitsim/ros`, `F:/tanitsim112_tmp` (15.4 GB).
