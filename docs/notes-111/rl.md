# RL gym 0.111 (topic `rl`)

`stage/` in this note is the former working copy. It is installed and removed; the same files are now in the project root.

Files: `src/rl-core.js` (networks, optimiser, six algorithms), `src/rl-env.js` (tasks, observations, actions, rewards, vector envs, training loop),
`src/rl-worker.js` (module worker), `src/rl-lab.js` (panel + CSS string), `src/policy-lane.js` (+ any other `src/policy-*.js`), `src/tanitrl.js` (appended `rl111()`),
`tanitrl.py` (appended `TanitVecEnv`, `TanitTaskEnv`, id `TanitRL-v1`), `tools/gym-worker.mjs`, `tools/rl-run.mjs`, `tools/rl-evidence.mjs`, `tools/rl-ship.mjs`,
`tools/rl-plot.py`, `tools/train111.py`, `tests/rl111.test.mjs`, `tests/check-gym.py` (new section appended), evidence in `docs/notes-111/rl-evidence/`.

## 1. Review of what existed (0.110)

Honest list, from reading `src/tanitrl.js`, `tanitrl.py`, `tests/rl98.test.mjs`, `tests/tanitrl.test.mjs`, `tests/check-gym.py`, `docs/iteration-96.md` and the wiring in `main.js`/`flow.js`/`rl-replay.js`.

What is good and stays untouched: a deterministic episode core (`episode(options)`) that steps the real simulator, 31 named observation columns, a Gymnasium
`TanitRL-v0` that gets `terminated` (success, collision, red light, off route) and `truncated` (time limit) right, ten named reward terms with per step `info.parts`
that sum exactly to the reward, a trace format with replay (`rl-replay.js`) that re-creates an episode tick by tick, and a passive `rewardMonitor` for the run graph.

What limited it:

* One fixed observation vector (31 numbers), one fixed action triple `[steer, pedal, gear]`, one fixed step repeat. No lidar, raster, neighbour list, lane preview, no discrete or high level actions.
* Reward "models" were only the ten fixed terms with a weight 0..100 each (`weights`, no negative weights, no custom terms, no presets, no shaping, no constraint costs, no Lagrangian).
* Six scenes of the original town and the garage only. None of the new site worlds (ring, race track, service area, off-road park, NCAP city) with real tyre dynamics.
* No learning code at all in the repository. Python users needed their own PPO. No vectorised stepping: one Node process per environment (the check script runs two `SyncVectorEnv` workers).
* No domain randomisation, no curriculum, no behaviour cloning from the built-in pilot, no constrained RL.
* `tanitrl.py` expects `tools/gym-worker.mjs`, which did not exist in `stage/tools` (it exists only in the installed project `tools/`). A superset is now in `tools/gym-worker.mjs`.
* `tests/rl98.test.mjs` and the Python replay check need `stage/vendor` and `stage/evidence`, which the stage copy does not have: they fail in `stage/` for that reason (they pass in the installed project: 3/3). `tests/tanitrl.test.mjs` passes in `stage/` (6/6) and the three old Gymnasium checks of `check-gym.py` pass (parking, valley, signal) with the new worker.
* Nothing in the browser could train. The app only had the dashboard channel and the replay of finished traces.

Old protocol: unchanged. `episode`, `settings`, `rewardMonitor`, the ops `reset`/`step`/`close` of the worker and `TanitRL-v0` behave as before. Only new exports were appended.

## 2. Architecture

```
rl-core.js   MLP (tanh/relu, flat Float64 params) + Adam + Norm + rng + PPO SAC TD3 DQN CEM ES, one interface
rl-env.js    sim.js (createSim/step/sitePilot, both worlds)  ->  tasks, obs sets, action sets, reward terms, vec env, Trainer, evaluate
rl-worker.js Trainer in a module worker, messages episode/update/eval/policy/agent/done
rl-lab.js    panel: runs, curves, reward sliders, export, "Drive this policy"
```

Pure modules: no DOM, no `Math.random`, no clock. A seed fixes every number (agents, environments, domain randomisation). Both Node 24 and the browser import them.

### rl-core.js

`create(name,{obs,act,config,seed})` with name in `ppo sac td3 dqn cem es` returns an agent:

| member | meaning |
|---|---|
| `act(obs,explore=true,env=0)` | action array in [-1,1], or an index for discrete agents. `env` is the slot of a vector env (PPO and CEM/ES keep per slot trajectories). |
| `observe({obs,action,reward,next,terminated,truncated,env})` | one transition. `truncated` bootstraps, `terminated` does not. |
| `update()` | returns stats when a gradient step happened, otherwise `null`. Call it after every `observe` (off-policy agents do `utd/every` steps per call, PPO waits for `nSteps`, CEM/ES for a full generation). |
| `stats` | steps, episodes, updates, losses, entropy, KL, alpha, epsilon, generation ... |
| `save()` / `load(state)` | exact (float64 base64), checks algorithm and sizes, JSON safe. |
| `policy()` | standalone deterministic description `tanitrl-policy/1` (float32). `makePolicy(spec)` runs it, `quantize(spec)` makes int8. |
| `pretrain(X,Y)` | behaviour cloning of the policy network (continuous: tanh/linear regression, discrete: cross entropy). |

Algorithms: PPO (GAE, clip, value net, entropy bonus, KL early stop, running observation and reward scaling, Gaussian or categorical policy, truncation bootstrapping, lr annealing),
SAC (twin Q, target nets, tanh squashed Gaussian, learned temperature), TD3 (twin Q, target policy smoothing, delayed actor), DQN (double, dueling option, Huber, epsilon schedule, hard or soft target),
CEM and ES (population search on the flat parameters of a deterministic policy, mirrored sampling and rank shaping for ES). `defaults(name)` returns the hyperparameters for forms.
Other exports: `MLP, Adam, Norm, rng, fitBC, enc/dec, makePolicy, quantize, dequantize, names, ALGOS`.

Gradient checks (finite differences, in `tests/rl111.test.mjs`): MLP weights and inputs (tanh, relu, activated output), PPO loss with clipping and entropy (Gaussian and categorical, policy, value, log std),
SAC critic and reparametrised actor through the tanh squash, TD3 critic and actor, DQN plain and dueling (and exact folding of the dueling heads into one MLP).
A deliberately wrong sign in the SAC actor gradient makes the test fail (checked).

Speed (one core of this machine, 64x64 nets, batch 64): PPO about 1.2k env steps/s including the simulator, SAC/TD3 about 5 to 8 ms per update. Plain JS loops over `Float64Array`; no WASM, no SIMD.

### rl-env.js

`makeEnv(task,{obs,action,reward,random,horizon,repeat,seed,curriculum,difficulty,control})` returns

```
env.reset({seed,difficulty}) -> {observation:Float32Array, info}
env.step(action)             -> {observation,reward,terminated,truncated,info}
env.spaces   {observation:{shape,names,sets}, action:{type:'box'|'discrete',shape|n}}
env.presetWeights, env.actionSet, env.pilotAction(), env.attach(sim), env.drive(policy) -> (sim)=>cmd
```

`terminated` is a task outcome (goal, collision, left the road, stalled, parked ...), `truncated` is the horizon. Stepping after the end throws until `reset`. Invalid or non finite actions throw and do not advance time.
`info` holds `terms` (every weighted term, sums exactly to `reward`), `raw` (unweighted), `cost`, `success`, `reason`, `speed`, `offset`, `gap`, `jerk`, and at the end of an episode
`info.episode` = return, cost, length, success, reason, mean_speed, rms_jerk, rms_lat_acc, min_gap, max_offset, contacts, min_ttc, distance, energy, per term sums and task specifics.

Tasks (`taskNames()`), all on `createSim` of the site worlds, 10 Hz control (`repeat` 6 ticks) unless said:

| task | world | what | success | pilot |
|---|---|---|---|---|
| `lane_keep` | Ring Motorway, no traffic | keep the lane at about 15 m/s for 400 m, random start speed, steering kick at the start | 400 m | `sitePilot` |
| `follow` | Little Germany, traffic, signals | follow traffic, stop at red, 350 m | 350 m, no red light | `sitePilot` |
| `highway` | Ring Motorway with traffic | 900 m at 18..26 m/s start, counts overtaken vehicles (`pass`) | 900 m | `sitePilot` |
| `park_parallel` | any free parallel bay of the ring world | start 10..18 m before the bay, gear action | parked in the bay 0.8 s | `startParking` + `parkPilot` |
| `park_bay` | free perpendicular bays | same | same | same (see limits) |
| `race` | Tanit Ring | 700 m along the racing line | 700 m, off track < 1 s | `racePilot` |
| `drift` | drift pad | hold slip angle at radius 22 m for 12 s, ESC off | 12 s held | `driftPilot` (see limits) |
| `trail` | Off-road Park | forest trail 250 m, rough ground | 250 m | `trailPilot` |
| `ebrake` | NCAP City straight | stopped car ahead, entry 8..22 m/s | stop >0.2 m before it | rule based AEB |

Merge and overtake: `highway` has overtaking by traffic (and `lane` action set lane changes) but no ramp geometry; there is no dedicated merge scenario.

Observation sets (`obs:[...]`, concatenated, `env.spaces.observation.sets` has the offsets): `state` (16: speed, lateral speed, yaw rate, steer, accel, last pedals, lane offset, heading error, lane width, limit, lead gap, closing speed, light, distance to stop line, slip),
`lane` (lane centre ahead at 6 distances, in the ego frame), `goal` (task specific: bay pose, race line speed profile, drift frame, trail pose), `neighbors:K` (K nearest road users), `lidar:N` (N rays, 40 m, cars, people, objects, solids), `raster:G` (G x G top view, occupancy and drivable).
Action sets (`action:'continuous'|'pedals'|'discrete'|'lane'` or `{set,gear,authority,steer,pedal}`): continuous `[steer,accel]`, pedals `[steer,throttle,brake,handbrake]`, discrete (steer bins x pedal bins), lane decisions (keep, left, right, faster, slower, stop on top of the lane follower). `gear:true` adds the reverse axis.
Steering is scaled by `steerScale` of the task (0.2 to 0.6 of the lock) and low pass filtered (`smooth`); both are documented task properties, not hidden: without them uniform exploration noise destroys the car in a second.

Reward models (`reward:{preset,weights,shaping,costs,lagrangian,scale,clip,terms}`): weighted terms from a registry (`registerTerm(name,fn,{cost})`; `termNames()`): progress, speed, lane, heading, jerk, steer_rate, lat_acc, headway, collision, offroad, overspeed, red_light, time, energy, pass, fail, success, plus task terms (goal_dist, goal_head, park_speed, line_dev, vprof, slip, drift_angle, drift_radius, drift_speed, trail_dev, rough, ttc, stop_gap).
Presets `safe comfort sport parking drift eco` (a task uses the ones that make sense for it, the others fall back). `weights` override single terms, also negative. `shaping:{potential:'goal'|fn,gamma,weight}` adds `weight*(gamma*phi(s')-phi(s))` as the term `shaping` (potential based, policy invariant).
Constraint costs: terms flagged `cost` accumulate in `info.cost`; `lagrangian:{limit,lr}` (or a shared `Lagrange` object) subtracts `lambda*cost` as the term `lagrangian` and updates lambda per episode.
Domain randomisation `random:true|{friction,mass,delay,noise,traffic,rain}` (ranges); `makeVecEnv(task,opts,n)` steps n envs with same step auto reset (`info.final_observation`); `Curriculum` (`difficulty` 0..1 is used by the tasks: kick size, speed range, traffic density, start offsets);
`expertDataset(task,opts,{episodes})` runs the built-in pilot and records `(observation, action)` for `agent.pretrain`; `Trainer(agent,venv)`, `evaluate(task,opts,policy,{episodes,seed})`, `summarize`, `randomPolicy`, `driverFromPolicy(spec,task,opts)`.
`control:'pilot'` lets the built-in pilot drive each tick (the baseline in the evidence).

### rl-worker.js, rl-lab.js

`new Worker(new URL('./rl-worker.js',import.meta.url),{type:'module'})` works with `server.mjs` as it is (flat `src/*.js`, `text/javascript`). Messages: in `start|pause|resume|stop|eval|policy`, out `hello|ready|episode|update|progress|eval|policy|agent|done|error`.
`rlLab({getSim,drive,toast})` returns `{el,open,close,toggle,runs,start,stop,play,exportPolicy,load,css}`; the CSS string is `rlLabCSS`. Verified in headless Chrome at 1280x720 (`rl-evidence/rl-lab-1280x720.jpg`): live training in the worker, curves, term bars, run table, buttons all visible without scrolling the page.

## 3. Integration steps for the lead (nothing of this is applied)

1. `index.html`: in `<nav>` add `<button id="rlLab" title="Reinforcement learning lab" aria-label="RL lab">RL</button>`.
2. `main.js` imports: `import {rlLab,rlLabCSS} from './rl-lab.js'`.
3. After `toast` is defined (line ~71) and the DOM exists:
```js
const css=document.createElement('style');css.textContent=rlLabCSS;document.head.append(css)
let rlDriver=null
const lab=rlLab({getSim:()=>sim,toast,drive:fn=>{rlDriver=fn;if(mode!==0)setMode(0)}})
document.querySelector('main').append(lab.el)
on('rlLab',()=>lab.toggle())
```
4. In `drive()` (line ~783) as the first statement: `if(rlDriver&&!replay&&sim.site)return rlDriver(sim)`. Clear it where the user takes over: at the top of `setMode(m)` (`rlDriver=null` if `m!==0`), in `reset()`, and when a key in `keys` is pressed (`rlDriver=null`).
5. `package.json` `test` script already globs `tests/*.test.mjs`, so `rl111.test.mjs` runs (about 21 s). `server.mjs` needs no change.
6. Python: `pip install gymnasium numpy` (as before); torch or stable-baselines3 only for `tools/train111.py`. `gym.make("TanitRL-v1",task="lane_keep",reward={"preset":"safe"})`, `TanitVecEnv("lane_keep",8)`.
7. Optional shipping: `tools/rl-ship.mjs <run.json> <name>` writes `src/policy-<name>.js` (int8, provenance header).

Things I need from your files (no edits made):
* `body.js spec(e)`: use `(e.massScale??1)` for `m` so mass randomisation works. The env sets `ego.massScale`; today it has no effect (friction, delay, noise, traffic and rain do work). **Done by the lead.**
* `kerb-park.js startParking/planBay`: returns null for some bays in forward mode (`straight<-.3`); `park_bay` pilot then stalls at 8.8 m (seed 3). `park_parallel` pilot works.
* `race.js driftPilot`: on the drift pad it reaches the flick/hold phases but the slip angle stays below 0.1 rad and the car drives a plain circle (it did hit the barrier when started on the track itself). I could not make it reach a held drift, so `drift` has no working baseline. **Done by the lead:** the pilot was rebuilt and holds about 35 degrees.
* `createSite`: `cfg.start` is honoured only with `x` set; `{lane,m}` alone is ignored. I use `{x:0,lane,m}` and `{x,z,h}`.
* `sim.story` hooks exist but nothing provides NCAP scenarios; `ebrake` builds its target car itself (still, pinned, `parked`).
* Contact counting: a light barrier touch counts as a contact and ends the episode (`collision`), also while sliding on grass.

## 4. API reference

See section 2. Quick start:

```js
import {create} from './rl-core.js'
import {makeVecEnv,Trainer,evaluate} from './rl-env.js'
const venv=makeVecEnv('lane_keep',{seed:1,reward:{preset:'safe'}},4)
const agent=create('ppo',{obs:venv.spaces.observation.shape[0],act:2,seed:1,config:{initStd:.3}})
const tr=new Trainer(agent,venv,{onEpisode:e=>console.log(e.return,e.success)});tr.run(100000)
evaluate('lane_keep',{seed:1},agent,{episodes:20})   // {success, return, mean_speed, rms_jerk, min_gap, ...}
```
Python: `tools/train111.py --algo ppo|sac|sb3-ppo|sb3-sac --task lane_keep`.

## 5. Limits

* Lane keeping needed three environment decisions that are part of the task definition: smaller steering authority, steering low pass, tracking rewards that only count while moving plus a `fail` term. Without them every algorithm settled on standing still or crashed in the first second (seen in early runs).
* Speed: lane keeping about 1.7k env steps/s in Node, race 1.7k, parking 2k+, town with traffic about 150 (`follow` is slow). One simulator per process; vector envs are sequential inside one process, use several processes for throughput.
* `follow`, `highway`, `trail`, `park_bay` are implemented and smoke tested (episode runs, rewards sum, pilot drives), but no learning evidence is claimed for them.
* The `lane` action set steers with the built-in lane follower, so it is a decision layer, not a driver.
* "Drive this policy" works for tasks that can attach to a running simulation (lane_keep, follow, highway, race, trail, drift) in the site worlds. It does not work in the original town (the policy needs the site lane network) and not for ebrake and the plain parking tasks (they set up their own scene). `park_guided` puts the car in front of a free bay first.
* The browser trains single threaded per worker, slower than Node because of JIT limits and 4 evaluation episodes per checkpoint run inside the worker (a few seconds, the curves pause then).
* int8 quantisation was exact enough for the shipped lane policy (20 episodes: 100% success before and after, rms jerk 1.15 both).
* Weather is rain only (grip); no snow in the randomiser.

## 6. Evidence (all in `docs/notes-111/rl-evidence/`)

Setup: Node 24, one core per run, below normal priority, at most 8 processes. Runs: `tools/rl-evidence.mjs` (`runs/*.json` hold learning curves, evaluations every N steps on fixed seeds, wall time, the final policy,
and the baselines evaluated on the same 20 seeds 90000..90019: built-in pilot driving by itself, and a uniformly random policy). Charts: `tools/rl-plot.py`. Numbers: `summary.json`.
Success = the task goal reached (see table in section 2), final = 20 fixed-seed episodes of the greedy policy. Return is under the preset used by the run, so the pilot's return is not comparable to a learner's (the pilot does not optimise it).
Everything that failed is listed, nothing was dropped after the fact. Runs that I replaced after finding an environment problem are kept in `runs-superseded/` (ebrake v1: the policies learned to swerve out of the lane instead of braking, so I made steering authority tiny and the penalty for leaving the lane large; parking v1: the random gear axis made the car brake all the time, gear now needs < -0.5).

### 6.1 Lane keeping, six algorithms, three seeds each (`lane_keep-learning.png`)

| algorithm | steps | success per seed (20 eps) | mean return | speed m/s | rms jerk | wall time |
|---|---|---|---|---|---|---|
| PPO | 100k | 1, 1, 1 | 768 | 11.8 | 1.20 | 81 s |
| SAC | 60k | 1, 1, 1 | 585 | 14.4 | 19.1 | 540 s |
| TD3 | 60k | 1, 1, 1 | 366 | 24.7 | 6.9 | 421 s |
| DQN (15 discrete actions, double) | 100k | 1, 1, 1 | 572 | 15.9 | 20.5 | 280 s |
| CEM (pop 32) | 150k | 0.85, 0.25, 0.40 | 669 | 10.0 | 32.6 | 76 s |
| ES (mirrored, pop 32) | 150k | 1.0, 0.0, 0.05 | 662 | 11.0 | 5.4 | 79 s |
| built-in pilot | | 1.0 | | ~24 | 1.4 | |
| random policy | | 0 (every episode ends in a crash within a few steps) | -80 | | | |

PPO, SAC, TD3 and DQN learn the task on all seeds; PPO is the cheapest and by far the smoothest (jerk below the pilot's 1.45). SAC and DQN drive with bang-bang pedals (jerk 19 to 20). TD3 learned to drive fast (24.7 m/s vs a 15 m/s target): its reward is lower, it solves the task but not the intended speed.
CEM and ES are noisy: with 3 seeds each only one or two seeds end up reliable. The evaluation is 5 episodes per point, so curves of single seeds are jumpy; the final numbers use 20 episodes.
Torch (`tools/train111.py`, clean PPO and SAC, plus stable-baselines3 PPO, seed 1, `rl-evidence/torch/`): torch PPO 120k steps success 1.0, 15 m/s, jerk 1.9, 133 s (4 envs); torch SAC 50k steps success 1.0, jerk 25, 331 s; SB3 PPO 100k steps success 1.0, jerk 9.9, 98 s.
The torch policies were exported (`*.policy.json`, format `tanitrl-policy/1`) and re-evaluated by the JavaScript `makePolicy` on the JavaScript environment: both 20/20 successes, no contact (so the format, the observation and action definition match between Python and JS).

### 6.2 Reward ablation (same algorithm, same seeds, only the reward model differs)

PPO on `lane_keep`, 3 seeds each, presets safe / comfort / sport (`reward-ablation.png`):

| preset | success | mean speed | rms jerk | rms lateral acc | max lane offset |
|---|---|---|---|---|---|
| safe | 1.00 | 11.8 m/s | 1.20 | 0.40 | 0.82 m |
| comfort (as defined: jerk 1.2, steer_rate 0.8, lat_acc 1.0) | **0.00 (failed on all 3 seeds)** | 4.1 | 15.6 | 1.08 | 0.95 |
| comfort retuned (jerk 0.4, steer_rate 0.3, lat_acc 0.4), run after the failure | 0.93 | 12.9 | 1.06 | 0.40 | 0.81 |
| sport | 0.98 | 14.6 | 1.87 | 0.49 | 0.90 |

Measured behaviour differs in the expected direction between safe and sport (+23 % speed, +56 % jerk, +21 % lateral acceleration). The first comfort preset was too punishing: in all three seeds PPO settled on standing still until the stall rule ended the episode (reason `stalled` in 146 of the last 200 episodes), so there is no comfort result for it. The retuned comfort preset is not distinguishable from safe in this task (jerk 1.06 vs 1.20 is inside the seed spread).
Distances: lateral offset is the distance measure of `lane_keep`; it does not separate the presets (0.8 to 0.95 m). I did not get a car-following ablation (the `follow` task is too slow, 150 steps/s).

Second ablation, `ebrake` (PPO, 3 seeds per preset, `reward-ablation-ebrake.png`): safe 3/3 and sport 3/3 stop (final gap 23.7 m and 22.4 m, rms jerk 19.0 and 18.7, speed 7.9 and 8.2), **comfort fails 3/3** (it does not brake: speed 22 m/s, collision). So presets safe and sport are nearly the same there, the comfort weights again beat the learner. The shipped braking policy stops 23 m before the target: it brakes too early because the `stop_gap` bonus is small, I did not tune this further.

### 6.3 PPO and SAC on racing, parking

* `race` (700 m of the Tanit Ring racing line, sport preset). First round, always from the same start: PPO 300k steps 0/2, PPO 1.5M steps 1/2, SAC 100k steps 0/2. The one policy that succeeded had learned one part of the ring and left the track elsewhere. Second round (`race-ppo-ringbc-s1..3`): starts at a random place of the ring with 0 to 22 m/s, two ego models, 24 cloned pilot episodes first, 3M steps, 4 envs: **success 1.00 / 0.90 / 1.00** over 20 episodes, 24.5 to 28 m/s, about 20 minutes each on one CPU core. The shipped seed 1 drives 70 s on the ring in the app from standstill or 8 m/s with three ego models: 0 contacts, 0 s off the track, up to 180 km/h.
* `drift` (`drift-ppo-driftbc-s1..3`): solved after the drift pilot was rebuilt (`race.js driftGains`). Cloning plus PPO, 1.5M steps: **success 1.0 for all three seeds** in about 220 s, slip angle about 35 degrees.
* `park_parallel` without a planned path: PPO 300k steps (2 seeds), PPO with 25 cloned episodes (2 seeds), SAC 100k and 200k steps: **no run parked**. The plain runs settle on standing still near the start. This task is still not solved.
* `park_guided` (new): the planner of `kerb-park.js` gives the legs, the policy learns the wheel and the pedals, the gear follows the leg. PPO 600k steps with 8 cloned episodes: 0.70 / 0 / 0.30. A longer PPO run with a leg bonus was at 0 after 900k steps and was stopped. **DAgger** (`dagger()` in `rl-env.js`, 22 rounds of 14 episodes, about 70k labelled states, 9 minutes): **0.90 / 0.95 / 0.80**. The failures are light touches of a parked neighbour.
  In the app (three areas, three seeds each) the shipped seed 2 parks 9 of 9 times without a contact when a neighbour bay is empty, which is what "Drive" chooses if it can. With both neighbours occupied it still ended inside the bay in 9 of 9 runs, but touched a neighbour once in 6 of 9. The planner did not touch in the two areas where the policy did.

An important defect was found on the way: `drive()` did not call the `tick` and `adapt` hooks of a task, so a policy saw other observations in the app than in training. Race policies left the track for that reason. It is fixed and covered by a test.

Wall time and cost: SAC/TD3 are 5 to 7 times slower than PPO per environment step in JavaScript (update cost, not the simulator).

### 6.4 Shipped policies

| file | algorithm | task | measured (20 seeds, int8 weights) |
|---|---|---|---|
| `src/policy-lane.js` | PPO seed 2, 100k steps, 75 s | lane_keep | success 100 %, 11.0 m/s, jerk 1.14, 0 contacts (float32 and int8 identical) |
| `src/policy-race.js` | PPO after cloning, seed 1, 3M steps, 20 min | race | success 100 %, 28.2 m/s, jerk 6.8, 0 contacts, whole ring |
| `src/policy-drift.js` | PPO after cloning, 1.5M steps, 4 min | drift | success 100 %, 10.7 m/s |
| `src/policy-park.js` | DAgger seed 2, 22 rounds, 9 min | park_guided | success 95 %, one light contact in 20 |
| `src/policy-brake.js` | PPO seed 1, 100k steps | ebrake | success 100 %, stops 23.5 m before the car, 0 contacts |

Each is `export default {name,title,task,env,provenance,policy}` with the provenance also in the header comment; about 10 KB. Choosing the best seed of a group was done by final return (lane: seed 2 of 3); race: seed 1 of 3 by speed; parking: seed 2 of 3 by the test in the app.
Generalisation is poor: the lane policy drives the Ring Motorway but crashes on NCAP City and Little Germany (different lane widths, junctions and traffic), and it only knows the observations of that task.

### 6.5 What is checked by `tests/rl111.test.mjs` (16 tests, about 21 s)

Gradients of every network path, determinism of all six algorithms, save/load equality (exact for agents, 1e-3 for float32 policies, int8 within 0.15), a learning test on a tiny task for all algorithms (every algorithm above -10 against -25 for random), API conformance of all nine tasks (reset before step, invalid actions, terminated vs truncated), seeded determinism, reward terms sum to the reward for all presets, user weights, shaping, Lagrangian, scale and clip, costs and the Lagrange multiplier, domain randomisation, vector env auto reset, curriculum, observation/action sets, `registerTask`, behaviour cloning, every task with its pilot, shipped policies drive without contact and as `(sim)=>cmd`.
`node --test tests/rl111.test.mjs`. Old tests: `tests/tanitrl.test.mjs` 6/6 in `stage/`; `tests/rl98.test.mjs` 3/3 in the installed project and cannot run in `stage/` (no `vendor/`, no `evidence/` there); the old Gymnasium checks of `tests/check-gym.py` pass (parking, valley, signal); the new section (TanitRL-v1 conformance with `check_env`, vector env) passes with `gymnasium 1.2.3`.
