# Speed of the simulator core (0.113)

Goal: make the 60 Hz core (`step`, `pilot`) clearly faster with exactly the same results, and find out by measurement
whether C++/WebAssembly would pay. All numbers below were measured on this machine while other jobs were running, so
only the old/new ratios count. Old and new were always run alternately in one process (chunks of 90 ticks, 12 rounds),
and the minimum of the rounds is the main number, because the load of the machine only ever adds time.

## What was slow

The profile was flat. About half of the time went into "everybody against everybody" tests:

* every mover (car, person) tested its next pose against all cars and all people with `overlaps`, through closures
  (`sim.cars.some(a=>...)`), and every car looked at all other actors in `target()` and `moveDriver()`;
* `target()` built `[...sim.cars,sim.ego,...sim.people]` for each car and called `delta()` for each pair; `delta` calls
  `norm`, and `norm` took the slow floating point remainder twice;
* in the site worlds (zones 25 to 34) every person looked at every person and, with `[ego,...sim.cars]`, at every car;
  every car looked at every actor in `nearestThreat`, every one that was near enough searched the nearest corridor
  point with array-of-array reads and computed the same sine and cosine up to four times;
* `corridor` called the full `net.along` (nine fields, a `wrap`, an `atan2`) for each of its 15 to 30 points.

## What was changed

| file | change |
| --- | --- |
| `src/sim.js` | `norm` takes the remainder only outside (-length, length); `overlaps` split in a small distance test and `boxesOverlap`; helper `hit()` replaces the `.some(...)` closures and rejects far actors first; `target()` loops over the three lists without building a list and rejects by a table; `ahead()` replaces the `[...cars,e].find(...)`; a per-step position table (`table`, `openTable`, `renew`, `live`); `browse` and `moveLink`/`moveOrbit` no longer copy a whole actor to test a pose |
| `src/traffic.js` | `nearestThreat` takes optional position arrays and the corridor, searches the nearest point in flat arrays and computes each angle once; `moveCars` keeps the positions of its cars in arrays; `moveWalkers` keeps flat position arrays of people and cars, hoists, and returns at once without people; `corridor` uses the new `pointOn` (x, z, heading only); new cars are copied once so that they have fast properties |
| `src/site.js` | only `parkCars`: the parked car is copied once after it is built (fast properties) |
| `src/circulation.js` | `moveOrbit` uses `hit` and a small probe object instead of `{...c}` |
| `tests/speed113.test.mjs` | new, see below |

## Why the results are equal

* Every rejection is a test that the old code made itself later, or a bound that cannot be wrong. `overlaps` returns
  false when `|dx|` or `|dz|` is larger than its range, and the longest range is 12 m plus the margin, so `hit` may skip
  anything farther without calling it. `nearestThreat` and `ahead` reject with the same comparisons, taken from a copy
  of the numbers. A NaN passes every `>` test and is rejected by the exact test afterwards, as before.
* `norm`: `((s%L)+L)%L`. For -L < s < L the first remainder is s itself, and for r = s+L in [L, 2L) the second one is
  r-L (exact), so only s outside that range, or r equal to 2L or NaN, takes the remainder. Compared with the old formula
  for 3 million random and edge values (zero, minus zero, L, 2L, a hair below and above, NaN, infinities): no difference.
* The position table (`table` in `sim.js`) is the one place where a stale number could change a result. It is opened at
  the start of `step`, refreshed after `managePassage` and after `moveMeeting`, every mover renews the entry of the actor
  that moved before the next one starts, and it is closed after the car loop. It is used only if it belongs to this
  simulation and its car count is unchanged. To prove that it is never stale, a scratch copy compared the table with the
  live objects at every use (51,000 uses in 10 s of the Central Boulevard alone); all 140 reference runs ran through that
  copy without one difference.
* The same argument holds for the arrays in `moveCars` (renewed after each `seat`) and in `moveWalkers` (renewed after
  each person; cars stand still during that call).
* `pointOn` repeats the arithmetic of `net.along` for x, z and heading: identical for 123,400 random poses.
* Evaluation order is kept wherever it matters (`find` returns the first car, then the ego).

### Hash evidence

Reference: the untouched `src/` (copied before the first edit). Hash = SHA-256 over x, z, heading, speed, station and
offset of the ego, all cars and all people at every 10th tick, plus contacts, emergency clamps, interventions, meters
and the last impacts. 35 zones (all 0 to 34, each world and each scenario zone) x 4 variants x 60 s = 140 runs:

1. seed 7, default density;
2. seed 1234, density 60;
3. seed 3, density 14, `smoothTraffic:false`, `oncoming:'anticipate'`, the ego is steered at random for 1/3 s every 4 s;
4. seed 99, density 90, 30 walkers, 40 shop walkers, the ego is driven at full throttle with noise for 1 s every 4 s
   (this gives contacts: for example 2 in Little Germany, 3 on the Ring Motorway).

Compared three times as the code grew (after the first round, after the position table, at the end): 140 of 140
identical each time, none with an error. In addition 64 runs of 20 s (16 zones x 4 variants) were compared on the way,
and 140 runs of 20 s through the checking copy. 406 NCAP light-runner runs (all scenarios, default and sampled grid
points, with and without `aeb+elk`) are identical too (that runner does not use the changed code, it is a check that
nothing around it moved).

`tests/speed113.test.mjs` holds fixed hashes of 9 runs (town, dense town with a pushed ego, roundabout, promenade,
Street Life, Little Germany, Little America, Ring Motorway, NCAP City) recorded on the old code, an old-versus-new
comparison of `overlaps` (200,000 random pairs, all kinds), of `norm` (edge cases and 500,000 values), of `pointOn`
against `net.along`, and of `nearestThreat` with and without the arrays. Caution: the site hashes also depend on the
site files that other agents edit (`site-map.js`, ...); if one of them fails after such an edit, first check it against
a copy of the code before the speed work.

## Numbers

One core, old and new alternating, no picture, minimum of 12 rounds of 90 ticks (real-time factor = simulated seconds
per wall second; CPU seconds per simulated second is its inverse).

| zone group | zones | cars / people | old | new | speed-up |
| --- | --- | --- | --- | --- | --- |
| town zones (main world, scenarios, events) | 0 to 14, 16, 20, 22 to 24 | 72 / 35 | 9.6 to 13.4 x real time (0.075 to 0.104 CPU s per s) | 22.8 to 33.3 x (0.030 to 0.044) | 2.3 to 2.7 |
| Central Boulevard (zone 0) | 0 | 72 / 35 | 9.6 x | 22.8 x | 2.38 |
| Orchard Circle (roundabout) | 2 | 72 / 35 | 10.1 x | 23.1 x | 2.28 |
| Palm Promenade (links) | 8 | 71 / 35 | 12.3 x | 31.6 x | 2.56 |
| Garage | 21 | 24 / 0 | 644 x | 643 x | 1.00 (not touched, no traffic) |
| site worlds with people (Little Germany, Little America, Little China, Service Area) | 25 to 27, 29 | 107 to 186 / 54 to 74 | 13.6 to 18.4 x | 22.7 to 27.6 x | 1.3 to 2.2 (25: 1.66, 26: 1.70, 27: 1.32, 29: 2.15) |
| Ring Motorway | 28 | 32 / 0 | 43.5 x | 58.3 x | 1.34 |
| TanitRLGym | 34 | 49 / 0 | 23.7 x | 34.2 x | 1.45 |
| NCAP City, Tanit Ring, Off-road Park | 30 to 32 | 0 to 117 / 0 | 340 to 405 x | 290 to 385 x | 1.0 (already fast, differences are noise) |

Medians of the same runs give the same picture (town 2.0 to 2.7, sites 1.4 to 1.8).

Parallel throughput (processes at the same time, zones 0, 25, 6, 28, 22, 26, 14, 30, 2, 29, 8, 24 in turn, 20 s each,
old and new alternating, sum of the real-time factors):

| processes | old | new | ratio |
| --- | --- | --- | --- |
| 4 (zones 0, 25, 6, 28) | 82, 85 | 140, 142 | 1.7 |
| 12 | 183, 124 | 293, 256 | 1.6 and 2.1 |

(the machine was shared with other jobs, which is why the two 12-process pairs differ).

## What was tried and rejected

* Replacing `delete p[key]` in `footfall.js` by `p[key]=undefined`, so that people keep fast properties: gain 2 to 7 %
  in the town, and `data.js` checks `'plantA' in a` and would then fail the validation. Rejected.
* Cars of the site worlds had slow dictionary properties (checked with `%HasFastProperties`: 0 of 213), because
  `Object.assign` adds many keys at once and `delete c.points` ran for every car and step. The prototype trick does
  not repair such an object. Copying it once at creation (`{...Object.assign(...)}`) does (32 of 32 moving and 130 of
  130 parked cars fast afterwards), and the corridor is now passed as an argument instead of a property that is
  deleted. The gain alone is small (the number of property reads is small once the arrays reject the far actors).
* Copying the people of the promenade without the spread `{...p}` in `moveWalkers`: would need a list of the fields the
  two walking functions touch; 5 % at most, not worth the risk.
* Caching the gait ladder per body (`gaits.js`): about 5 % in the site worlds, but a body object could be changed later.
  Not done.
* A uniform grid: not needed. After the flat arrays the rejection is about 3 ns per pair.

## C++ / WebAssembly

Question: which part would gain 1.3 times in total speed, with equal results?

1. Share of the geometry. After the changes `overlaps` is called about 270 times per tick in the town, and only about
   10 of these calls (3 to 4 %) get to the box test. The box test costs about 60 ns in JavaScript (mostly four
   `sin`/`cos`), so the whole narrow phase is below 1 microsecond of about 500 microseconds per tick. Broad phase:
   a scalar WebAssembly loop (zig c++, `-O3`, no fast-math, no fused multiply-add) does 170 x 225 position tests in
   31 microseconds against 119 to 140 for JavaScript (4 times faster, 43 microseconds with the copy of the positions
   into WebAssembly memory), but in the real run this test is now about 8,000 pair tests per tick, 20 to 30 microseconds
   in JavaScript, 2 to 5 % of the tick. Even at zero cost the total gain is 1.02 to 1.05 times.
2. Crossing the border (measured): JavaScript calls WebAssembly in 5 ns (empty call), a call with one sin 8 ns;
   WebAssembly calls a JavaScript import in 14 ns. A whole step needs only a few calls, so the crossing is not the
   problem. The problem is that the remaining time is object logic: each tick reads and writes about 300 JavaScript
   objects with 20 to 40 fields, walks lanes, builds poses and takes decisions in many small functions. Moving that means
   porting the state into linear memory and all code that reads it (renderer, recorder, scenario, ROS, gym), not a kernel.
3. Equal results are the harder point. The sine, cosine and atan2 of V8 and of the C library in WebAssembly (musl, as
   used by wasi) are not the same function. Measured on 1,000,000 random arguments in [-10, 10]: `sin` differs in 7,156
   cases, `cos` in 9,552 (about 0.7 and 1.0 percent, last bit), `atan2` in none. Any port that must give bit-identical
   hashes has to take the trigonometry from JavaScript (14 ns per call across the border instead of 7 ns inside) or
   carry V8's own algorithms along. The simulator uses these functions in every pose.
4. Result: no part reaches 1.3 times. The geometry kernels are already below 5 % of the tick, the parts that remain are
   object logic. No WebAssembly module was built into the project. The kernels and the benchmark are in the scratch
   folder only (deleted). If the number of actors rises by a factor of 10 or more (a few thousand cars), the broad
   phase would be worth a second look, then with a grid first.

CPU side of the sensors (LiDAR, radar, picture read-back, labels): the scans run on the graphics card
(`lidar.js`, `readRenderTargetPixelsAsync`), the CPU only waits for the read-back, and they need a browser to be
measured (`tools/sensors111-perf.mjs`). There is nothing to measure in plain Node, other agents work on the sensors
(0.113), so no file there was touched.

## What limits the speed now

Last profile of the town (line level, before the last small steps): `norm`/`delta` 12 % (about 8,000 pair
tests per tick; a gap prefilter was added afterwards), the spread copy `{...p}` of a person in `moveWalkers` 5 % (slow
because 33 of 35 people have lost their fast properties through `delete` in `footfall.js`), `hit` 5 %, the cross
traffic mover `moveCrossTraffic` (object copy `{...c}`, the `[ego,...cars].some` closure) 5 to 10 %. Site worlds
(instrumented, Little Germany): `moveWalkers` about half of the tick (gait, place on the edge, `choose`, standing
around cars), `nearestThreat` about 29 % of the car part (about 20 survivors per call, each with trigonometry),
then `corridor`, `seat`, `bend`, `change`. Ideas for the next step, each needs care with equality:
a neighbour list per car for `nearestThreat`, caching `cycleLength` per body, an array-of-numbers pose for the cars so
that the objects are touched once per tick.

## How to repeat

* Hash tests: `node --import ./tools/test-scene.mjs --test tests/speed113.test.mjs`.
* Speed: `tools/speed112.mjs` as before; for old against new, run both trees alternately in one process and compare the
  minimum per chunk (the load of other jobs changes single runs by a factor of two).
