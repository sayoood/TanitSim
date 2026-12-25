# TanitRLGym hall 4: robots learn where to look while they drive (TaniWorld 0.116)

Page: `look.html`. Every robot has the whole front of a car: both doors, both windows, both mirrors, steering wheel, pedals, display. A ring of light around the car shows its own street with its own traffic. The robot turns the wheel and presses the pedals with its whole body, as in hall 3. New: it turns its head, and it only knows what it has seen.

Which input is best was tested first: [looking-investigation.md](looking-investigation.md). Results, films, open points: [iteration-116.md](../iteration-116.md).

## 1. Files

| Part | File |
|---|---|
| Traffic, eyes, mirrors, mental map, decisions, reward | `gym/engine/look_env.h` |
| Program for training and tests of the looking brain | `gym/engine/lookmain.cpp` |
| Browser version, together with the body of hall 3 | `gym/engine/lookwasm.cpp` → `public/look-engine.wasm`, `look-engine-base.wasm` |
| Hands and feet practise in this traffic | `gym/engine/carmain.cpp`, key `look=` |
| Learning core (new: actions that have no effect now are left out) | `gym/engine/learn.h`, `Env::works` |
| Policies | `public/look-policy*.bin` (looking), `public/look-body.bin` (hands and feet) |
| Page | `look.html`, `src/look-*.js`, `src/look.css` |
| Street in the ring, in the mirrors, in the eyes (shaders) | `src/look-street.js` |
| Car front, gaze beam, mirrors, display | `src/look-stations.js` |
| Eye camera, choice of the robot on the wall | `src/look-hall.js` |
| Wall displays | `src/look-board.js`, numbers from `src/look-log.js` (made by `gym/tools/look-log.py`, never edit by hand) |
| Cars of the street | `gym/model/traffic_pack.py` (Blender), then `gym/model/traffic_fine.py` → `public/look-traffic.bin` |
| Whole system without a page | `gym/tools/look-test.mjs` |
| Film | `gym/tools/film-gym.mjs --set=look`, `film-look-page.js`, `film-look-shots.mjs`; `look-pick.mjs` finds good scenes. Scene choice and learning curve of the film: `evidence/gym116/film/`. The snapshots of the training scene (one policy every 20 updates) come from a new training run |
| Technical report | `tools/report.mjs docs/report-116/data.json docs/report-116/pictures <out.html> <out.pdf>`, numbers from `src/look-log.js` |
| Small test world for the comparison of the inputs (frozen) | `gym/look/` |
| Tests | `tests/look116.test.mjs` |

Wall displays (`src/gym-board.js`, all halls): the canvases stay in main memory and at most one display per 60 ms is drawn again. Canvases on the graphics card cost 24 ms per picture in hall 4.

## 2. Two brains

| | Looking brain | Hands and feet |
|---|---|---|
| How often | 10 times per second | 50 times per second |
| Decides | which of five places to look at, go or wait, drive slower | 31 motors: arms, hands, legs, trunk |
| Knows | speed, situation, what it has seen and when | own body, what wheel and pedals should do in 0 to 0.9 s |
| Network | 141 – 192 – 128 – 7 | 238 – 256 – 192 – 31 |
| Learned | in the traffic alone, with a simple model for hands and feet | in hall 3, then 10 minutes in this traffic |

Between them a path follower turns "go" into a path and into what the wheel and pedals should do. The car then moves by the **real** angles of wheel and pedals. If a hand slips, the car leaves its path.

**Neck.** The normal G1 has no neck joint. The G1+ has one (±110° to the side). Hall 4 uses these limits, with up to 286° per second (an assumption, we know no data sheet value). The neck is a servo in our model, not part of the body physics.

## 3. What the robot can see

- A view of 70° in 64 directions, closer together in the middle, plus one exact look for each small or distant car.
- Posts, seats and houses hide things. The directions were measured in the 3D model of the car.
- Mirrors are slightly curved. The left one shows 26°, the right one 21°. The robot only sees them when it looks at them.
- Distance and speed have errors that grow with the distance. **No car in view is overlooked: a perfect detector is assumed.** Pictures are drawn for people, the brain does not get them.

**The mental map (114 numbers).** Every car it has seen stays in memory for 4 s and moves on with its last speed. The cars are sorted by the role they play for the driver (ahead, behind, beside; from the left, from the right; cyclists), with distance, speed difference and times. Added are: the room that the tightest *known* car leaves on the left and on the right, how long ago each of the five places was looked at, and the last traffic sign.

Which side counts under which traffic rule is **not** given. That is for the robot to learn.

## 4. Situations

| Situation | Share | Where the danger comes from |
|---|---|---|
| Follow the car ahead | 9 % | ahead, it sometimes brakes hard. A car ahead that brakes also comes in all other situations |
| Lane to the left, to the right | 14 %, 13 % | behind and beside |
| Merge before the lane ends | 10 % | behind and beside on the left |
| Crossing: give way, no sign (right before left), priority, red, green | 36 % | the sides, from the right only, nowhere |
| Turn right over a cycle path | 18 % | cyclists from behind on the right |

Traffic is endless: a car that is far away comes back at the other end behind a new gap. Cars on the other road react: they brake as much as they need until the crossing car is gone. If they need more than 3.8 m/s², the robot did not give way, and this is a mistake.

A driver that goes at once without looking gets 57 % right (mean of the situations). A driver that can look into the future gets 97 % in the five situations with a decision (`oracle`). A driver with written rules and its own eyes gets 87 % at the crossing (82 % when it has to give way).

## 5. Reward

| | Points |
|---|---|
| Situation done | +1 |
| Moving on, per step (0.1 s) | up to +0.008 |
| Time while something is still to be done, per step | −0.010, at a crossing −0.002, standing there −0.006 |
| Crash, cutting somebody off, red light | −3 in the first half of a training, then rising to −4 |
| Time over | −3 |
| Effort of the neck, per step | −0.0008 · speed − 0.001 · angle (rad) |

**Looking is not rewarded.** Turning the head even costs a little.

## 6. How the training was made to work

The first version stayed at the level of a blind driver whenever it had to give way. The order in which the causes were found:

| Cause | What was done | Effect |
|---|---|---|
| The test world was too easy: single cars, long waiting always worked | endless traffic with gaps | a fixed head fell from 85 to 28 % with the old input |
| The brain had to find out for every car whether the gap is long enough | times relative to the own crossing, cars sorted by role | with full knowledge 68 → 94 % |
| "Free" means free of *every* car, hard for a small network | room left by the tightest known car | 94 → 96 % (short trainings) |
| One number for the angle of the head: left and right cannot both be tried | one wish per place, the strongest wins, held for 0.4 s | looks to both sides |
| **Impossible task:** from the line a house hid everything beyond 41 m, cars need 2.9 s from there, the robot 3.5 s | houses end 3.6 m before the line, as with a real sight triangle | written rules 68 → 83 % |
| "Go" was final, 20 to 50 m before the line | the robot can change its mind while it can still stop | waits until it can see |
| Driving up to the line cost as much as waiting | cheaper approach, dearer accidents | robots stop and look |
| Too little practice in the difficult cases | drawn more often, longer training | 88 → 93 % |
| "Go" was shaken too strongly while trying out | noise at most 0.4 | give way with full knowledge 88 → 92 % |
| Looking away cost nothing in town, so the eyes rested at the right mirror | the car ahead sometimes brakes hard | eyes return to the road |
| Three passes over the data per iteration | one pass, so twice the practice in the same time | 91.9 → 94.4 % in 7 minutes (one seed) |

**Helpers that know everything.** At the beginning 60 % of the drivers are told about every car around them. The network first learns to judge gaps. Then this share falls to zero at half time, and the same network learns to get this knowledge with its own eyes. The map says how old each look is, so "nothing there" and "not looked" stay different.

### One good training is not enough

With the settings up to here, three trainings that differ only in the random start gave 94.7, 88.8 and 91.1 %. In the two weak ones the robots looked to one side only when they had to give way. The log showed that **all** trainings could look to both sides at half time and then some lost it. Five changes, tested on the seeds that had failed:

| Change | Seed 1 | Seed 2 | Seed 3 | Finding |
|---|---|---|---|---|
| Before | 94.7 | 88.8 | 91.1 | the eyes jump around by chance and check every side for free. When this noise is cut late and suddenly, the looks are gone |
| Noise falls early and smoothly (`calm0=.15 calm1=.8`) | – | 92.0 | 91.7 | better, but one side is still missing in seed 3 |
| A true choice between the five places instead of normal noise on the wishes (`pick=.01`) | – | – | 88.0 | 91.4 % at half time, better than all before, then a sudden collapse |
| Price of a mistake stays at 3 | – | – | 90.6 | collapse comes later. With 6, waiting for ever pays off as soon as 30 % of the starts go wrong; who never goes learns nothing more. Price now 3 → 4 |
| **Learning rate falls from 30 % of the training on** (`lrend=1e-4`) | 93.6 | 94.1 | 94.8 | **no collapse any more.** The mean change per step looked harmless, while single big steps wiped out a skill that is needed only in a few moments |
| **30 % more helpers that are told about one side only**, left or right by chance (`half=.3 halfend=.8`) | 94.4 | 95.3 | 95.0 | looks to both sides in all three trainings, give way 67–75 → 76–77 % |

The one-side helpers had been our first idea. Alone they changed nothing (seed 2: 88.2 %). They only helped after the learning was stable. A robot that is told what comes from the left gains at once from a look to the right. So each side can be learned for itself. Nobody tells the robot where to look.

**Helpers are not needed.** Drivers that are told about cars at the beginning helped as long as the learning was unstable. Now trainings without them are just as good (94.6 against 94.9 % on average). They stay in the settings because the shipped brain was trained with them, and because they do no harm. The simplest version (`coach=0 half=0`) is a good starting point for the next work.

The browser training uses the same rules (`src/look-trainer.js`).

### Comparison of the heads

| Head | 130 million decisions, every training | 300 million decisions | Eyes off the road |
|---|---|---|---|
| Told about every car: upper limit, not a fair driver | 97.5, 98.2 % | – | – |
| Learned where to look: with helpers at the beginning (this hall) | 94.4, 95.3, 95.0 % | 97.2, 95.7 % | 32 % |
| Learned without helpers: the same, nobody is told anything | 95.5, 94.9, 93.5 % | 97.3 % | 30 % |
| Driving school: a person wrote down where to look | 94.2, 95.3 % | 96.4 % | 22 % |
| Always the same round: five places, 0.6 s each | 94.0, 94.7 % | 96.2 % | 67 % |
| Eyes only on the road: the head never moves | 73.6, 74.1 % | – | 0 % |

Moving the head at all brings 21 points. Between the ways of looking the differences are small: at equal practice learned looking, written driving-school rules and a fixed round are 94.9, 94.7 and 94.4 %, closer together than two trainings that differ only in the random start. After long practice the picture is the same: 97.2, 95.7, 97.3 % for three trainings of the learned heads, 96.4 % for the rules and 96.2 % for the round, one training each. The brain of the hall is the best of these trainings, chosen with other test situations than the ones reported here. **What we can say: the robots found out by themselves something that is as good as the rules a person wrote for them.** Compared with the fixed round they also keep their eyes on the road more: the brain of the hall looks away for 14 % of the time, the round for 67 %.

**Tools for finding such causes:** `look.exe oracle` (what is possible), `look.exe rules` (written rules), `look.exe blind`, `look.exe why <policy> rule=1` (what did the map say before the accidents, and how far is a look to an unchecked side from being tried), and `head=knows` for any policy. **Ask first if the task can be solved, then if the brain can judge, and only then if it looks.**

## 7. Commands

```
look.exe train out.bin head=free coach=.6 coachend=.5 half=.3 halfend=.8 pick=.01 calm0=.15 calm1=.8 calmtop=.8 lrend=1e-4 fine=4 gomax=.4 epochs=1 envs=1056 steps=64 gamma=.99 threads=22 million=130 log=log.jsonl snap=20
look.exe check x pick=1                      compares the gradient with small steps
look.exe eval  out.bin envs=8192 json=out.json [only=4 rule=1] [head=free|fixed|scan|knows|school]
run.exe  train car.bin plans.bin body.bin resume=<driver of hall 3> look=out.bin only=2 horizon=25 envs=4224 threads=22 seconds=600 epochs=1 std=.22 stdend=.1 lr=4e-5 kl=.012
node gym/tools/look-test.mjs out.bin robots=64 seconds=240
python gym/tools/look-log.py look.exe evidence/gym116/training
```

`million=` ends a training after a number of decisions instead of seconds. Comparisons stay fair when the PC does other things. `gym/build.sh` builds everything.

| Head | Meaning |
|---|---|
| `free` | learned |
| `fixed` | always on the road |
| `scan` | always the same round: road, left mirror, left window, road, right mirror, right window |
| `school` | written by hand for each situation, as a driving school teaches it |
| `knows` | no looking, told about every car, also behind houses. Not a fair driver, only the upper limit |
