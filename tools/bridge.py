"""Loopback-only TaniWorld sensor adapter. Load only a trusted local policy module."""
import argparse
import base64
import importlib
import json
import math
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, HTTPServer, ThreadingHTTPServer
import struct
import threading

PROFILES = ("/step/reference", "/step/fp32-fused", "/step/trt-fp16", "/step/trt-graph", "/step/trt-review")
ORDER = ["CAM_F0", "CAM_L0", "CAM_R0", "CAM_B0"]


WIRE = "tani-jpeg-1"
HEADER = struct.Struct("<4s5I")


def split_observation(raw):
    """Check all boundaries before interpreting metadata or handing off images."""
    if len(raw) < HEADER.size or len(raw) > 12 * 1024 * 1024:
        raise ValueError("Invalid observation length")
    magic, n, *sizes = HEADER.unpack_from(raw)
    if magic != b"TWJ1" or not 1 <= n <= 65536 or min(sizes) < 4:
        raise ValueError("Invalid observation envelope")
    offset = HEADER.size + n
    if offset + sum(sizes) != len(raw):
        raise ValueError("Incomplete observation")
    packet = json.loads(raw[HEADER.size:offset].decode("utf-8"))
    cams = packet.get("cameras")
    if not isinstance(cams, list) or len(cams) != len(ORDER):
        raise ValueError("Missing views")
    images = []
    for c, size in zip(cams, sizes):
        if not isinstance(c, dict) or "jpeg" in c:
            raise ValueError("Duplicate or invalid camera")
        images.append(raw[offset:offset+size])
        offset += size
    return packet, images


def decode(packet, binary=None):
    if packet.get("protocol") != "tani.observation/1":
        raise ValueError("protocol")
    if set(packet) != {"protocol", "tick", "t_us", "ego", "navigation", "cameras"}:
        raise ValueError("unexpected data")
    if [c["name"] for c in packet["cameras"]] != ORDER:
        raise ValueError("wrong camera order")
    images = {}
    for i, c in enumerate(packet["cameras"]):
        if (c["width"], c["height"]) != (960, 512):
            raise ValueError("wrong camera dimensions")
        if binary is None:
            prefix, data = c["jpeg"].split(",", 1)
            if prefix != "data:image/jpeg;base64":
                raise ValueError("JPEG required")
            image = base64.b64decode(data, validate=True)
        else:
            image = binary[i]
        if not image.startswith(b"\xff\xd8") or not image.endswith(b"\xff\xd9"):
            raise ValueError("invalid JPEG")
        images[c["name"]] = image
    ego = {k: float(packet["ego"][k]) for k in ("vx", "vy", "ax", "ay", "yaw_rate")}
    if 'tire_steering_angle' in packet['ego']:
        angle = float(packet['ego']['tire_steering_angle'])
        if not math.isfinite(angle) or abs(angle) > .571:
            raise ValueError('Invalid road wheel angle')
        ego['tire_steering_angle'] = angle
    if "wheelbase_m" in packet["ego"]:
        if packet["ego"]["wheelbase_m"] not in (2.764, 2.8, 2.95):
            raise ValueError("Unsupported tracker wheelbase")
        ego["wheelbase_m"] = packet["ego"]["wheelbase_m"]
    return dict(images=images, ego=ego,
                navigation=packet["navigation"], t_us=packet["t_us"],
                calibration=[{k: v for k, v in c.items() if k != "jpeg"} for c in packet["cameras"]])


def controls(result):
    out = {k: float(result[k]) for k in ("steer", "brake", "throttle")}
    if not all(math.isfinite(v) and (-1 if k == "steer" else 0) <= v <= 1 for k, v in out.items()):
        raise ValueError("invalid controls")
    return out


class Adapter(BaseHTTPRequestHandler):
    # Browsers may preconnect without sending a request. Bound idle reads so
    # a speculative socket cannot monopolize the serial inference process.
    timeout = 1.0
    wire = False

    def execute(self, fn, *args, **kwargs):
        # The standalone adapter remains usable with the historical serial listener.
        owner = getattr(self.server, "owner", None)
        if owner is None:
            return fn(*args, **kwargs)
        return owner.submit(fn, *args, **kwargs).result()

    def log_request(self, code="-", size="-"):
        if isinstance(code, int) and code >= 400:
            super().log_request(code, size)

    def allowed(self):
        origin = self.headers.get_all("Origin", [])
        return self.path in ("/step", "/commands", "/commands/trt-fp16", "/runtime", "/prepare", *PROFILES) and origin == ["http://127.0.0.1:" + str(self.server.ui_port)]

    def send(self, code, payload):
        data = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        if self.close_connection:
            self.send_header('Connection', 'close')
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Access-Control-Allow-Origin", "http://127.0.0.1:" + str(self.server.ui_port))
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Max-Age", "600")
        if self.wire:
            self.send_header("Access-Control-Expose-Headers", "Tani-Transport")
            self.send_header("Tani-Transport", WIRE)
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        if "Transfer-Encoding" in self.headers or self.headers.get_all("Content-Length", ["0"]) != ["0"]:
            return self.send(400, {})
        self.send(200 if self.allowed() else 403, {})

    def do_POST(self):
        if not self.allowed():
            return self.send(403, {})
        try:
            lengths = self.headers.get_all("Content-Length", [])
            if "Transfer-Encoding" in self.headers or len(lengths) != 1 or not lengths[0].isdecimal():
                return self.send(400, {})
            n = int(lengths[0])
            if n <= 0 or n > (32768 if self.path == "/prepare" else 12 * 1024 * 1024):
                return self.send(413, {})
            raw = self.rfile.read(n)
            if len(raw) != n:
                self.close_connection = True
                return
            binary = None
            if self.headers.get_content_type() == "application/octet-stream":
                if not self.wire or self.path not in ("/step", *PROFILES):
                    return self.send(415, {})
                packet, binary = split_observation(raw)
            else:
                packet = json.loads(raw)
            if self.path == "/runtime":
                if packet != {}:
                    return self.send(422, {})
                return self.send(200, {"default": self.server.profile, "available": self.server.modes})
            if self.path == "/prepare":
                if set(packet) != {"mode", "calibration"}:
                    return self.send(422, {})
                mode = packet["mode"]
                if mode not in ("trt-fp16", "trt-graph", "trt-review") or mode not in self.server.modes:
                    return self.send(409, {"error":"Engine unavailable"})
                return self.send(200, self.execute(self.server.mixed.prepare, mode, packet["calibration"]))
            if self.path in ("/commands", "/commands/trt-fp16"):
                if self.server.commands is None:
                    return self.send(409, {"error":"Reference C1 required"})
                mixed = self.path == "/commands/trt-fp16"
                if mixed and ("trt-fp16" not in self.server.modes or self.server.mixed is None):
                    return self.send(409, {"error":"TensorRT unavailable"})
                options = {"tracker": packet.pop("comparisonTracker")} if "comparisonTracker" in packet else {}
                result = self.execute(self.server.commands, decode(packet), mixed=self.server.mixed if mixed else None, **options)
                return self.send(200, {"tick": int(packet["tick"]), **result})
            mode = self.path.rsplit("/", 1)[-1] if self.path in PROFILES else None
            if mode and mode not in self.server.modes:
                return self.send(409, {"error":"Engine unavailable"})
            inputs = decode(packet, binary)
            if mode == "fp32-fused":
                result = self.execute(self.server.fusion.predict, inputs)
            elif mode in ("trt-fp16", "trt-graph", "trt-review"):
                result = self.execute(self.server.mixed.predict, mode, inputs)
            else:
                result = self.execute(self.server.predict, **inputs)
            if mode == "reference":
                result["plan"].update(backend="PyTorch", checkpoint=self.server.checkpoint, graph=False)
            if mode and result["plan"]["profile"] != mode:
                return self.send(409, {"error":"Engine mismatch"})
            self.send(200, {"tick": int(packet["tick"]), **controls(result), "plan": result.get("plan")})
        except (ConnectionError, TimeoutError):
            self.close_connection = True
            return
        except Exception as error:
            self.send(422, {"error": type(error).__name__})


class Session(Adapter):
    """I/O only. No GPU calls from browser reader threads."""
    wire = True
    protocol_version = "HTTP/1.1"
    timeout = 5.0
    disable_nagle_algorithm = True

    def handle(self):
        try:
            super().handle()
        except (ConnectionError, TimeoutError):
            # A tab can disappear even while we are parsing partial headers.
            self.close_connection = True

    def send(self, code, payload):
        if code != 200:
            self.close_connection = True
        super().send(code, payload)

    def log_error(self, fmt, *args):
        if fmt == "Request timed out: %r" and args and isinstance(args[0], TimeoutError):
            return  # ordinary idle keep-alive expiry
        super().log_error(fmt, *args)


class CameraServer(ThreadingHTTPServer):
    """A bounded set of loopback readers feeds one serialized policy owner."""
    request_queue_size = 12

    def __init__(self, address, handler=Session):
        if address[0] != "127.0.0.1":
            raise ValueError("Loopback required")
        self.readers = threading.BoundedSemaphore(12)
        self.owner = ThreadPoolExecutor(max_workers=1, thread_name_prefix="TaniPolicy")
        super().__init__(address, handler)

    def process_request(self, request, client_address):
        if not self.readers.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except BaseException:
            self.readers.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.readers.release()

    def server_close(self):
        super().server_close()
        self.owner.shutdown(wait=True, cancel_futures=True)


def initialize(server, args):
    server.ui_port = args.ui_port
    server.commands = server.mixed = None
    server.profile = "fixture" if args.test_only else "custom"
    server.modes = []
    if args.test_only:
        server.predict = lambda **_: {"steer": 0.0, "brake": 0.0, "throttle": 0.25}
    else:
        policy_module = importlib.import_module(args.policy)
        server.predict = policy_module.predict
        if args.policy == "refe":
            server.profile = policy_module.PROFILE
        if args.policy == "refe" and policy_module.PROFILE == "reference":
            server.commands = importlib.import_module("commands").execute
            server.checkpoint = policy_module.SHA
            server.modes.append("reference")
            try:
                from fused99 import Engine, PROFILE, supported
                if supported():
                    server.fusion = Engine()
                    server.modes.append(PROFILE)
            except Exception as error:
                import sys
                print("FP32 fusion unavailable:", type(error).__name__, str(error)[:160], file=sys.stderr)
            try:
                from trt_runtime import FILE, MODES, Runtime
                if FILE.is_file():
                    server.mixed = Runtime()
                    server.modes.extend(MODES)
            except Exception as error:
                import sys
                print("TensorRT unavailable:", type(error).__name__, str(error)[:160], file=sys.stderr)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--ui-port", type=int, default=4173)
    policy = parser.add_mutually_exclusive_group(required=True)
    policy.add_argument("--policy", help="trusted Python module with predict(**inputs)")
    policy.add_argument("--test-only", action="store_true", help="constant throttle fixture, never a trained model")
    args = parser.parse_args()
    with CameraServer(("127.0.0.1", 8787)) as server:
        server.owner.submit(initialize, server, args).result()
        if server.modes:
            print("REFe options:", ", ".join(server.modes))
        print("Fixture" if args.test_only else args.policy, "ready on 127.0.0.1:8787", flush=True)
        server.serve_forever()

