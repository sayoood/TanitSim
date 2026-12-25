# Hall 4: where should a driver look? (investigation)

**Answer:** give the robot a map in its head, not a picture. With the same six minutes of training the map reached 93 % right decisions, a list of objects 89 %, colour pictures 67 %. The map holds only what the robot's own eyes have seen, and how long ago.

The summaries of other work below come from search excerpts, the papers were not read in full.

## The question

Robots keep driving (steering and pedals stay a control task as in halls 1 and 3). At the same time they learn where to look: road, left and right mirror, left and right window. Which input is best: the picture of the robot's eyes with its last two pictures, or a short list of the things that the eyes can see at this moment?

## What others found

| Topic | Finding | Source |
|---|---|---|
| Neck | The normal G1 has no neck joint. The G1+ has two: turn ±110°, tilt −25° to +36°. So a neck with real limits exists | [Unitree G1+](https://www.unitree.com/G1plus), [report with the angles](https://gagadget.com/en/725815-unitree-g1-a-14000-humanoid-robot-with-cooler-motors-and-a-movable-head/) |
| Gaze from the task alone | EyeRobot trains the direction of the eye by reinforcement learning. No examples of human gaze are needed, looking comes from the need to act | [arXiv 2506.10968](https://arxiv.org/html/2506.10968v2) |
| Two policies | SUGARL separates "act" and "look", trains them together, and adds a reward for views from which the action can be guessed | [arXiv 2306.00975](https://arxiv.org/abs/2306.00975v1) |
| Objects instead of pixels | PlanT drives in CARLA from a list of objects and the route. 5.3 times faster than comparable pixel planners, same score as the expert. Input was the true state of the simulator | [arXiv 2210.14222](https://arxiv.org/abs/2210.14222v1) |
| Critic that knows more | Selected extra signals for the critic can be as good as the full state | [arXiv 2509.26000](https://arxiv.org/html/2509.26000v2) |
| Cost of pictures | Batch renderers: 25,000 pictures per second at 128 × 128 on an H100 (Madrona). Our training makes about 200,000 decisions per second on a processor | [Madrona](https://madrona-engine.github.io/madrona-renderer.pdf) |
| What people do | Within 3 s before a planned lane change to the left: 46 % looked at the left mirror, 50 % at the left window, 17 % at the centre mirror. Many do not look at all, so people are no perfect example | [NHTSA 811147](https://www.nhtsa.gov/sites/nhtsa.gov/files/811147.pdf) |

## Why a reward for "look at the mirror" would be the wrong way

A robot that is paid for turning its head to the mirror learns a ritual. It must be worth something to **know** what is there. So the robot needs a decision that depends on what it saw: go or wait at the crossing, change the lane now or later. Steering and pedals still follow the control task, but the decision opens or holds the next part of the drive. A wrong "go" is a conflict, a needless "wait" costs time. The critic knows the whole truth, the robot only what its eyes have seen.

## Candidates to compare before the hall is built

| | Input for the looking part | Expected strength | Expected weakness |
|---|---|---|---|
| A | picture of the eyes, small, with the last two pictures | nothing is given away, closest to a real camera | slow, needs a renderer for thousands of eyes |
| B | list of visible things: kind, direction, distance, speed, seen directly or in which mirror. Only what lies inside the view and is not hidden | very fast, understandable, can be checked | assumes a perfect detector |
| C | coarse picture of meaning: per direction the kind of thing and its distance, also in the mirrors | keeps form and hiding, still cheap | home-made format |

All three get the same view geometry: window openings, mirrors as real reflections of the eye point, a view of limited width with a sharp middle, and the same memory of two earlier looks.

**Measure:** right decisions, conflicts, waiting time, where the robot looks in which situation, decisions per second, and a control group whose head is fixed. If the control group is as good, looking was not needed and the task is wrong.

## What was tested

A small test world (`gym/look/`, Python and C++ on graphics card and processor): six situations (follow, lane left, lane right, merge, crossing, turn right), the same views and mirrors as in the hall, one network size per input, the same learner (PPO), **six minutes for everybody**, seeds 1 and 2. A driver that goes at once without looking gets about 55 % there, hand-written rules that know everything about 93 %.

| Input | Right in the test, seed 1 / 2 | Mean | Practice in 6 min | Right with the same practice (7 million decisions, while still trying out) |
|---|---|---|---|---|
| **Map in the head:** cars it has seen, moved on with their last speed, and how long ago each place was looked at | 91.9 / 93.8 % | **92.8 %** | 77 million | 82 / 80 % |
| List of the objects in view, now and two looks before | 86.8 / 91.0 % | 88.9 % | 64 million | 79 / 85 % |
| The same list with an attention network | 84.7 / 83.9 % | 84.3 % | 34 million | 83 / 82 % |
| Coarse picture of meanings (car, road, sign, distance per direction) | 79.6 / 78.4 % | 79.0 % | 23 million | 73 / 71 % |
| Colour pictures, 64 × 32, now and two before | 65.5 / 68.3 % | 66.9 % | 7 million | 67 / 70 % |

Two reasons, and both count:

1. **Practice.** Pictures allow 19,000 decisions per second, the map 215,000. That is 11 times more in the same time.
2. **Better input.** With the *same* number of decisions pictures are still 10 to 15 points behind.

The list of objects needs less practice at the beginning, but it has no memory beyond two looks. The map has: a car that was seen in the mirror two seconds ago is still there.

## Control groups in the test world (map as input)

| Head | Right in the test |
|---|---|
| always straight ahead (seed 1) | 83.1 % |
| free, learned (seeds 1, 2) | 91.9 / 93.8 % |
| always the same round: road, mirrors, windows (seed 1) | **97.6 %** |

So looking is worth something, but the fixed round was **better** than the freely learned one. This was the most important result for the hall: the learner had to be changed, see [gym.md](gym.md).

## Limits of this comparison

- Two seeds, one network size per input, six minutes. With much more time pictures can catch up.
- Map and list assume that the robot recognises every car it can see. Distance and speed have an error that grows with the distance, but no car is overlooked. A real camera needs a detector for that.
- Some of our graphics tests ran at the same time on the same graphics card. That slows pictures more than the map, which is why the last column exists.
- The runs for seed 3 and a long run with pictures (30 min) were not done. The result was clear enough and the PC was needed for the training of the hall.

Logs of all runs: [`evidence/gym116/compare`](../../evidence/gym116/compare). Repeat one: `python gym/look/train.py --see mem --head free --seed 1 --minutes 6 --out out.json`.
