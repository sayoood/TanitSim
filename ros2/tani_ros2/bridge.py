#!/usr/bin/env python3
"""Bridge between the TaniWorld simulator (browser app or headless Node core) and ROS 2.

The simulator encodes every ROS 2 message itself (CDR) and sends it as one binary WebSocket frame:
    frame = uint16 topic id (little endian) + serialized message (with the 4 byte CDR header)
This node publishes the bytes unchanged (rclpy publish of raw bytes) and forwards received commands the same way.
A JSON text frame carries the topic table (setup) and the control requests (pause, resume, step, reset, seed).
Only connections from this computer are accepted: bind 127.0.0.1 and an Origin check for browser pages.
"""
import argparse
import asyncio
import json
import struct
import sys
import threading
import time

import rclpy
from rclpy.executors import SingleThreadedExecutor
from rclpy.node import Node
from rclpy.qos import DurabilityPolicy, HistoryPolicy, QoSProfile, ReliabilityPolicy
from rosidl_runtime_py.utilities import get_message
from std_msgs.msg import UInt32
from std_srvs.srv import Trigger

try:
    from websockets.asyncio.server import serve
except ImportError:  # websockets < 13
    from websockets import serve

QOS = {
    'reliable': QoSProfile(history=HistoryPolicy.KEEP_LAST, depth=10, reliability=ReliabilityPolicy.RELIABLE),
    'sensor': QoSProfile(history=HistoryPolicy.KEEP_LAST, depth=5, reliability=ReliabilityPolicy.BEST_EFFORT),
    'latched': QoSProfile(history=HistoryPolicy.KEEP_LAST, depth=1, reliability=ReliabilityPolicy.RELIABLE,
                          durability=DurabilityPolicy.TRANSIENT_LOCAL),
}
LOCAL_ORIGINS = ('http://127.0.0.1:', 'http://localhost:', 'http://[::1]:')


class Bridge(Node):
    def __init__(self, loop):
        super().__init__('tani_bridge')
        self.loop = loop
        self.pubs = {}
        self.subs = []
        self.out = None          # asyncio.Queue towards the simulator
        self.text_out = None
        self.rx = {'frames': 0, 'bytes': 0}
        self.tx = {'frames': 0, 'bytes': 0}
        for name, cmd in (('pause', 'pause'), ('resume', 'resume'), ('reset', 'reset')):
            self.create_service(Trigger, '/tani/' + name, self._service(cmd))
        self.create_subscription(UInt32, '/tani/ctl/step', lambda m: self._text({'op': 'ctl', 'cmd': 'step', 'n': int(m.data)}), 10)
        self.create_subscription(UInt32, '/tani/ctl/seed', lambda m: self._text({'op': 'ctl', 'cmd': 'seed', 'n': int(m.data)}), 10)

    def _service(self, cmd):
        def call(request, response):
            ok = self._text({'op': 'ctl', 'cmd': cmd})
            response.success = ok
            response.message = 'sent' if ok else 'no simulator connected'
            return response
        return call

    def _text(self, obj):
        if self.text_out is None:
            return False
        self.loop.call_soon_threadsafe(self.text_out.put_nowait, json.dumps(obj))
        return True

    def setup(self, msg):
        for p in self.pubs.values():
            self.destroy_publisher(p[0])
        for s in self.subs:
            self.destroy_subscription(s)
        self.pubs, self.subs = {}, []
        for t in msg['topics']:
            cls = get_message(t['type'])
            self.pubs[t['id']] = (self.create_publisher(cls, t['name'], QOS[t['qos']]), t['name'])
        for s in msg.get('subs', []):
            cls = get_message(s['type'])
            sid = s['id']
            self.subs.append(self.create_subscription(
                cls, s['name'], lambda raw, sid=sid: self._command(sid, raw), QOS['reliable'], raw=True))
        self.get_logger().info('simulator connected: %d topics, %d commands, mode %s period %s'
                               % (len(self.pubs), len(self.subs), msg.get('mode'), msg.get('period')))

    def _command(self, sid, raw):
        if self.out is None:
            return
        self.loop.call_soon_threadsafe(self.out.put_nowait, struct.pack('<H', sid) + bytes(raw))

    def publish(self, data):
        pid = data[0] | data[1] << 8
        p = self.pubs.get(pid)
        if p is None:
            return
        p[0].publish(bytes(memoryview(data)[2:]))
        self.rx['frames'] += 1
        self.rx['bytes'] += len(data)


async def run(args):
    loop = asyncio.get_running_loop()
    rclpy.init()
    node = Bridge(loop)
    executor = SingleThreadedExecutor()
    executor.add_node(node)
    threading.Thread(target=executor.spin, daemon=True).start()
    state = {'ws': None}

    async def handler(ws):
        origin = ws.request.headers.get('Origin') if hasattr(ws, 'request') else None
        if origin and not origin.startswith(LOCAL_ORIGINS):
            await ws.close(1008, 'local pages only')
            return
        if state['ws'] is not None:
            try:
                await state['ws'].close(1001, 'replaced by a new simulator')
            except Exception:
                pass
        state['ws'] = ws
        node.out, node.text_out = asyncio.Queue(), asyncio.Queue()

        async def pump(queue):
            while True:
                item = await queue.get()
                await ws.send(item)
        tasks = [asyncio.create_task(pump(node.out)), asyncio.create_task(pump(node.text_out))]
        try:
            async for message in ws:
                if isinstance(message, str):
                    obj = json.loads(message)
                    if obj.get('op') == 'setup':
                        node.setup(obj)
                else:
                    node.publish(message)
        except Exception as err:  # connection lost
            node.get_logger().info('simulator disconnected: %s' % err)
        finally:
            for t in tasks:
                t.cancel()
            if state['ws'] is ws:
                state['ws'] = None
                node.out = node.text_out = None

    async def report():
        last = (time.time(), 0, 0)
        while True:
            await asyncio.sleep(args.report)
            now = time.time()
            f, b = node.rx['frames'], node.rx['bytes']
            dt = now - last[0]
            if args.report > 0:
                node.get_logger().info('from simulator: %.0f frames/s, %.2f MB/s' % ((f - last[1]) / dt, (b - last[2]) / dt / 1e6))
            last = (now, f, b)

    async with serve(handler, args.host, args.port, max_size=None, compression=None):
        node.get_logger().info('listening on ws://%s:%d' % (args.host, args.port))
        if args.report > 0:
            asyncio.create_task(report())
        await asyncio.Future()


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=8795)
    parser.add_argument('--report', type=float, default=5.0, help='seconds between rate reports, 0 = silent')
    args, _ = parser.parse_known_args(argv if argv is not None else rclpy.utilities.remove_ros_args(sys.argv)[1:])
    try:
        asyncio.run(run(args))
    except KeyboardInterrupt:
        pass
    finally:
        if rclpy.ok():
            rclpy.shutdown()


if __name__ == '__main__':
    main()
