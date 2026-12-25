# TanitRLGym, new sensors, new standards, ROS 2 and a faster core

[Watch the film](../evidence/TaniWorld-0113-gym-film-1080p.mp4) · [Robot hall](notes-113/gym.md) · [Tests](../evidence/gym113/tests.txt)

**Build 0.113.0 adds a hall in which simulated Unitree G1 robots learn to use a steering wheel and pedals.** It also adds IMU and GPS, semantic pictures on demand, OpenDRIVE 1.9, OpenSCENARIO 1.4 and a ROS 2 link. The simulator core is up to 2.7 times faster with the same results.

## What was asked and what was done

| Request | Result | Notes |
|---|---|---|
| Hall with real simulated robots at driver places | 480 to 960 robots in the browser, official Unitree G1 model with 43 motors, own physics for each one | [gym.md](notes-113/gym.md) |
| Robots learn wheel and pedals by reward and punishment | Trained from zero in 8 minutes on this PC, the main part in the first minute. Steering error 0.2° and pedal error about 1 % on drives they never saw, checked in MuJoCo | [gym.md](notes-113/gym.md), section 4 |
| User chooses goal and starts the training | Five goals, nine weights, start and pause in the page. The training runs in the browser | `/gym.html` |
| Dashboards on the walls of the hall | Video wall and large displays along both long walls: task, training time, speed, experience, learning curves, every robot, comparison with other engines, the policy. All live | [gym.md](notes-113/gym.md), section 6 |
| Limits on normal hardware | Speed, memory, threads and a comparison with MuJoCo | [gym.md](notes-113/gym.md), section 5 |
| Pedal and foot fault | Solved: plate and sole are parallel, longer plate and foot board | [gym.md](notes-113/gym.md), section 2 |
| Hall as a destination in the Navigator | "TanitRLGym · robot hall", 1.32 km from Little Germany. The pilot drives in and stops at the big wall | [hall.md](notes-113/hall.md) |
| Film as evidence | See the link above | `gym/tools/film-gym*.mjs`, `film-gym.py` |
| IMU and GPS | Three grades each, error models from data sheets, live panel, CSV, recording and replay | [sensors.md](notes-113/sensors.md) |
| Semantic pictures only on demand | Class and instance pictures, no cost while they are off | [sensors.md](notes-113/sensors.md), section 3 |
| Newest OpenDRIVE and OpenSCENARIO | 1.9 and 1.4, with 1.8, 1.7, 1.3 and 1.2 as a choice. 394 of 394 roads lie within 25 mm of the player esmini | [standards.md](notes-113/standards.md) |
| ROS 2 | Bridge, 19 topics, control from ROS, recording as MCAP. A closed loop gives the same result every time | [ros2.md](notes-113/ros2.md) |
| More speed | Core 2.3 to 2.7 times faster in the town, 1.3 to 2.2 times in the second world, results equal to the last bit | [speed.md](notes-113/speed.md) |
| Licences | Nothing changed. New parts are free to use, three older items stay open | [licences.md](notes-113/licences.md) |

## For the next developer

| Topic | Where | Notes |
|---|---|---|
| Physics and training in C++ | `gym/engine/` | `sh gym/build.sh`. Needs only the Python package `ziglang` |
| Rebuild model, robot, driver place | `gym/model/make-all.sh` | Needs `mujoco`, Blender and the folder `unitree_ros/robots` |
| Train on the command line | `tanitgym train g1.bin drives.bin out.bin goal=0` | `seconds=`, `threads=`, `resume=`, `snap=` |
| Train from Python | `gym/python/tanitgym.py` | Gymnasium style, 50 lines |
| Check in MuJoCo | `gym/model/transfer.py`, `clearance.py` | `--full` uses the official meshes of the hands |
| Displays on the walls | `src/gym-board.js`, `gym/tools/log-module.mjs` | The tool writes `src/gym-log.js` from the training logs and the measured limits. Run it after a new training |
| Pictures of the hall in TaniWorld | `tools/hall113.mjs` | Named camera places, exact robot time |
| ROS 2 without a browser | `tools/ros-headless.mjs` | Lockstep, about 10 times faster than real time |
| Hash test of the core | `tests/speed113.test.mjs` | A change of the map changes the hashes of the second world. Then compare with a copy of the old core on the same map |

## Things found on the way

- **The save menu of the scenario editor never opened** since 0.111, because a hidden attribute won over the style. Nobody could save a scenario from the editor. Solved, all six file versions checked in Chrome.
- **OpenDRIVE export was up to 69.5 m wrong for other tools** on long curves, because we stored a curve parameter where others expect arc length. The largest difference is 23.4 mm now.
- **Windows slows down programs without a window.** The training program now asks for full speed. With 8 threads this alone gives 519,000 instead of 339,000 steps per second.
- **The page showed a training speed that was too high.** It took the average of the speeds of single rounds. It now divides steps by time. The page also used 16 threads. With 8 it learns as fast and the picture stays at 60 frames per second.
- **GPS between two fixes** showed "no fix". It shows the last fix with its age now.

## Open points

- **Hands do not change their place on the wheel.** Above about 110° the wrist of the G1 reaches its end. In one of eight drives of the strict scene the robot lost the wheel.
- **The robots do not see.** The target values come from the recorded drive. Learning from the monitor picture is the next stage.
- **No test with a real robot.** The motor model has limits and delay, but no friction data of a real G1.
- **GPS has no reflection paths per satellite.** Only the share of open sky changes the error.
- **ROS 2 was tested on Windows with Kilted only.** Linux, Jazzy, `colcon` and the launch files are written but not tested.
- **22 of 57 NCAP scenarios** hit within 0.2 s of our time in esmini. In 22 others esmini sees no collision. The cause was studied for some of them only, see standards.md, section 4.
- **Hall in TaniWorld:** the pilot reaches it from Little Germany, the Service Area and the hall itself, not from America, China or the motorway ring. The robots have no own class in the semantic picture yet.

## Deleted temporary data

Everything here was made by this work and can be made again with the tools above. The final film, the final policies and the logs are stored in `evidence/` and `public/`.

| Path | Size | What it was |
|---|---|---|
| `C:/Users/Admin/AppData/Local/Temp/claude/s/977782174111/scratchpad/film, filma` | 2.9 GB | Single shots of the film |
| `.../scratchpad/gymfilm.mp4, out1440.mp4, out1080.mp4, phone.mp4` | 2.2 GB | Working copies of the film, final copies checked by sha256 |
| `.../scratchpad/run, run2, run3, run4, run5, run6` | 143 MB | Earlier trainings. run5 gives the same policy as the final run7, byte for byte |
| `.../scratchpad/ui, shots, stills, fr4, fr5, chk, snd, sweep, ros113` | 100 MB | Test pictures, first recording of the controls, test logs |

Not deleted: the ROS 2 test installation `F:/r` (1.5 GB) and its start folder `F:/tmp/tanitsim/ros`. A safety rule of the development tool refuses this path. They are not needed to run TaniWorld. `ros2/README.md` says how to install them again.
