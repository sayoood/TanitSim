# TanitRLGym hall 4 in build 0.117: real eyes, a cabin mirror, eleven situations

Notes for the next developer. Results stand in [iteration-117.md](../iteration-117.md). What was there before: [notes-116/gym.md](../notes-116/gym.md). Camera effects: [automotive-cameras.md](automotive-cameras.md). Ideas from the realism video: [realism-video.md](realism-video.md).

## 1. What is new, and where

| Part | File |
|---|---|
| World: 11 situations, 5 kinds of light and weather, 6 places to look at, mental map | `gym/engine/look_env.h` |
| How well the eyes see (measured from the detector, not guessed) | `gym/engine/look_eye.h`, written by `gym/eye/measure.py` |
| Training and tests of the looking brain | `gym/engine/lookmain.cpp`; learning step on the graphics card: `gym/engine/look_gpu.py` |
| Browser version | `gym/engine/lookwasm.cpp` → `public/look-engine.wasm`, `look-engine-base.wasm` |
| Detector: network, training, test | `gym/eye/net.py`, `data.py`, `train.py`, `export.py`, `measure.py` |
| Detector: pictures with labels, tests in the loop | `gym/eye/collect.mjs`, `drive.mjs`, `follow.mjs`, `lasting.py`, `eyes-page.js` |
| Detector in the browser | `gym/engine/eyenet.h`, `eyewasm.cpp` → `public/look-eye.wasm`; weights `public/look-eye.bin`; `src/look-eye.js`, `look-eye-worker.js`, `look-sight.js` |
| Where a pixel lies in the street, mirrors included | `src/look-geometry.js` |
| Street, weather, people in the ring | `src/look-street.js`, `src/look-scenery.js` |
| Cyclists, motorcyclists, walkers | `gym/model/people-bake.mjs`, `people_pack.py` → `public/look-people.bin`, `.jpg` |
| New cabin (wheel with symbol, dashboard, displays) | `gym/model/cabin_fine.py`, `cabin_wheel.py`, `bake_rig.py`; `src/look-cabin.js`; main simulator: `src/a6-cabin.js`, `src/cabin-dress.js` |
| Camera look with presets | `src/camera-look.js`, `src/view-look.js`, `src/optics.js` |
| Tests | `tests/look117.test.mjs`, `tests/camera117.test.mjs` |

## 2. The world

**Situations:** follow, lane to the left, lane to the right, merge, crossing (six rules), turn right over the bike path, turn left, zebra crossing, pass an obstacle, roundabout, make way for an ambulance. Light: day, dusk, night, rain, fog.

**Places to look at:** left window, left mirror, road, cabin mirror, right mirror, right window. The cabin mirror is flat and shows about 18 degrees straight behind the car. It hangs in the field of view when the driver looks at the road, so its edge is seen for free.

**What the brain gets:** 227 numbers. Its own car, the situation, the direction of its head, and its memory: up to 12 road users with place, speed, age of the information and uncertainty (a small Kalman filter for each). It never gets the truth.

**Reward:** the drive itself (right, wrong, too late), effort, and a price for every second with the eyes off the road. No rule says where to look.

- `price=.05` per second. It starts at 0 and grows between 50 % and 80 % of the training. A price from the beginning kills the looks before the robot knows what they are good for.
- `lasting=2`: after 0.8 s the price of the same look grows; after 1.8 s it is three times as high. Long single looks are the dangerous ones (traffic research warns of looks longer than 2 s).
- `focus=.4`: 40 % of the tries go to the situations that fail most at this moment, measured all the time, never 0 for any situation.

## 3. The detector

- **Input:** the eye picture of 512 × 320 points at an angle of 70 degrees, plus two older, smaller grey pictures (0.2 and 0.4 s ago) turned by the movement of the head, plus four numbers: direction of the head (2), speed of the own car, and whether older pictures exist.
- **Network:** 416,317 parameters, 295 million multiplications. It marks the middle of each road user and gives kind, bearing, distance and speed, and the view (direct, or one of the three mirrors). Signs and traffic lights too.
- **Data:** 56,000 picture triples for training and 7,000 for the test, from the same renderer, with labels from the engine. Every picture has another camera look (lens, noise, blur).
- **Browser:** plain C++ with SIMD, no library. It matches the PyTorch result within 0.002.

**Two ways to use it.** One picture costs milliseconds, and the training needs 110,000 decisions a second. So the training uses an error model: how often something is found depends on kind, width in pixels, light, and direct view or mirror; distance and speed have the measured errors; there are ghosts and double answers. `measure.py` fits all these numbers on the test pictures and writes `look_eye.h`. The robot in front of the visitor uses the real detector on its real eye pictures. `gym/eye/drive.mjs` compares both, and perfect eyes as a third.

### Model and truth: what the loop with the real detector taught us

The first error model was measured on single test pictures and looked complete. With it 81.8 % of the situations went right, with the real detector only 70.8 %. Three causes, found in this order:

**1. Errors last.** The model drew every error new in every picture. `follow.mjs` writes down, picture by picture, what the detector says and what is there, while robots drive with it. `lasting.py` finds:

| Two pictures of the same road user, apart by | 0.1 s | 0.5 s | 1.2 s |
|---|---|---|---|
| Found or missed: agreement (correlation) | 0.73 | 0.57 | 0.42 |
| Error of the distance | 0.66 | 0.46 | 0.24 |
| Error of the speed | 0.92 | 0.83 | 0.70 |

`look_eye.h` now gives every error a slow part that belongs to the road user, and ghosts stay for a while.

**2. The detector knew nearly nothing about the speed of crossing cars.** Its answer was 0.32 times the true speed. The average error (0.4 m/s) hid it, because only 6 % of the road users in the pictures drive across. Reason: the network may say how unsure it is. "Very unsure" was cheap, and then the learning signal for the speed got small. Now `train.py side=1` adds a price for the plain error, more weight for crossing cars, and shows pictures with them three times as often. Share found: 0.32 → 0.77. Typical error of a crossing car within 25 m: 5.5 → 0.95 m/s.

**3. The memory believed the detector too much.** It is a real Kalman filter now (`World::sense`), with these rules:
- Two errors instead of one: the direction to a car is known much better than its distance.
- The stated speed counts fully only at the first sight. After that the speed comes from the movement of the places.
- Some doubt always stays, because lasting errors are not new evidence each time (`DOUBT`).
- Somebody in plain view may be overlooked for up to 15 pictures before the memory gives them up (`PATIENCE`).
- Answers come 0.1 s late. The memory goes back to the moment of the picture (`late`).

**How to check it:** compare the memory with the truth, not only the result. At crossings, wrong entries within 25 m per robot were 0.82 with the detector and 0.14 with the model. That pointed to the crossing cars at once.

**Still open:** the network does not use its two older pictures. With the older pictures of another robot its answers stay the same, so it guesses the speed from the shape and direction of a car. Leaving them out would save time; using them needs another design, for example a comparison of picture parts.

## 4. Lessons

1. **Learned looks die out.** With a price from the start, or with much random looking until the end, the robots end up looking only at the road. What works: a small price that comes late (from 50 to 80 % of the training), and practice on weak situations. Four kinds of helpers were tested too: drivers that are told about everybody at the beginning, eyes that jump by chance, blind choices, and points for noticing somebody. With practice on weak situations they bring nothing more (60 million decisions: 73.8 and 72.9 % with helpers, 74.3 % without), so the recipe has none of them. The switches are still there (`coach`, `wander`, `dare`, `shape`).
2. **Practice on weak situations was the biggest single gain:** 79.9 → 82.8 % right with the same 240 million decisions, turn right over the bike path 58 → 82 %.
3. **Judge the eyes in the loop, not on pictures.** Test pictures showed a good detector, and with the first, too kind error model even perfect eyes brought nothing. Only the drives with the real detector showed what was missing (section 3).
4. **The coach drove backwards** (hall 4 and the main simulator). Its model is stored facing backwards, and its lamps had swapped names, so nobody noticed in the numbers. Now a test checks that lamps and driving direction fit for every vehicle.
5. **Parts inside out look black.** The leather of the new steering wheel was nearly black because the surfaces pointed inwards. `bake_rig.py` now turns them.
6. **A test of the view must switch the errors off** (`tl_errors(0)`): with measured errors a car can appear a little beside the place where it can be seen.
7. **Card and other programs:** a training stopped once with an "illegal memory access" on the graphics card, in the same minute in which another program on the card was stopped. Nothing was wrong with the training; it was repeated.

## 5. How to train again

```
gym/build.sh                                   builds tanitlook and the browser files
node gym/eye/collect.mjs <page> <folder> 40000 11 <policy url>     pictures with labels
python gym/eye/train.py <train> <test> eye.pt epochs=24                 then init=eye.pt lr=2e-3 epochs=8 side=1 for the speed of crossing cars
python gym/eye/export.py eye.pt public/look-eye.bin
node gym/eye/follow.mjs <page> <policy url> 260 follow.jsonl            what it sees and what is there, picture by picture
python gym/eye/lasting.py follow.jsonl                             how long its errors last (numbers for look_eye.h)
python gym/eye/measure.py eye.pt <test> gym/engine/look_eye.h detector.json
python gym/engine/look_gpu.py tanitlook train look.bin million=300 price=.05 price0=.5 price1=.8 lrtop=1e-3 kl=.012 lrend=6e-5 focus=.4 lasting=2 epochs=2 envs=1056 steps=64 gamma=.99 gomax=.4 pick=.01 fine=4 threads=10
tanitlook eval look.bin tries=4 json=look.json
python gym/tools/look-log.py tanitlook <folder with run.json>       wall displays and library
node gym/eye/drive.mjs <page> <policy url> detector 400 out.json    with the real detector
```
