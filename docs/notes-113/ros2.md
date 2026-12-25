# ROS 2 integration (0.113)

Topic `ros2`. New files: `src/ros-messages.js` (CDR + message definitions), `src/mcap.js`, `src/ros-frames.js`, `src/ros-link.js`, `src/ros-browser.js`,
`tools/ros-headless.mjs`, `tools/ros-browser-check.mjs`, `tools/ros-bridge-bench.mjs`, `ros2/` (package, bridge, example driver, probe, README), `tests/ros113.test.mjs`.
Edits in shared files: `src/main.js` (7 small places: `let ros`, `openRos()`, hooks in `advance`, `drive`, `reset`, one button in Settings), `server.mjs` (CSP allows `ws://127.0.0.1:8795` and `ws://localhost:8795`).
Start commands: `ros2/README.md`.

## Architecture and why
`simulator --(binary WebSocket: uint16 topic id + CDR bytes)--> bridge.py (rclpy) --> ROS 2`. The simulator encodes every message (CDR, XCDR1 little endian) in JavaScript; the bridge publishes the bytes unchanged
(`publisher.publish(bytes)`) and forwards received commands as bytes (`create_subscription(..., raw=True)`). The same bytes go into the MCAP recorder.
Setup and control are JSON text frames. The same link code runs in the page and in Node (no DOM, no three).

Comparison (measured where marked, otherwise argued):
| option | result |
|---|---|
| (a) own bridge, binary WebSocket, bytes pass through | chosen. 150 kB camera at 10 Hz: 120/120 delivered, median 66 ms. 3.6 MB lidar at 10 Hz reliable: 120/120, 37 MB/s, median 118 ms. Little code (150 lines Python) |
| (b) rosbridge_server (JSON, base64) | measured on the same machine with the same load: camera 74 of 120 delivered (3.3 Hz), median 774 ms; lidar 1 of 120. Needs a patch to start on Windows (asyncio signal handler) and its launch file fails (`rosapi_node` missing). Not usable for 3.6 MB clouds |
| (c) Foxglove WebSocket | not run. It is a server on the ROS side for viewing; publishing into ROS needs foxglove_bridge (not in the install) and it still needs CDR encoding in the simulator. Same data path as (a) with more protocol. We write MCAP, which Foxglove opens directly |
| (d) direct RTPS/DDS or Zenoh from Node | not built. No maintained RTPS implementation for Node or browsers exists; a browser cannot open UDP at all. Zenoh in the browser needs a router and the rmw_zenoh key format. Not worth it for this gain |
A C++ bridge was not written: the Python bridge moved 37 MB/s and the simulator, not the bridge, limits the rate (see numbers). If lidar at 100 MB/s is needed, a C++ bridge using `rclcpp::GenericPublisher` and a WebSocket library is the next step.

## Topics
| topic | type | rate | notes |
|---|---|---|---|
| /clock | rosgraph_msgs/Clock | 60 Hz | sim time = tick/60 s, starts at 0 (or the tick of the reset) |
| /tf | tf2_msgs/TFMessage | 60 Hz | odom -> base_link |
| /tf_static | tf2_msgs/TFMessage | at start and reset, latched | map->odom (reset pose), base_link->imu_link, gps_link, `<cam>_link`, `<cam>_optical_frame`, `<lidar>_link` |
| /odom | nav_msgs/Odometry | 60 Hz | odom frame, child base_link, twist in base_link |
| /vehicle/state | ackermann_msgs/AckermannDriveStamped | 60 Hz | steering_angle (rad, left +), speed, acceleration |
| /vehicle/twist | geometry_msgs/TwistStamped | 60 Hz | base_link |
| /imu/data | sensor_msgs/Imu | 60 Hz | from src/ins.js (real module, noise models) |
| /gps/fix | sensor_msgs/NavSatFix | rate of ins.js (10 Hz) | frame gps_link, covariance from ins.js |
| /camera/<name>/image_raw/compressed, /camera_info | CompressedImage (jpeg), CameraInfo | rig fps | page only. Pinhole K from the horizontal fov; lens distortion of the optics profile is not in CameraInfo |
| /lidar/<id>/points | PointCloud2 | lidar hz | page only, reliable. Fields x y z intensity (f32), ring (u16), time (f32), 24 bytes per point, in the lidar frame |
| /tani/objects | vision_msgs/Detection3DArray | 10 Hz | ground truth cars, people, objects in base_link within 100 m. class_id = kind, id = actor id |
| /tani/traffic_lights | vision_msgs/Detection3DArray | 10 Hz | first world junctions, class_id red/amber/green |
| /tani/route | nav_msgs/Path | 1 Hz, latched | centre line of the starting lane in map, 400 m ahead |
| /tani/status | std_msgs/String (JSON) | 1 Hz, latched | epoch, t0, tick, period, rates, event (crash text), contacts |
| /tani/wall | std_msgs/String | only with `?rosWall` or `--wall` | wall clock at publish, for latency measurement |
In: `/tani/cmd/ackermann` (AckermannDriveStamped), `/tani/cmd/twist` (Twist), `/tani/cmd/pedals` (Vector3 throttle, brake, steer). Services `/tani/pause|resume|reset` (Trigger), topics `/tani/ctl/step`, `/tani/ctl/seed` (UInt32).
All 36 message definitions in `ros-messages.js` were compared field by field with the installed Kilted packages (`rosidl_runtime_py`): 0 differences.
Frames: REP-103/105. Simulator x east, z south, heading clockwise from north -> map x = x, y = -z, yaw = pi/2 - h. base_link is the rear axle; the simulator ego position is the body centre (rear axle + `rearOffset`). Sim steering is right positive, ROS left positive: the link flips the sign. Command mapping: speed targets use the same P law as the built-in driver (throttle 0.65 u, brake 0.32 u), Twist converts yaw rate to a bicycle steering angle.

## Modes
- lockstep (default): after the step with `(tick - t0) % period == 0` the link publishes everything due and waits for a command with `stamp >= published stamp`. Stale answers are dropped and counted. A step repeats after 1 s without an answer (late joining nodes). Nothing runs before the first command. Sensors due between gates are published at their own tick (bursts).
- realtime: commands are applied when they arrive; no command for 0.5 s -> brake 0.5. The headless runner paces to 60 Hz (`--speed 1`) or runs free (`--speed 0`).
Rates are relative to `t0` (the tick at connect or reset), so a page that was running before ROS was switched on still has aligned rates.
Repeatability needs the consumer to be deterministic too: topics are not ordered against each other, so the example node stores every message under its tick and processes an `/odom` only when the objects and route of its tick have arrived.

## MCAP
`src/mcap.js` writes uncompressed chunks with message indexes, chunk indexes, statistics and summary; schemas are `ros2msg` text with nested types, messages `cdr`. Headless: `--mcap file`. Page: ROS 2 panel, Record MCAP, Stop and save (download). Commands are recorded too.
`ros2 bag info file.mcap` and `ros2 bag play file.mcap --clock` accept the files directly (no metadata.yaml needed). No compression yet (Foxglove and rosbag2 read plain files).

## Measured (Windows 11, Kilted via RoboStack, CPU and GPU shared with a training run, so rates are lower than on an idle machine)
- Closed loop through ROS 2 only (`drive_route.py`, pure pursuit + gap keeping, 8 m/s target), headless lockstep, zone 5 (Stone Lane, curves), 58 s: lateral error RMS 9.1 mm, max 37 mm, mean speed 6.9 m/s, no crash, no contact.
- Same in the page (zone 0, straight road, 15 s, q4 free-body physics, camera on): lateral error max 0.1 mm, mean speed 7.93 m/s, no crash.
- Repeatability: two runs (3600 steps, lockstep, same seed) gave the same simulator hash (6b961cf2...) and the same hash of the 3481 odometry messages seen by the ROS node (f6f714c6...). Before the stamp-matching fix in the node the hashes differed: that was a race in the consumer, not in the simulator.
- Speed, headless, zone 5: free run without ROS 198 steps/s, with ROS publishing 192 steps/s (3.2x real time, ROS costs about 3 %). Lockstep with the Python node: 218 steps/s at 10 Hz commands (3.6x), 74 steps/s at 60 Hz commands (round trip about 13 ms). The first run on a quiet machine gave 250 steps/s at 60 Hz.
- ROS command line: `ros2 topic list -t` (19 topics, types as above), `ros2 topic echo /odom`, `/gps/fix`, `ros2 run tf2_ros tf2_echo map base_link` (valid chain map -> odom -> base_link, with imu_link and gps_link), `tf2_monitor` lists base_link, odom, imu_link, gps_link, services `/tani/pause`, `/tani/resume` answered `success=True`.
  `ros2 topic hz` in real-time mode: /imu/data 59.7 Hz, /clock 55.7, /odom 66 (window of 100 messages): the simulator timer jitters on Windows under load (largest gap about 0.18 s). Lockstep and bag playback are exact (bag play: /odom 60.05 Hz).
- `ros2 bag info`: headless file 60 s, 27 128 messages, 13 topics, 8.1 MiB; page file with camera: 5 056 messages, 15 topics, 19.7 MiB, camera 119 images.
- Page, camera 160 kB JPEG, lockstep with 6 ticks per command: 5.2 Hz delivered (render bound), latency (page publish to ROS subscriber, wall clock) median 53 ms, p95 400 ms. Camera + two lidars (AT128P roof 3.5 MB per scan, FT120 bumper 0.3 MB): 100 messages/s and 7 to 8 MB/s sent, delivered rates 1.4 Hz (page about 4 to 8 FPS with lidar scans), latency 0.7 s median because the page queues faster than the Python bridge hands over. The page, not the bridge, limits this case.
- Synthetic load straight into the bridge (`tools/ros-bridge-bench.mjs`): camera 150 kB at 10 Hz best effort: 120/120, 1.39 MB/s, median 66 ms. Lidar 3.6 MB at 10 Hz: best-effort 1 of 120 arrive (UDP fragments are dropped by the DDS), reliable 120/120, 37.4 MB/s, median 118 ms, p95 1.2 s in the first second. Therefore lidar topics are reliable.
- JS cost of the link: about 0.1 ms per step without sensors.

## Limits and open points
- Not tested: Linux, Jazzy, colcon build and the two launch files, Foxglove, `use_sim_time:=true` consumers (only /clock is published; tf2_monitor shows wall-time delays without it), several simulators on one bridge (a new connection replaces the old one).
- Headless has no camera and no lidar (no GPU). Page lidar is asynchronous: the lockstep gate waits for a running scan (`pending`) but a cloud carries its scan tick, it may arrive later than the odometry of that tick.
- No raw `sensor_msgs/Image`, no radar, no semantic images (not requested). Lens distortion is not exported in CameraInfo.
- The Python bridge copies each message twice and publishes from one thread; a C++ bridge would be the next step above about 40 MB/s.
- Camera and lidar streams in the page slow the simulation to 1 to 8 steps/s in lockstep with lidar on this shared machine; browser throughput is bounded by rendering, not by ROS.
- The route is the lane the car started in (centre line at the start offset); lane changes of other roads are not represented. Traffic lights come only from the first world.
- A browser page from another origin cannot attach to the bridge (Origin check); the CSP only allows port 8795 on this computer. Port 8790 is used by something else on this machine, therefore 8795.
- `ros2/package.xml` licence is "Proprietary" as a placeholder; the project licence was not touched.
- Install on Windows needs micromamba 1.5.10 and a short root (F:\r): micromamba 2.x fails because package paths are longer than 260 characters.

## Deleted at the end (re-creatable)
F:\r\pkgs (package download cache, 2584 MB), F:\tmp\tanitsim\ros\dl (29 MB), micromamba.exe 2.x (11 MB), seven install logs (under 1 MB), scratchpad ros113: chrome profile (349 MB), 16 test MCAP files and bag copies (about 150 MB).
Kept: the ROS 2 install F:\r\envs\k (1.55 GB; F:\tmp\tanitsim\ros\r is a junction to F:\r), micromamba1.exe, `rr.sh` (runs a command in the env), `cycle.sh` (one closed-loop test run).
