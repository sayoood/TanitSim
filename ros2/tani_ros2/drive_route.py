#!/usr/bin/env python3
"""Closed loop example: drive the car along /tani/route through ROS 2 only (pure pursuit + gap keeping).

Subscribes /odom, /tani/route, /tani/objects, /tani/status and uses tf2 (map -> base_link) for the pose in the route frame.
Publishes ackermann_msgs/AckermannDriveStamped on /tani/cmd/ackermann. In lockstep mode the command carries the stamp of
the /odom message it answers, so the simulator knows which step it belongs to.
Prints one line "RESULT {...}" with cross track error, speed, crash indication and a hash of the odometry sequence.
"""
import argparse
import hashlib
import json
import math
import struct
import sys
import time

import rclpy
from ackermann_msgs.msg import AckermannDriveStamped
from nav_msgs.msg import Odometry, Path
from rclpy.duration import Duration
from rclpy.node import Node
from rclpy.qos import DurabilityPolicy, HistoryPolicy, QoSProfile, ReliabilityPolicy
from rclpy.time import Time
from std_msgs.msg import String
from tf2_ros import Buffer, TransformListener
from vision_msgs.msg import Detection3DArray

WHEELBASE = 2.8
MAX_ANGLE = 0.57
LATCHED = QoSProfile(history=HistoryPolicy.KEEP_LAST, depth=1, reliability=ReliabilityPolicy.RELIABLE,
                     durability=DurabilityPolicy.TRANSIENT_LOCAL)


def yaw_of(q):
    return math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z))


class DriveRoute(Node):
    def __init__(self, args):
        super().__init__('drive_route')
        self.args = args
        self.route = []          # (x, y, yaw) in map
        self.routes, self.objs, self.pending = {}, {}, []
        self.have_status = False
        self.tick0 = 0
        self.r_objects, self.r_route = 6, 60
        self.objects = []
        self.period = 1
        self.event = ''
        self.contacts = 0
        self.tf = Buffer()
        self.listener = TransformListener(self.tf, self, spin_thread=True)
        self.pub = self.create_publisher(AckermannDriveStamped, '/tani/cmd/ackermann', 10)
        self.create_subscription(Path, '/tani/route', self.on_route, LATCHED)
        self.create_subscription(Detection3DArray, '/tani/objects', self.on_objects, 10)
        self.create_subscription(String, '/tani/status', self.on_status, LATCHED)
        self.create_subscription(Odometry, '/odom', self.on_odom, 10)
        self.digest = hashlib.sha256()
        self.last_ns = -1
        self.n = 0
        self.t0 = None
        self.err2 = 0.0
        self.err_max = 0.0
        self.err_n = 0
        self.speed_sum = 0.0
        self.last_t = 0.0
        self.crashed = None
        self.done = False
        self.rx_wall = time.time()
        self.commands = 0
        self.cb_time = 0.0
        self.cb_n = 0
        self.wall0 = time.perf_counter()

    # Lockstep repeatability: topics are not ordered against each other. Every message is stored under its tick and an
    # odometry message is processed only when the route and the objects that belong to its tick have arrived.
    @staticmethod
    def tick_of(stamp):
        return round((stamp.sec * 1_000_000_000 + stamp.nanosec) * 60 / 1e9)

    def on_route(self, m):
        k = self.tick_of(m.header.stamp)
        self.routes[k] = [(p.pose.position.x, p.pose.position.y, yaw_of(p.pose.orientation)) for p in m.poses]
        self.pump()

    def on_objects(self, m):
        self.objs[self.tick_of(m.header.stamp)] = m.detections
        self.pump()

    def pump(self):
        while self.pending and self.have_status:
            m = self.pending[0]
            k = self.tick_of(m.header.stamp)
            ko = self.tick0 + (k - self.tick0) // self.r_objects * self.r_objects
            kr = self.tick0 + (k - self.tick0) // self.r_route * self.r_route
            if ko not in self.objs or kr not in self.routes:
                return
            self.pending.pop(0)
            self.objects, self.route = self.objs[ko], self.routes[kr]
            for d, keep in ((self.objs, ko), (self.routes, kr)):
                for old in [x for x in d if x < keep]:
                    del d[old]
            self.process(m)

    def on_status(self, m):
        try:
            s = json.loads(m.data)
        except ValueError:
            return
        self.have_status = True
        self.tick0 = int(s.get('t0', 0))
        self.period = max(1, int(s.get('period', 1)))
        self.r_objects = max(1, int(s.get('rates', {}).get('objects', 6)))
        self.r_route = max(1, int(s.get('rates', {}).get('route', 60)))
        self.event = s.get('event') or ''
        self.contacts = s.get('contacts', 0)
        self.pump()

    def cross_track(self, x, y):
        best, sign, idx = 1e9, 1.0, 0
        for i in range(len(self.route) - 1):
            ax, ay, _ = self.route[i]
            bx, by, _ = self.route[i + 1]
            dx, dy = bx - ax, by - ay
            L2 = dx * dx + dy * dy
            if L2 < 1e-9:
                continue
            t = max(0.0, min(1.0, ((x - ax) * dx + (y - ay) * dy) / L2))
            px, py = ax + t * dx, ay + t * dy
            d = math.hypot(x - px, y - py)
            if d < best:
                best, idx = d, i
                sign = 1.0 if (dx * (y - ay) - dy * (x - ax)) > 0 else -1.0
        return sign * best, idx

    def gap(self):
        g = 1e9
        for d in self.objects:
            c = d.bbox.center.position
            if c.x > 0 and abs(c.y) < 1.8:
                g = min(g, c.x - d.bbox.size.x / 2 - 3.7)
        return g

    def on_odom(self, m):
        self.rx_wall = time.time()
        w0 = time.perf_counter()
        self.queue_odom(m)
        self.cb_time += time.perf_counter() - w0
        self.cb_n += 1

    def queue_odom(self, m):
        stamp = m.header.stamp
        ns = stamp.sec * 1_000_000_000 + stamp.nanosec
        if ns <= self.last_ns:
            return  # a repeat of a step that was already answered
        self.last_ns = ns
        self.pending.append(m)
        self.pump()

    def process(self, m):
        stamp = m.header.stamp
        ns = stamp.sec * 1_000_000_000 + stamp.nanosec
        o = m.pose.pose
        self.digest.update(struct.pack('<qddd', ns, o.position.x, o.position.y, yaw_of(o.orientation)))
        self.n += 1
        t = ns / 1e9
        if (round(ns * 60 / 1e9) - self.tick0) % self.period:
            return
        if self.t0 is None:
            self.t0 = t
        try:
            tr = self.tf.lookup_transform('map', 'base_link', Time(seconds=stamp.sec, nanoseconds=stamp.nanosec), Duration(seconds=2.0))
        except Exception as err:  # transform not available yet
            self.get_logger().warn('tf: %s' % err, throttle_duration_sec=2.0)
            self.send(stamp, 0.0, 0.0)
            return
        x, y = tr.transform.translation.x, tr.transform.translation.y
        yaw = yaw_of(tr.transform.rotation)
        v = m.twist.twist.linear.x
        steer, speed = 0.0, 0.0
        if len(self.route) > 2:
            e, i = self.cross_track(x, y)
            L = max(4.0, 0.9 * v + 3.0)
            j, acc = i, 0.0
            while j < len(self.route) - 1 and acc < L:
                acc += math.hypot(self.route[j + 1][0] - self.route[j][0], self.route[j + 1][1] - self.route[j][1])
                j += 1
            tx, ty, _ = self.route[j]
            alpha = math.atan2(ty - y, tx - x) - yaw
            alpha = math.atan2(math.sin(alpha), math.cos(alpha))
            steer = max(-MAX_ANGLE, min(MAX_ANGLE, math.atan2(2 * WHEELBASE * math.sin(alpha), max(L, 1.0))))
            speed = self.args.speed
            g = self.gap()
            if g < 1e8:
                speed = min(speed, math.sqrt(max(0.0, 2 * 3.0 * (g - 1.0))))
            if not self.done and t - self.t0 > 3.0:
                self.err2 += e * e
                self.err_max = max(self.err_max, abs(e))
                self.err_n += 1
                self.speed_sum += v
            self.last_t = t - self.t0
        if self.event and self.crashed is None and self.t0 is not None and t - self.t0 > 1.0:
            self.crashed = '%s at %.2f s' % (self.event, t - self.t0)
        self.send(stamp, steer, speed)
        if not self.done and t - self.t0 >= self.args.duration:
            self.finish()

    def send(self, stamp, steer, speed):
        c = AckermannDriveStamped()
        c.header.stamp = stamp
        c.header.frame_id = 'base_link'
        c.drive.steering_angle = float(steer)
        c.drive.speed = float(speed)
        self.pub.publish(c)
        self.commands += 1

    def finish(self):
        self.done = True
        n = max(1, self.err_n)
        result = {'sim_seconds': round(self.last_t, 2), 'odom_messages': self.n, 'commands': self.commands,
                  'lateral_error_rms_m': round(math.sqrt(self.err2 / n), 4), 'lateral_error_max_m': round(self.err_max, 4),
                  'mean_speed_mps': round(self.speed_sum / n, 3), 'crash': self.crashed, 'contacts': self.contacts,
                  'odom_sha256': self.digest.hexdigest(),
                  'callback_ms_mean': round(1000 * self.cb_time / max(1, self.cb_n), 2),
                  'wall_seconds': round(time.perf_counter() - self.wall0, 2)}
        print('RESULT ' + json.dumps(result), flush=True)


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument('--speed', type=float, default=8.0)
    p.add_argument('--duration', type=float, default=60.0, help='simulated seconds')
    args, _ = p.parse_known_args(argv if argv is not None else rclpy.utilities.remove_ros_args(sys.argv)[1:])
    rclpy.init()
    node = DriveRoute(args)
    try:
        while rclpy.ok() and not (node.done and time.time() - node.rx_wall > 3.0):
            rclpy.spin_once(node, timeout_sec=0.5)
            if node.pending and time.time() - node.rx_wall > 3.0:
                node.get_logger().warn('waiting: status=%s objects=%s routes=%s next tick=%d' % (node.have_status, sorted(node.objs)[:3], sorted(node.routes)[:3], node.tick_of(node.pending[0].header.stamp)), throttle_duration_sec=5.0)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        if rclpy.ok():
            rclpy.shutdown()


if __name__ == '__main__':
    main()
