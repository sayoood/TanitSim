# tani_ros2: ROS 2 for TaniWorld

A bridge node, an example driver and a measuring node for the TaniWorld simulator (browser app and headless Node core).
Tested with ROS 2 Kilted (RoboStack, Windows 11). Jazzy and Rolling have the same message packages and should work, they were not tested.

## How it works
Simulator (JavaScript) --binary WebSocket, CDR bytes--> `bridge` (rclpy) --> ROS 2 topics. Commands go back the same way.
The simulator encodes the messages itself, the bridge only copies bytes. The bridge listens on 127.0.0.1:8795 only.

## Install ROS 2 without administrator rights (Windows)
```
curl -L -o mm.tar.bz2 https://micro.mamba.pm/api/micromamba/win-64/1.5.10   (unpack Library\bin\micromamba.exe)
set MAMBA_ROOT_PREFIX=F:\r          (keep it SHORT: the package paths exceed 260 characters otherwise)
micromamba create -n k -c conda-forge -c robostack-kilted ros-kilted-ros-base ros-kilted-ackermann-msgs ros-kilted-vision-msgs ^
  ros-kilted-tf2-tools ros-kilted-rosbag2 ros-kilted-rosbag2-storage-mcap ros-kilted-ros2cli ros-kilted-tf2-ros-py websockets -y
micromamba run -n k ros2 topic list
```
micromamba 2.x fails on this layout (long paths), 1.5.10 works. About 3.2 GB on disk. Linux: `sudo apt install ros-kilted-ros-base ros-kilted-ackermann-msgs ros-kilted-vision-msgs ros-kilted-tf2-tools ros-kilted-rosbag2-storage-mcap python3-websockets`.

## Start (no colcon build needed)
Terminal 1, the bridge (inside the ROS environment):
- Windows: `micromamba run -n k python ros2\tani_ros2\bridge.py`
- Linux: `source /opt/ros/kilted/setup.bash && python3 ros2/tani_ros2/bridge.py`

Terminal 2, a simulator:
- headless, lockstep, built-in route: `node --import ./tools/test-scene.mjs tools/ros-headless.mjs --zone 5 --seconds 60 --mode lockstep --period 6`
- headless, real time, built-in driver: `... tools/ros-headless.mjs --mode realtime --pilot --speed 1`
- browser: `node server.mjs`, open the page, Settings, "ROS 2 link", switch ROS 2 on.

Terminal 3, the example driver (closed loop through ROS 2 only, prints one RESULT line):
`python ros2/tani_ros2/drive_route.py --speed 8 --duration 60`

With colcon: `colcon build --packages-select tani_ros2`, then `ros2 launch tani_ros2 bridge.launch.py` or `drive.launch.py`.

## Topics
See docs/notes-113/ros2.md. Frames: map (ENU), odom (starts at the reset pose, no drift), base_link (rear axle on the ground, x forward, y left),
imu_link, gps_link, `<camera>_link`, `<camera>_optical_frame`, `<lidar>_link`.

## Control
Services `/tani/pause`, `/tani/resume`, `/tani/reset` (std_srvs/Trigger). Topics `/tani/ctl/step` (UInt32, steps N ticks while paused) and `/tani/ctl/seed` (UInt32, used by the next reset).
Commands: `/tani/cmd/ackermann` (AckermannDriveStamped, steering_angle in rad, left positive, speed in m/s), `/tani/cmd/twist` (Twist), `/tani/cmd/pedals` (Vector3: x throttle 0..1, y brake 0..1, z steering -1..1 left positive).

## Lockstep
The simulator publishes tick k and then waits. The command must carry the stamp of the step it answers (AckermannDriveStamped.header.stamp = stamp of the /odom it reacts to); older stamps are dropped.
If the simulator waits for more than one second it repeats the last step so that nodes that started late can answer. Ignore messages whose stamp is not newer than the last one.
A node that needs several topics for one decision must wait until all of them of that tick have arrived (see drive_route.py): topics are not ordered against each other.

## Measure
`python ros2/tani_ros2/probe.py --seconds 20 /odom=nav_msgs/msg/Odometry /camera/front/image_raw/compressed=sensor_msgs/msg/CompressedImage`
Latency needs the page opened with `?rosWall` or the headless runner with `--wall`. Add `--reliable` for reliable topics (lidar).
