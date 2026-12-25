# TanitRL Gym · release 96 with ramp geometry from 97

[Watch a learned ramp descent](../evidence/TanitRL-Ramp.mp4) · [Action trace](../evidence/rl96-ramp.json) · [All evaluation results](../evidence/rl96-study.json) · [Reward graph](../evidence/rl96-installed-graph.png)

The **TanitRL** graph template observes the driver in the browser. The **TanitRL-v0** environment accepts actions from Python and drives the simulator. Both use [the same physics](../src/sim.js) and [the same reward functions](../src/tanitrl.js). A local Node worker owns each episode. No socket, GPU, external model or wall-clock synchronization is needed for training.

## Start

From the repository root with Node and Python installed, run the commands below. On this workstation the interpreter in the second block is already configured.

```powershell
python -m venv .venv-rl
.\.venv-rl\Scripts\python.exe -m pip install -r requirements-rl.txt
.\.venv-rl\Scripts\python.exe tests/check-gym.py
```

```powershell
& "$env:LOCALAPPDATA\TaniWorld\rl-py314\Scripts\python.exe" -B tests/check-gym.py
```

In Python, importing [tanitrl](../tanitrl.py) registers the environment. The [Gymnasium environment API](https://gymnasium.farama.org/api/env/) distinguishes task termination from time limits. Reset after either flag. The following illustrates one policy step.

```python
import gymnasium as gym
import numpy as np
import tanitrl

with gym.make("TanitRL-v0", scenario="signal", repeat=6, horizon=420,
              traffic=4, walkers=2, weights={"comfort": 1.5}) as env:
    obs, info = env.reset(seed=42)
    state = dict(zip(env.unwrapped.columns, obs))
    action = np.array([0, -0.5, 1], dtype=np.float32)
    obs, reward, terminated, truncated, info = env.step(action)
    print(info["parts"], info["reason"])
    env.unwrapped.save_trace("example-episode.json")
```

The action is normalized steering (right positive), signed pedal (positive throttle, negative brake) and gear (negative reverse, otherwise drive). The vehicle brakes to change direction. Physics runs at 60 Hz. Repeat holds the same action for 1–60 ticks and stops early on terminal events. The default 6 gives 10 decisions per simulated second. The horizon counts decisions. Use one environment per vector worker. Check reproducibility with [the Gymnasium integration test](../tests/check-gym.py) and [the JS tests](../tests/tanitrl.test.mjs).

| Scenario | Task |
| --- | --- |
| boulevard | 115 m on Central Boulevard |
| signal | 92 m, beginning after 990 idle physics ticks on a red approach |
| expressway | 320 m of motorway |
| valley | 200 m in Meadow Valley |
| narrow | 110 m on Stone Lane |
| parking | Set task to 0 through 14 in [catalogue order](../src/garage.js). The default is reverse parking. |

Traffic sets the main-road car count (0–75) and enables one crossing stream when positive. Walkers controls main path and crossing actors (0–28). The named garage task determines its own actors. Grip 0 disables the optional combined acceleration limit. Values 0.1–1.2 enable it. The targetSpeed setting is an optional scoring ceiling in m/s, bounded by the posted limit. Zero uses the posted limit. Changing weights affects reward only.

## Observations and rewards

The ordered 31-element float32 vector uses SI units and radians. Query `env.unwrapped.columns` after reset. It includes ego motion, gear, lane or bay offset, heading error, upcoming bends, remaining distance, signed bumper distance to the stop bar, signal, lead gap and closing speed, nearest actor relative position and velocity, pedestrian flag, parking target and clearance, grade, settled fraction, remaining time budget, grip setting and speed ceiling. Local x is right and local z is forward. The lamp is −1 for red, 0 for none, 0.5 for amber and 1 for green. Missing actor distances use 100 m and missing line distance uses 150 m. Nearby actor features use simulator truth and a local straight corridor. They can select an adjacent vehicle on curves. The vector omits camera pixels, occlusion and sensor noise.

| Component | Default behavior |
| --- | --- |
| progress | Signed road station gain × 0.14 or reduction in 3D goal distance × 2.5 |
| pace | Integrated squared excess speed, capped at 12 per second |
| alignment | Lane and heading penalty on the road, change in absolute angle error when parking |
| comfort | Steering change, acceleration change and squared acceleration costs |
| proximity | Clearance below 35 cm in the garage or a short forward gap on the road |
| time | −0.045 per second, waived while waiting close to a red light |
| contact, red, departure | Terminal penalty of 30, 22 or 18 points respectively |
| success | 20 points once per completed episode |

All components are accumulated over the physics ticks of each action and included in `info["parts"]`. Road success requires distance, positive speed, less than 1.2 m lateral error and under 0.4 rad heading error. Signals use the front footprint crossing the painted line in the main-road direction. The parking footprint must fit in the target on its floor, with yaw error below 4°, speed below 0.01 m/s and 30 consecutive settled ticks. Ramps use a marked landing target. Collisions end the episode even with a zero penalty weight. Time limits truncate. The browser graph monitors the default dense reward during driving, including contact events. It continues driving, excludes task bonuses and samples cumulative return even if the display runs slower than physics. Use the supported sections above for interpretation.

## Policy experiment

[train-ramp.py](../tools/train-ramp.py) fits four parameters of a speed-and-stop controller by the cross-entropy method. The feedback law uses simulator speed and forward distance, a square-root braking envelope and proportional speed feedback. Steering is fixed at zero. Five generations × 12 candidates × 2 speed ceilings give 120 episodes on ramp task 11. The top four policies update the sampling distribution each generation. The parking pilot supplies no controls or labels.

The starting parameter vector completed **3 of 12** tests and timed out nine times. The trained vector completed **12 of 12**, with zero contacts and terminal distances of 0.030–0.106 m. Mean return rose from 92.63 to 119.13. The tests combine tasks 12, 13 and 14 with four unseen ceilings. These are similar straight ramps, including mirrored traversals. The lanes and landings share geometry. These results establish a working learning loop. They give no evidence of vision-based driving, general parking proficiency, full vehicle grade dynamics or REFe performance.

The linked film renders task 13 at 20 fps with a final hold. Chrome replayed Python's 92 actions, settled at tick 1097 with zero contacts, 0.074 m remaining and return 119.2204. Reproduce with `python tools/train-ramp.py` followed by `node tools/gym96.mjs --disk` with FFmpeg, Chrome and the project dependencies installed. The training script writes a new timestamped folder in evidence. Open its ramp.json with Replay → Import recording. The video tool uses the bundled demonstration trace.
