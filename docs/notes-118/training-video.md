# Training video "SuperMimic": what it is, what we can use, and a plan for one extendable policy (notes 118)

Date of the work: 2026-12-24. Nothing was trained or run for this note. The only files written are in `docs/notes-118/`.

How to read this note: every section keeps three things apart.

- **Video** = what the video says.
- **Paper** = what the paper or the project page says (I read them).
- **Conclusion** = my own opinion, estimate or guess. Estimates carry the word "estimate", guesses the word "guess".

## 0. Short answer

| Question | Answer |
|---|---|
| What is the method? | Train a small neural "world model" that predicts the next state of the robot. Train it together with the policy, from the data the policy collects in a normal simulator. Then improve the policy by sending the reward gradient straight back through the world model over 32 imagined steps (a critic covers what comes after). |
| Is it "very efficient with low compute"? | Yes for what it tests: tracking up to 129,514 mocap clips of a free-standing robot on flat ground. The compute is 3 hours on one H100 (80 GB), not "low" for a 4060 with 8 GB. |
| Is it new? | The combination at this scale, plus a real G1 robot, is new. Gradients through a learned model are old (SHAC, SuperTrack, ControlVAE, PWM and others, all named in the paper itself). The video calls it "novel" without saying this. |
| Does it solve our problem? | No. The paper says it has no object interaction and no terrain. Our halls are all about objects: door, latch, wheel, flap, plug. |
| What do we take? | Three ideas, section 4. The most useful one for us is the shared latent plus frozen decoder with one new encoder per task. It is a way to add tasks without forgetting. |
| First experiment | A 20-minute test whether a small world model predicts our contact-rich task well enough. Section 9. |

## 1. What I could and could not see

| Item | Status |
|---|---|
| Title, channel, date, description, chapters | Read from the YouTube page (built-in browser, no sign-in, no cookie banner needed). |
| Transcript | Read in full (108 segments, auto-generated English). Quoted only by paraphrase below. |
| Frames of charts | **Not looked at.** I did not take screenshots. The charts shown are Figures 2, 3, 4, 5 of the paper. I read the numbers from the paper text, not the images. |
| Paper (arXiv PDF v3) | Read as text: method, tables of hyper-parameters, limitations, appendix. Figures as pictures were not seen. A table of network sizes came out garbled in text extraction. |
| Project page | Read (summary through a fetch tool). |
| Code repository | Only the README page read online. No code downloaded or run. |
| Continual-learning sources | Mostly abstracts and search snippets. Marked below where I did not read the full paper. |

Video facts: title "How a World Model Trains a Humanoid Robot in 3 Hours on 1 GPU (SuperMimic Explained)", channel Issam Alzouby | iBionic, published 2026-12-22, length 13 min 57 s, about 2.7 thousand views when I looked. The author says he is not one of the paper's authors. URL: https://www.youtube.com/watch?v=PYSHcBntD84

## 2. What the video says (my words)

Chapters in the description: 0:00 hook; 0:55 why copying a motion is hard; 1:35 reinforcement learning in a simulator; 2:10 what NVIDIA's SONIC cost; 2:44 the idea; 3:18 what a world model is; 4:32 training both together; 5:27 how the controller is built; 6:01 why differentiable matters; 6:50 keeping predictions from drifting; 8:06 results; 8:36 is the SONIC comparison fair; 9:08 where the savings come from; 9:54 scaling to 264 hours; 10:36 the 129,000 clips; 11:13 real robot; 11:40 limits and cost; 13:08 his own plans.

Main claims, in order:

1. SONIC needed 128 L40 GPUs for a week (about 21,000 GPU-hours). SuperMimic beats its score in about 3 hours on one GPU.
2. Robots share the same body and physics for all motions, so one learned model of "what happens next" can serve all motions.
3. The world model is a plain MLP. It predicts 8 steps on its own predictions and is corrected at every step.
4. Loop: run the policy in MuJoCo, fit the world model on the data, freeze it for a while, improve the policy, repeat.
5. Controller: several encoders (motion, velocity) go into one shared latent (32 numbers) and one shared decoder.
6. The world model is differentiable, so the reward gradient goes through the predicted states. PPO only estimates it from samples.
7. Only 32 imagined steps (about 0.64 s at 50 Hz), the critic covers the rest. Without critic, 16 steps or fewer fail.
8. Against PPO under identical settings: higher return on 1 GPU in just over 1 hour than PPO with 8 GPUs in 18 hours.
9. Savings come from: faster rollouts (10 times, up to 62 times at 64,000 environments), better gradient (64 times fewer imagined steps), and a world-model error that stays flat from 1 to 264 hours of data.
10. 129,000 clips: SONIC fails 179, SuperMimic 25, and 0 after 9.8 hours on two GPUs. The author says these are training motions.
11. Real G1: skipping jump, side roll, 360 flip, one tracker for all.
12. Cost: about 6 to 13 dollars for the 3-hour run. Limits named: H100 is not small, same-rule counting, simulation only, no rough terrain, no picking up things.

**Quality of the video (conclusion):** it is a fair explainer, not marketing. It states the main caveats (different hardware and data, own failure rule, training clips only, no terrain, no objects). It leaves out: single training seed in the encoder study, the world model is deterministic and trained without pushes, the controlled PPO comparison is on only 40 clips (2.45 h), and it does not say how this changes if your robot touches objects. One word in the transcript is wrong: it says "248 units"; the paper's table shows widths of 2048 (the table text was garbled in my extraction, so this is my reading of it).

## 3. What the paper says, checked against the video

Source: Liao, Shao, Long, Zakka, Horowitz, Abbeel, Sreenath. "SuperMimic: Scaling Humanoid Whole-Body Control with One Differentiable World Model". CoRL 2026 (oral). arXiv 2610.28480 (v3, 19 Nov 2026). https://arxiv.org/abs/2610.28480 , PDF https://arxiv.org/pdf/2610.28480 , project page https://supermimic.github.io/ , code https://github.com/HybridRobotics/supermimic (Apache-2.0 according to the README; built on mjlab).

| Point | Paper says | Matches video? |
|---|---|---|
| Simulator | MuJoCo Warp (GPU). 4096 simulator environments per GPU. H100 80 GB. | Video says only "MuJoCo". |
| World model fit | Windows of k = 8 steps, rolled forward on the logged actions, loss on state, reward, observation, termination (Eq. 1). Heads can also be analytic. Deterministic; conditions on the per-episode "sim context" (friction, joint offsets, torso mass centre). | Yes. |
| Policy update | H = 32 imagined steps from replay states, back-propagation through time, critic with GAE for the tail (Eq. 2, 3). Like SHAC, but with a soft "survival weight" instead of hard termination and no target network. | Yes. |
| Loop | Collect, fit model, improve policy, every iteration; replay buffer of 1000 steps per environment; both updated every iteration; model frozen only inside the policy backward pass. | Yes. |
| Networks | Dynamics model MLP of three layers with 2048 units (my reading of a garbled table). Motion encoder takes 10 future reference frames to a 32-number latent (tanh). Decoder takes the latent and the last 10 observations, outputs joint set-points. Critic (256, 128). | Yes, apart from "248". |
| Reward and data | BeyondMimic tracking reward (without self-collision penalty, joint-limit weight lowered). Data: 264.56 h of BONES-SEED (public part of SONIC's 611 h). | Yes. |
| Resets | "Return-based reset sampling": the motion is cut into 1 s bins; 50 % uniform, 40 % favouring bins with low return (softmax of minus 25 times return over maximum), 10 % following earlier weights. | **Not in the video.** |
| Main result | Beats SONIC's released checkpoint (score 0.90) in about 3 h on one H100. Ratios about 56 times in wall-clock and 7200 times in GPU-hours, stated as "more than 50 times" and "more than 1000 times". 3 h include the whole loop, not the evaluations. | Yes. |
| Fairness | Paper admits different data (2.3 times less), different GPU (H100 has 0.74 times the fp32 and 5.5 times the tensor-core peak of an L40), unknown utilisation. | Yes, video repeats it. |
| Controlled test | LAFAN1, 40 clips, 2.45 h. SuperMimic reaches 0.82 in 1.2 h on one GPU. PPO in the simulator with BeyondMimic settings ends at 0.60 (1 GPU), 0.70 (4), 0.72 (8) after 18 h. | Yes. |
| Speed | World model more than 10 times faster than MuJoCo Warp at 2k to 16k environments, 62 times at 64k. | Yes. |
| Gradient | With the same world model, PPO on imagined rollouts needs about 64 times more imagined steps to reach the best value. | Yes. |
| Scaling | 8-step prediction error stays between 0.007 and 0.011 from 1 to 264 h; compute to a target return grows slowly. | Yes. |
| Benchmark | 129,514 clips. SONIC fails 179 (all 44 flips, all 22 side rolls); SuperMimic 25 after 3 h, 0 after 9.8 h on two GPUs. Failure rule is SuperMimic's own; clips are training clips. | Yes. |
| Real robot | Four motions on a G1 (skipping jump, side roll, 90-degree flip, 360-degree flip). No success rates given in the text I read. | Video says "same tracker for every motion": yes. |
| Seeds | "Several seeds, very stable", but no variation shown. Encoder study: one seed per policy. | Not in the video. |
| Limits | Multi-interface training understudied; world model learns from simulator only; **flat ground only, no terrain or object interaction**. No root-velocity pushes (the deterministic model cannot capture jumps in state). | Partly. |

**What is really new compared with earlier work (paper plus my judgement):**

| Earlier work | Relation | Source |
|---|---|---|
| DeepMimic: PPO imitates a clip, one skill per policy | SuperMimic keeps the tracking idea, changes the learner | https://arxiv.org/abs/1804.02717 (from memory, not re-read) |
| BeyondMimic: tracking reward, per-motion experts, then distillation/diffusion | SuperMimic uses its reward and setup, replaces PPO by model-based gradients, trains one generalist instead of merging experts | https://arxiv.org/abs/2508.08241 (from memory; the paper cites it as reference 3) |
| SONIC: PPO on a cluster, one generalist | The comparison target | Paper reference 1 (Science Robotics 2026) |
| HOVER, OmniH2O, ASAP, residual policies | Different problems (one controller with several command modes; teleoperation; closing the sim-to-real gap; learning a correction on top of a base). I did not re-read them. SuperMimic is not a competitor to them; our own "correction of the plan angle" is a residual policy on a reference. | https://arxiv.org/abs/2410.21229 , https://arxiv.org/abs/2406.08858 , https://arxiv.org/abs/2502.01143 (from memory) |
| SHAC (short-horizon actor-critic through a differentiable simulator) | The actor-critic form comes from here | https://arxiv.org/abs/2204.07137 (from memory; cited in paper) |
| SuperTrack, ControlVAE, MoConVQ, SuperDyno, PWM, MAAC, Dreamer | Learned dynamics with analytic gradients for characters already exist | named in the paper's related work |
| Adaptive sampling of start points | Same family as the paper's return-based reset sampling | paper appendix D.1 |

**New in the paper:** one GPU, the scale (129k clips), loop with a jointly trained model and a shared latent for several goal types, real G1. **Not new:** back-propagation through a learned model, imagined rollouts, critic bootstrapping, tracking reward.

**Conclusion on the headline "more than 1000 times":** it compares a 168 h cluster run with a 3 h run on different data, hardware and (in the SuperMimic benchmark) the authors' own failure rule. The more trustworthy number is the controlled one: 1.2 h on one GPU against more than 18 h on eight GPUs, on 40 clips. Both are tracking of free motions on flat ground.

## 4. What is transferable to our engine

Our situation: about 12 plans of 18 s (not 129,000 clips), physics on the CPU with 100,000 steps per second at best, one 8 GB graphics card shared with other jobs, contact with a door latch, a wheel, and soon a flap and a plug.

| Idea | Transferable? | Why | Expected gain | How sure |
|---|---|---|---|---|
| A. Shared latent + one encoder per goal type + one shared decoder, new task = new encoder (the decoder is frozen) | Yes | Costs nothing in compute; it is a way to extend a policy without touching old tasks. Paper Appendix B: for a downstream interface "the return gradient passes through the shared decoder to that interface's encoder, with a stop-gradient on the decoder". | Forgetting of old tasks near zero by construction when the decoder is frozen. Limit: a frozen decoder may not be able to do a new contact skill; we need new capacity (section 5). | Medium. Works in the paper for velocity commands (a locomotion variant of the same body). Not shown for contact tasks. |
| B. Return-based reset sampling (1 s bins, 50/40/10 mix) | Yes, directly in `car_env.h` start of a try | We already draw 40 zones, difficult ones more often. The paper's rule is more exact (returns per bin, softmax with sharpness 25, 10 % memory so hard parts keep practice). Also good as the way to mix old and new tasks. | Small to medium: guess 10 to 30 % less time to the same success on the hard stages (flap, plug). | Low to medium (guess). |
| C. K = 10 future reference frames as the goal input instead of single frames | Yes, cheap | Our input has `ref`, `nxt`, `far` (three frames). A window gives the policy a view of what comes next, useful for plug approach and door timing. Costs more inputs, so check the 50 Hz browser cost. | Unknown; test as ablation. | Low. |
| D. Learned world model + back-propagation through 32 imagined steps with critic | **Only as a test.** | The gain comes from reusing every real step several times, and from 10 times faster rollouts. With CPU physics the real data is our limit, so a model that reuses it can help. But our task is full of discontinuities: latch opens at 12 N, door seal and end stop, finger contact, foot contact, plug click. The paper trained on flat ground with no object contact and without pushes. Our own door and wheel states would have to be predicted. | If it works: guess 2 to 4 times fewer real simulator steps for the body-only parts (walk, step, sit, drive); little or none on latch, flap, plug. Not 1000 times. | Low (guess, about 30 % that it gives any gain on the door stage). |
| E. Short horizon + critic (H = 16 to 32) | Only together with D | The paper's ablation shows a critic is needed for H of 16 or less. | Part of D. | Medium for the statement, low for our gain. |
| F. Scaling story (error flat from 1 to 264 h) | No | We have 12 plans, not 264 hours. The advantage "more motions cost almost nothing" does not apply. | None. | High. |
| G. Cluster-versus-single-GPU argument | No | Our hardware is a 4060 with 8 GB, and a world model of the paper's size (about 13 million parameters with three layers of 2048, my estimate from the widths) would be too slow. Use a smaller one (section 9). | | |

**Compute estimate for a world model on our card (estimate, all numbers rounded):** state about 130 numbers, action 31, context 10, so about 170 inputs. An MLP with three layers of 512 has about 0.7 million weights, which is 1.4 million multiply-add pairs, about 2.8 MFLOP, per step forward. Take 3 times for forward plus backward. A policy update with 4096 rollouts of 32 steps is 131,000 steps, so about 131,000 × 3 × 2.8 MFLOP ≈ 1.1 TFLOP. The 4060 has about 15 TFLOP/s fp32 peak; assume 30 % use, 4.5 TFLOP/s, and the card is shared. So about 0.25 s per policy update, plus about the same for the model fit (10 batches of 2048 windows of 8 steps = 164k steps). About 0.5 s per iteration, about 120 iterations per minute, about 2400 per 20 minutes. Speed of imagined steps (forward only, batch 16k): 16,384 × 2.8 MFLOP = 46 GFLOP per step, about 10 ms, so about 1.6 million imagined steps per second, which is roughly 16 times the CPU physics speed. That is in line with the paper's "more than 10 times". During the 0.5 s of one iteration the CPU can produce about 50,000 real steps (at 100,000 per second), so each real step would be reused about 130,000 / 50,000 ≈ 2.6 times in the policy update. This is the real bound on the gain: **a factor of two to four in real steps, if the model is good**. Guess, not a measurement.

## 5. Evidence on learning new skills without forgetting

| Method | What the evidence says | Cost | Source |
|---|---|---|---|
| Rehearsal with the old network as teacher (DAgger, self-distillation) | In our own tests (gym.md): copy from teachers gave 95.7 to 95.9 %, practice with the teachers kept 96.4 to 97.1 %, practice where teachers fade out fell to 80 %, and 30 minutes of plain further training in the page lowered the whole trip from 95.8 to 80.4 %. So **the pull to the old policy must stay**. | One more forward pass of the old network per state; no new files. | `docs/notes-115/gym.md` section 5 and 7; DAgger https://arxiv.org/abs/1011.0686 (from memory); policy distillation https://arxiv.org/abs/1511.06295 (from memory) |
| Continual policy distillation (incremental mixture of experts, task embedding, small replay, frozen parts) | On Meta-World: recovers about 85 to 98 % of the teachers; backward transfer +2.3 % in the 5-phase run against -11.0 % for replay alone, -17.2 % for EWC, -24.7 % for KL. Per task there are still big drops (for example pick-and-place 0.16 against 0.82). Manipulation, not humanoids. Abstract and a fetch summary only; I did not read all tables. | Experts grow; replay about 10 % of data. | https://arxiv.org/abs/2601.22475 |
| Progressive networks and LoRA columns for humanoid motion | "Continual Humanoid Motion Learning" (Similarity-guided LoRA-PNN): reports no forgetting by construction, up to 94.5 % fewer trainable parameters, 40.8 % less training time, G1 on real hardware. Only the abstract read; no forgetting number given there. | New low-rank modules per skill. | https://arxiv.org/abs/2610.04231 ; progressive networks https://arxiv.org/abs/1606.04671 (from memory); LoRA https://arxiv.org/abs/2106.09685 (from memory) |
| Humanoid continual tracking with consolidation | Extreme-RGMT: second stage constrains drift on learned motions while focusing on hard segments. No numbers in the abstract. | | https://arxiv.org/abs/2607.20110 (abstract only) |
| EWC, L2, PackNet | Continual World (robot arm, Meta-World tasks): PackNet best, EWC second; all methods weak on forward transfer; PackNet needs the task name at test time. In the distillation paper above EWC lost 17 points. | EWC needs a Fisher estimate. | https://arxiv.org/abs/2105.10919 ; EWC https://arxiv.org/abs/1612.00796 (from memory) |
| Task embedding / command only | A policy that only gets a task code and is trained further on the new task forgets, unless old tasks stay in the mix. | none | general experience, no source read |

**Conclusion:** for us the mission order is known and the phase is known, so the task name is always available. That removes the main weakness of parameter-isolation methods. Since our network is tiny (about 116,000 weights: 238×256 + 256×192 + 192×31, my count from gym.md), adding a new column of 64 units per layer costs about 45,000 weights and a few hundred KB: **LoRA saves almost nothing at this size, progressive columns are cheap.** The honest cost of columns is that the file grows with every skill group; we can merge later by distillation into a fixed network.

## 6. Architecture: one policy, tasks can be added

### 6.1 Inputs (238 now)

| Block | Content | Status |
|---|---|---|
| Body | joint positions, velocities, IMU gravity, last action, last 10 frames (as now, but check whether the 10-frame history is already in the 238) | existing |
| Goal (reference) | K = 10 future frames of the active plan (A/B test against `ref, nxt, far`) | change, ablation |
| Object state | door angle and latch, wheel angle, pedals, **slots for new objects**: flap angle and latch, plug pose in the port frame, plug in hand, cable tension, display value (state of charge) | slots are zero in tasks that do not use them |
| Task code | one-hot of the **skill group** (about 8 slots, reserved) | new |
| Critic extras | friction, motor strength, pushes, cable pull (now 10 numbers) | existing + cable |

Rule that makes extension exact: **new input columns are zero in all old tasks and their first-layer weights start at zero**. The old function does not change by a single bit. (Test: the output of the extended network on old tasks must be identical, within float rounding.)

### 6.2 Network

Trunk as now: 256 and 192 units, 31 outputs, 50 Hz. A new skill group k adds a **column**: 64 new units in layer 1 and 48 in layer 2, with these connections:

- new units read all inputs and all old units (lateral links, forward transfer);
- old units never read new units;
- the output gets an extra weight set from the new units, multiplied by a mask that is 1 only when the task code is group k (or later groups that want it);
- the old output weights and old units stay frozen.

Result: old tasks give the same actions as before, exactly. This is a small progressive network (Rusu et al.) with a task mask. The shared-latent idea of SuperMimic (A) is the alternative: replace the first layer by a goal encoder to 32 numbers and make a new encoder per skill. I recommend to try it as a second variant only. Reason: our hardest new skills (plug) need new motor features, and a frozen decoder cannot make them.

Critic: one value head per skill group, trunk free in the first stage only. The critic is not used in the browser, so it can grow without limit.

Browser size after four columns (estimate): 116,000 + 3 × 45,000 ≈ 250,000 weights ≈ 1 MB in fp32, 0.5 MB in fp16. 50 Hz cost about 2 times the present one.

### 6.3 How a new skill is added (recipe in 7)

1. Add the column and the input slots (zero).
2. Freeze all old weights.
3. Train only the new column (and new critic head) on the new task plus old tasks in the mix.
4. Accept or stop by the rule in 7.4.
5. Optional: a **monolith variant** for comparison, no column, all weights train, old tasks held by a pull to the frozen previous version of the same network (self-distillation, weight 0.3, never faded).

### 6.4 Honest label

"One policy" means one network file with one task-code input and all the skills inside. The columns are not "one blob trained once". If somebody insists on a single monolithic block, variant 5 is the answer and its forgetting is measured, not assumed.

## 7. Training recipe with numbers

Baseline facts from gym.md: 4096 robots, 100,000 steps per second or fewer on the CPU, 8 threads best, hall 2 reached 99 % in 2100 s (about 210 million steps), 600 s runs differ by up to 31 points between two seeds, hall 3 took 420 s copy plus 1200 s practice with teachers.

### 7.1 Skill groups and order

| Stage | Skill group | New? |
|---|---|---|
| 0 | S1 door, seat, hands on wheel (in) and S3 out; S2 drive | existing `rig-policy-3` (95.8 to 97.1 % whole trip) |
| 1 | S4 get out done, **close the door from outside** (if not already part of hall 2's backwards plan; check) | new, small |
| 2 | S5 walk to the station, **open flap, take plug, insert plug** | new, hard |
| 3 | S6 **watch display, unplug at full, put plug back, close flap, end** | new, medium |

Total tasks measured: T1 in, T2 drive, T3 out, T4 close door outside, T5 flap and plug in, T6 wait and unplug and finish, plus the whole chain.

### 7.2 Steps and time (estimates; the arithmetic is shown)

Speed: 100,000 robot-steps per second is the best case from the notes; for a plug scene with 21-ball hands and a cable, use 70,000 (guess). So 600 s is 42 to 60 million steps.

| Stage | What | Seconds | Steps (at 70k to 100k per s) |
|---|---|---|---|
| 1 | Add column. PPO on T4, 50 % new, 50 % old (mix 7.3). Pull to frozen old self 0.3. | 600 | 42 to 60 M |
| 2a | Specialist teacher for T5 only (needed because the plug is hard; like the driving teacher in hall 3) | 1200 | 84 to 120 M |
| 2b | Copy teacher into the new column, keep old tasks (bc = -1 for the new group only) | 420 | 29 to 42 M |
| 2c | Practice with teachers kept (bc = 0.3, no fade) | 1200 | 84 to 120 M |
| 3a | Teacher for T6 | 900 | 63 to 90 M |
| 3b | Copy then practice | 420 + 900 | 92 to 132 M |
| Evaluation after every stage | 6 tasks plus chain, 2048 tries each, about 20 s of simulation per try: 2048 × 20 s × 50 Hz = 2.0 M steps per number, about 20 to 30 s per number | about 3 min per stage | 14 M |
| Total per method per seed | | about 5900 s of training plus 9 min of tests, about 1 h 50 min | |

Four methods (ours with columns, monolith with self-distillation, plain further training, from-zero) times three seeds is about 22 hours of machine time with nothing else running (estimate; the from-zero run needs about 2 times as many steps). To shorten: run seeds 1 and 2 first, decide, then seed 3.

### 7.3 Mix of old and new states in each update

| Share | Source |
|---|---|
| 50 % | New task, return-based reset sampling (idea B) over its plan bins |
| 30 % | Old tasks, uniform over tasks, return-based sampling inside each |
| 20 % | **Handover states**: the end of one task as the start of the next (chain share as `chain` in `car_env.h`). Failures concentrate here (gym.md: parts continue into the next one). |

### 7.4 Stopping rule (fixed before the run)

Evaluate every 120 s on a **fixed list of 2048 starts per task** (different from the training seeds). Stop when all hold, twice in a row:

1. New task success has a lower 95 % bound of at least 90 % (Wilson interval);
2. every old task is at most 2 points below its stage-0 value;
3. whole chain is at least 90 %.

Otherwise stop at the time cap of 2 times the table above. If an old task falls by more than 2 points twice in a row, double the old-task share to 60 % and raise the pull to the old self from 0.3 to 0.6. Pick the state to ship **by these tests, not by reward** (gym.md: reward of two states can be equal while success differs a lot).

### 7.5 Ablations (each answers one question; all with three seeds, 600 s runs, same tests; read the spread first)

| Id | Change against base | Question | Decision rule |
|---|---|---|---|
| A0 | none (current PPO recipe) | spread between seeds | gives the noise level (expected large, up to 31 points at 600 s) |
| A1 | plus return-based reset sampling | does B help on the stage-2 task? | gain larger than twice the A0 spread |
| A2 | K = 10 frames goal | does a window help? | same rule |
| A3 | shared latent, frozen decoder, new encoder only | does idea A learn the flap/plug task at all? | success of T5 at least 80 % of column variant |
| A4 | column variant against LoRA rank 16 against all-weights monolith with pull | which extension is best at equal steps? | table in 8 |
| A5 | world model plus BPTT (only if experiment 9 passes) | does it save real steps? | same success with at most 60 % of the real steps on body-only parts |
| A6 | horizon H = 16 and 32 with critic (only with A5) | is the critic needed for us? | as in paper Figure 4 |
| A7 | teachers fade out against stay | repeat the hall 3 finding on the new group | expected: stay wins |

## 8. How to measure forgetting fairly

Definitions. Task i, stage j. S[i,j] = success of task i **after** stage j, measured with the same 2048 starts, same pushes, same sensor noise, same friction draw. Stage 0 is `rig-policy-3` (T4 to T6 are 0 there by definition, but their S[i,0] is measured too, to show the "must fail" check).

- ACC = mean of S[i,3] over all tasks.
- BWT (backward transfer) = mean over old tasks i of (S[i,3] - S[i,i]), where S[i,i] is the success right after the task was learned. Negative is forgetting.
- Worst drop = smallest S[i,3] - S[i,i] over old tasks.
- FWT (forward transfer) = steps to 90 % on the new task with the old network, divided by steps with a fresh network (smaller is better).
- Chain = whole mission without fall, drive within the existing limits (steering below 5 degrees RMS, pedals below 5 %).
- Cost = real simulator steps, minutes, parameters, file size.

Fair rules:

1. Same total simulator steps per method (the from-zero row also with 2 times).
2. Same tests, same seeds for tests, three training seeds, report mean, standard deviation, minimum.
3. Plain further training (a): same network, all weights train, PPO only on the new task, no old states, no pull. This shows the forgetting without protection. Expected (guess, from gym.md): drops of 10 to 20 points within minutes.
4. From zero (b): one network, all tasks of that stage in the mix from the start, same steps as the sum of our stages. This is the "no forgetting possible" reference, and the cost reference.
5. Count one try per robot (`count()` rule in gym.md). Choose by the stopping rule, never the best of 14.
6. Include robots that must fail: a policy that never learned the plug must score near 0 on T5, a policy that never waits must fail the "do not unplug before full" trap (section 9.4), and a copy of the old network must stay at its stage-0 values on T1 to T3.

**Table to fill (one per method; cells are success % with a 95 % interval).**

| Task | S[i,0] | S[i,1] | S[i,2] | S[i,3] | Drop = S[i,3] - S[i,i] |
|---|---|---|---|---|---|
| T1 in | | | | | |
| T2 drive | | | | | |
| T3 out | | | | | |
| T4 close door outside | | | | | |
| T5 flap and plug in | | | | | |
| T6 wait, unplug, finish | | | | | |
| Chain | | | | | |

**Summary table (one row per method, mean of three seeds with the spread).**

| Method | ACC | BWT | Worst drop | FWT | Chain | Steps (M) | Minutes | Weights |
|---|---|---|---|---|---|---|---|---|
| Ours: columns, frozen old part | | | | | | | | |
| Monolith + self-distillation (pull 0.3) | | | | | | | | |
| LoRA rank 16 | | | | | | | | |
| (a) Plain further training | | | | | | | | |
| (b) From zero, equal steps | | | | | | | | |
| (b) From zero, 2 times steps | | | | | | | | |

## 9. Charging tasks: what is needed

### 9.1 Objects the engine needs (list for the lead)

Charging flap on the car body (hinge, spring, latch, stop), plug with handle and lock button, cable, holder on the station wall, charging station with a display (value of charge), battery model (state of charge rises with time while connected), parking pose after drive. Each needs a collision shape, a mass, and a place in the observation block 6.1.

### 9.2 Reference motions (inverse-kinematics plans, as `car_plan.py`)

| Plan | Content | Contact events |
|---|---|---|
| P1 walk to the station | from the car door to a standing place near the flap | none |
| P2 open flap | right hand to flap edge, press or pull, flap to about 100 degrees, hand away | hand on flap, latch release |
| P3 take plug | to the holder, grip the handle, pull out (holder retention about 15 N), carry | grip, pull |
| P4 plug in | carry to the port, align, push along the port axis until it clicks | contact, insertion, click |
| P5 wait | stand still, head or eyes to the display (use the 0.116 gaze if available) | none |
| P6 unplug | press lock button, pull out | button, pull |
| P7 put back | carry to the holder, push in | insertion in holder |
| P8 close flap | push to the latch | contact, click |
| P9 end | stand at a marked place | none |

Each plan gets the same rule as now: refused if links overlap by more than 25 mm. Start variations: foot places, car position error of about 3 cm, station position, plug in either hand (guess: keep to one hand first).

### 9.3 Reward terms (add to `terms()`; names are my proposals)

| Term | Meaning |
|---|---|
| plan tracking, hand and foot place, progress, falls, torque, jerk, limits, calm | as now |
| `fine` extended | last centimetres of hand to flap edge, plug handle, display position |
| flap angle progress and latch state | as door angle and latch now |
| plug in port frame | lateral error, angle error between plug axis and port axis, depth |
| click bonus | small, once, when the detent passes |
| insertion force cost | cost above 60 N so the robot does not push hard through the funnel |
| hold and carry | grip force while the plug is lifted; drop is a fall-like failure |
| cable pull | cost for torque used against the cable beyond what the plan needs |
| wait | reward for standing still and for gaze on display while the value of charge is below target |
| unplug rule | paid only when the value of charge is at least target; **cost for unplugging early** and a small time cost for staying much longer |
| put back and close | plug in holder, flap closed with the latch state |

### 9.4 Difficult contacts and honest simplification

| Contact | Why hard | Simplification | Label to show |
|---|---|---|---|
| Flap | thin lid, small gap to the body, hinge with spring and detent; a finger must go into a narrow place; the forearm may bump the car | lid as a rigid plate with the same hinge model as the door (dry plus viscous friction, spring, end stop, detent), generous finger gap | "simplified flap: rigid lid, detent as spring" |
| Plug insertion | tight fit; stiff contacts (4e4 N/m) with 2 mm clearance give chatter; our finger contact is softer than MuJoCo (gym.md trap) | funnel of 10 mm, then a straight guide of 20 mm, spring detent with a click, no pins, no electrical contact | "funnel-assisted insertion, no pin contact" |
| Heavy cable | real cable is a long stiff heavy rope | plug mass about 0.8 kg (check the G1 payload), a **lumped tether**: force toward the station that grows with distance and has a limit length of about 1.2 m, random pull 0 to 8 N as with pushes; no cable dynamics | "lumped cable, no cable dynamics" |
| Plug lock | real lock has a button and a latch | button press above 5 N frees the plug, then pull above 20 N | "simplified plug lock" |
| Display | camera reading is a different problem | the value of charge is given as a number in the observation; the gaze only matters for the show | "value read as number, not by camera" |
| Battery | real charging is slow | charge rises in seconds (for example 0 to 100 % in 12 s of simulated time), faster in training | "charging time shortened" |
| Wait | the robot may drift | standing still with `calm` reward | |

Also the engine's softness: run `car_transfer.py` for every shipped policy and treat a plug that works only because a finger brakes it as a failure (rule from gym.md).

**Trap test (new, one try per robot):** the display is frozen below target. A policy that unplugs anyway is a failure. Report this next to T6.

## 10. Risks and what to try first

| Risk | Effect | Counter |
|---|---|---|
| The world model cannot predict latch, door stop, finger and plug contacts | no gain from the video's main idea | Run experiment below first; keep it a side branch |
| Frozen decoder (idea A) cannot express plug skills | new task never reaches 90 % | use columns with lateral links; keep A3 only as an ablation |
| Columns grow the browser file | slower, larger | merge by distillation after stage 3; measure the 50 Hz cost |
| Plug stage so hard that PPO never finds insertion | stage 2 stalls | funnel, tolerance schedule (large gap early, small later), teacher first, then copy (as hall 3) |
| Single runs mislead (31 points at 600 s) | wrong decisions | three seeds, rule "gain above twice the spread" |
| CPU and card are shared | timings off | nothing else running during comparison; note it as in gym.md |
| Charging chain looks successful but hands do not hold | false success | `rig-contact.mjs` style list of contacts for plug and flap |
| Cable and plug mass shift balance | falls when pulling | randomised pull in training |

### First experiment (at most 20 minutes, to decide about the video's idea)

Goal: does a small world model describe our contact-rich task well enough for gradients through it to be useful?

1. (5 min, CPU) Run the current hall-2 policy (`rig-policy-2.bin`, the trained door and seat expert) with 2048 robots for about 300 s of data collection under the usual noise and pushes; log state, action, context, next state, the reward terms that are not analytic, and contact flags of the hands. Estimate: about 100,000 steps per second means 30 million steps; keep the last 4 million.
2. (7 min, GPU, small share) Fit an MLP of three layers with 512 units on 8-step windows, windows of 2048, 10 batches per update, learning rate 2e-4 (paper's values scaled). Estimate: about 800 updates at about 0.5 s.
3. (3 min) Measure on held-out windows from other seeds: 8-step and 32-step open-loop error per stage of the plan (walk, grip, door pull, step in, sit, wheel) and **split by hands in contact against not**. Compare with the error of the trivial predictor "nothing changes".
4. (5 min) If the 32-step error is below about one fifth of the trivial one in at least walk, step in and sit, do one policy test: 150 BPTT iterations (about 75 s) from the trained policy on the model, then run 1024 real tries and compare the tracking return with 75 s of ordinary PPO from the same start at the same real step count.

Decision: gate 1 (step 3) passes only if the door pull stage is also below one third of the trivial error. Pass on body parts only: use the model for walking, sitting and driving and keep PPO for the contact stages. Fail on both: drop the model idea and spend the time on ideas A, B, C and the continual plan, which need no new component.

A second, 10-minute check that needs no GPU: continue the current hall-3 policy on a single new task for 5 minutes with no teacher and no old states and run T1 to T3 tests. Gym.md already shows this lowers the chain by 15 points in 30 minutes, so this only confirms the baseline (a) and checks the test setup.

## 11. Sources

Video and paper

- Video: https://www.youtube.com/watch?v=PYSHcBntD84
- Paper: https://arxiv.org/abs/2610.28480 , https://arxiv.org/pdf/2610.28480
- Project page: https://supermimic.github.io/
- Code (README read only, licence Apache-2.0 as stated there): https://github.com/HybridRobotics/supermimic

Continual learning (read by abstract or summary only)

- Continual Humanoid Motion Learning: https://arxiv.org/abs/2610.04231
- Extreme-RGMT: https://arxiv.org/abs/2607.20110
- Continual Policy Distillation: https://arxiv.org/html/2601.22475v1
- Continual World benchmark: https://arxiv.org/abs/2105.10919
- Lifelong robot learning with low-rank experts (found in search, not read): https://arxiv.org/abs/2506.05985

From memory, not re-read in this session (check before quoting)

- DeepMimic https://arxiv.org/abs/1804.02717 ; BeyondMimic https://arxiv.org/abs/2508.08241 ; ASAP https://arxiv.org/abs/2502.01143 ; HOVER https://arxiv.org/abs/2410.21229 ; OmniH2O https://arxiv.org/abs/2406.08858 ; SHAC https://arxiv.org/abs/2204.07137 ; EWC https://arxiv.org/abs/1612.00796 ; Progressive networks https://arxiv.org/abs/1606.04671 ; LoRA https://arxiv.org/abs/2106.09685 ; DAgger https://arxiv.org/abs/1011.0686 ; Policy distillation https://arxiv.org/abs/1511.06295

Our own files used: `docs/notes-115/gym.md` (read fully). I looked at the structure of `gym/engine/car_env.h` and `learn.h` only by search; the details of the input layout (238 numbers, the exact meaning of `ref, nxt, far`) must be checked by the lead before the input block in 6.1 is built.

## 12. What we tested afterwards (24 December 2026)

Two tests on our own robots, both on the RTX 4060. Numbers: [`world-model.json`](../../evidence/gym118/world-model.json), [`dream.json`](../../evidence/gym118/dream.json).

### 12.1 Can a small network predict our robots? Yes.

`gym/tools/world-model.py`: 1,024 robots plug in and finish charging, 16 s of simulated time each; one network with 708,733 parameters learned from them for 20 minutes. It was tested on other robots. The table shows the error after 32 steps (0.64 s) of prediction on its own output, next to the simplest forecast "nothing changes".

| | Network | "Nothing changes" |
|---|---|---|
| Joints | 0.85° | 11.6° |
| Pelvis | 11.5 mm | 61.6 mm |
| Door in the hand | 0.48° | 6.3° |
| Flap | 1.2° | 10.7° |
| Plug | 3.2 mm | 10.5 mm |
| Switches (latch, lock, grip) predicted wrong | 3.3 % | – |

The limit we had set beforehand is passed. In section 9 we had only given it a 30 % chance, so this part of the video's idea holds for contact with objects too. Limits: the robots moved close to the motions of a trained policy, with small noise. The network was not tested far away from them.

### 12.2 Does practice inside the prediction train our robots faster? Not in our test.

`gym/tools/dream.py` learns "plug in" with the same new units as the ordinary training, but the policy gets its gradient through 16 predicted steps and a critic.

| After 6 million real steps | Tries that fail | Time |
|---|---|---|
| Ordinary training (PPO) | 98.5 % | 79 s |
| Practice inside the prediction | 98.6 % | 390 s |

- Per real step it was no better, and it took five times as long. Its real reward even fell slowly (10.26 to 9.84).
- Inside the prediction the same practice does raise the reward (2.13 to 2.36 on the same starts, 98 % instead of 91 % of the imagined robots stay on their feet). So the policy learned to please the prediction, not the simulator.
- We stopped after 6 million real steps. The ordinary training needed about 20 million before its big step forward, so this does not prove that the method cannot work here. It shows that it did not help us early, where it should help most.
- **Why we think the video's gain does not carry over (an opinion):** the method saves real simulator steps. Our simulator is not the slow part: it makes 75,000 steps per second on 8 processor threads, with learning included. The paper compares itself with training that needs far more robots and graphics cards.

### 12.3 What we use

| Idea | Decision |
|---|---|
| Learned prediction with gradients through it | Tested, not used for training. The network and the test stay in the project. |
| One policy for everything, new tasks in their own weights | Used, in another form: new units with a gate instead of a new encoder in front of a frozen decoder. See [integration-hall.md](integration-hall.md). |
| Practise more of what still fails | Used in hall 4 (`focus`) and tested there. |
