#!/usr/bin/env python3
"""Measure rate, bandwidth and (with --wall) latency of the simulator topics for N seconds, then print one JSON line.
Latency needs the simulator to publish /tani/wall (browser: add ?rosWall to the page address; headless: --wall)."""
import argparse
import json
import sys
import time

import rclpy
from rclpy.node import Node
from rclpy.qos import HistoryPolicy, QoSProfile, ReliabilityPolicy
from rosidl_runtime_py.utilities import get_message
from std_msgs.msg import String


_RELIABLE = '--reliable' in sys.argv
if _RELIABLE:
    sys.argv.remove('--reliable')


class Probe(Node):
    def __init__(self, topics):
        super().__init__('tani_probe')
        self.stat = {}
        self.wall = {}
        qos = QoSProfile(history=HistoryPolicy.KEEP_LAST, depth=20, reliability=ReliabilityPolicy.BEST_EFFORT if not _RELIABLE else ReliabilityPolicy.RELIABLE)
        self.create_subscription(String, '/tani/wall', self.on_wall, 100)
        for name, typ in topics:
            self.stat[name] = {'n': 0, 'bytes': 0, 'lat': [], 'first': None, 'last': None}
            self.create_subscription(get_message(typ), name, lambda raw, name=name: self.on_msg(name, raw), qos, raw=True)

    def on_wall(self, m):
        j = json.loads(m.data)
        self.wall[j['tick']] = j['wall'] / 1000.0
        if len(self.wall) > 200:
            del self.wall[min(self.wall)]

    def on_msg(self, name, raw):
        now = time.time()
        s = self.stat[name]
        s['n'] += 1
        s['bytes'] += len(raw)
        s['first'] = s['first'] or now
        s['last'] = now
        # header stamp is at byte 4 (sec int32, nanosec uint32) after the CDR header
        sec = int.from_bytes(raw[4:8], 'little', signed=True)
        ns = int.from_bytes(raw[8:12], 'little')
        tick = round((sec * 1e9 + ns) * 60 / 1e9)
        if tick in self.wall:
            s['lat'].append((now - self.wall[tick]) * 1000)


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--seconds', type=float, default=10)
    p.add_argument('topic', nargs='+', help='name=type, e.g. /camera/front/image_raw/compressed=sensor_msgs/msg/CompressedImage')
    a = p.parse_args(rclpy.utilities.remove_ros_args(sys.argv)[1:])
    rclpy.init()
    node = Probe([t.split('=') for t in a.topic])
    t0 = time.time()
    while time.time() - t0 < a.seconds:
        rclpy.spin_once(node, timeout_sec=0.1)
    out = {}
    for name, s in node.stat.items():
        span = (s['last'] - s['first']) if s['n'] > 1 else 0
        lat = sorted(s['lat'])
        out[name] = {'messages': s['n'], 'hz': round((s['n'] - 1) / span, 2) if span else 0, 'MB_per_s': round(s['bytes'] / span / 1e6, 3) if span else 0,
                     'mean_message_kB': round(s['bytes'] / max(1, s['n']) / 1e3, 1),
                     'latency_ms_median': round(lat[len(lat) // 2], 1) if lat else None, 'latency_ms_p95': round(lat[int(len(lat) * .95)], 1) if lat else None,
                     'latency_samples': len(lat)}
    print('PROBE ' + json.dumps(out), flush=True)
    node.destroy_node()
    rclpy.shutdown()


if __name__ == '__main__':
    main()
