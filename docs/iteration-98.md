# TanitRL Gym in Replay

In [TaniWorld](http://127.0.0.1:4173/), choose **Replay → Play TanitRL demo · P3 to P2**. The browser rebuilds the [example policy run](../evidence/rl96-ramp.json) from its actions. Switch between Drone, Front and Cabin, scrub the [timeline](../evidence/rl98-installed-replay.jpg) or open [Analysis](../evidence/rl98-installed-summary.png). The graph shows speed and braking. The value beside it is cumulative return at the selected time. The reward card in Analysis covers the entire episode.

**Import recording** accepts a single JSON file written by `env.save_trace(...)` after a rollout in [TanitRL Gym](iteration-96.md). The existing ZIP, multi-part, TAR and ZIP-plus-comparison paths remain available.

## Replay contract

- The replay worker creates a fresh environment and runs the submitted controls through the physics engine. The file contains numerical inputs. It cannot provide scripts, rendered frames, actors, reward calculations or a replacement for the simulator.
- Final tick, step count, contact count, termination reason, pose and total return are checked before playback. The numerical tolerance is 0.00001 on pose components and return. A mismatch stops the import. This checks consistency with the installed engine. It does not authenticate a trace or verify what policy generated the actions.
- The worker keeps the initial state, every third physics tick and the exact final state. The example has 92 decisions, 1,097 physics ticks and 367 stored playback states. Presentation uses default daylight. These are fresh 3D views with no archived sensor channels. Use recording mode for exact camera evidence.
- The current import budget is 2 MiB of JSON, at most 10,800 requested ticks and 64 MiB of estimated rebuilt state. Save a shorter rollout for larger scenarios. A trace can be partial. Completed and time-limited runs retain separate reasons.
- Analysis separates distance to other actors from garage clearance, which includes static obstacles. The example has 1.16 m minimum garage clearance, 2.78 m final garage clearance and 7.4 cm remaining to the landing centre. The target offset field is lateral only.
- CSV export adds `rl_decision`, `rl_return`, `rl_action_steer`, `rl_action_pedal` and `rl_action_gear`. Actions correspond to the sampled physics tick. For the complete sequence, including any commands shorter than the 20 Hz replay interval, keep the original action JSON.

## Verification

[Integration test](../tools/replay98.mjs) covers the demo, final seek, reward breakdown, garage measurements, intermediate seek, exit and independent JSON import. [Automated cases](../tests/rl98.test.mjs) exercise edited inputs and results, partial episodes, time limits, the nonzero signal clock, CSV columns and the last subframe. The [training report](iteration-96.md) distinguishes this one-dimensional speed controller from the scripted parking pilot and REFe.

The [training script](../tools/train-ramp.py) creates a timestamped experiment folder in evidence to keep the built-in demo intact. Use its ramp.json in Replay. The study.json file is the experiment report.
