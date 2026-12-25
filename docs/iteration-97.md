# Tanit Garage · direction and speed audit

[Garage controls and tasks](iteration-92.md) · [Results for all 15 tasks](../evidence/garage97-results.json) · [TanitRL Gym](iteration-96.md) · [Learned ramp descent](../evidence/TanitRL-Ramp.mp4)

The garage has one entrance to the two-way ramp at each end of P2. The south entrance leads up one level and the north entrance leads down. Signs on P1 and P3 omit closed connections. The lift bank is west. The signs inside the ramp identify the upcoming landing. In the first video cut a manually supplied caption also named the wrong floors. The video now takes both levels from the task geometry.

| Level | Northbound central aisle | Southbound west aisle |
| --- | --- | --- |
| P1 | [North](../evidence/deck97-installed-P1-north.jpg) | [South](../evidence/deck97-installed-P1-south.jpg) |
| P2 | [North](../evidence/deck97-installed-P2-north.jpg) | [South](../evidence/deck97-installed-P2-south.jpg) |
| P3 | [North](../evidence/deck97-installed-P3-north.jpg) | [South](../evidence/deck97-installed-P3-south.jpg) |

The arrowhead wings previously converged back into the painted shaft. The updated geometry uses the forward axis for both the wing offsets and their rotations. Suspended panels face drivers in the corresponding aisle. The ramp now has safety rails and amber reflectors, with collision allowances for the wall trim. The new landing profile shifts each start and goal 2.37 m to the right of the dashed centre line. Old recordings retain their original centred goal for measurements and map display. New lighting, signs and trim can change re-rendered pixels. Archived camera images remain unchanged.

## Measurements

The scripted pilot previously peaked at 3.101 m/s, over the displayed 10 km/h limit. On the new 1,200-tick run per task, all 15 Q4 tasks settled with zero contacts and a maximum speed of 2.73 m/s. The largest final goal-centre error was 15.2 mm. Minimum simulated clearance across the suite was 249.5 mm. These are geometric measurements on fixed initial conditions. The garage is a designed facility with an idealized ground surface. Its dimensions do not come from a surveyed building. The pilot has the layout and manoeuvre plan. No REFe inference occurs.

The separate [TanitRL policy replay](../evidence/rl96-installed-finish.jpg) used task 13 from P3 to P2, at the new lane position. Its final offset was 74 mm. Using the [TanitRL graph](../evidence/rl96-installed-graph.png) in the simulator, the dense reward node integrates on the physics clock and emits the cumulative total at the selected sample rate. The monitor is primed with the current state when the graph is applied, which captures the first steering and time costs.

## Training loop throughput

[Raw timings](../evidence/rl97-workload.json) from [the benchmark](../tools/benchmark-rl.py) use one local Python/Node worker. Six repeats follow one warm-up per workload. A decision includes the action message, multiple simulation ticks, reward computation, JSON response and Python observation conversion. The test reuses a stored action sequence or a constant pedal. Reset time, policy compute, graphics, cameras and REFe inference are excluded. Results are hardware and load dependent.

| Workload | Simulated ticks per action | Decisions/s | Median ms | p95 ms |
| --- | --- | --- | --- | --- |
| Ramp trace | 12 | 1,261 | 0.71 | 1.33 |
| Boulevard, no added traffic | 6 | 1,835 | 0.40 | 1.28 |
| Boulevard, density 32 and 12 walkers | 6 | 212 | 4.75 | 7.80 |

The traffic run advanced at about 21 times simulated real time. Rendering synchronized images would change that rate substantially. These timings do not estimate the latency of a camera stack.

Run `node tools/review97.mjs`, `node --test tests/deck97.test.mjs tests/garage92.test.mjs tests/tanitrl.test.mjs`, then `python tests/check-gym.py` with the environment described in [the Gym guide](iteration-96.md). The twelve held-out ramp trials were repeated after the lane correction. All completed without contact.
