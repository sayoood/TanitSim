"""Local NVIDIA RTX 4060 runtime for the verified C1 checkpoint.

The bridge serializes inference. Static buffers and CUDA graphs are owned by
one Windows process. Only the image backbone uses TensorRT mixed precision.
"""
import copy
import hashlib
import math
import mmap
import os
from pathlib import Path
import sys
import time
from concurrent.futures import ThreadPoolExecutor, wait

import torch
import refe

BUILD = "10.16.1.11"
GPU = "NVIDIA GeForce RTX 4060"
PLAN = "1519de8d7d28ece31733392a94e27f364a0680d24296b41e52774e3aff7e33cd"
CACHE = Path.home()/".cache"/"taniworld"/"p5c"/"c1"/"trt-4060-10.16.1.11"
FILE = CACHE/"vision16-packed-l3.plan"
REVIEW = "trt-review"
MARGIN = .0001
MODES = ("trt-fp16", "trt-graph", REVIEW)


class Vision(torch.nn.Module):
    def __init__(self):
        super().__init__()
        if (sys.platform != "win32" or sys.version_info[:2] != (3, 13)
                or torch.cuda.get_device_name() != GPU or str(torch.__version__) != "2.11.0+cu128"
                or refe.PROFILE != "reference" or refe.SCALE != 1
                or torch.backends.cuda.matmul.allow_tf32 or torch.backends.cudnn.allow_tf32):
            raise RuntimeError("Device, build or precision mismatch")
        with FILE.open("rb") as f, mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ) as mm:
            if hashlib.sha256(mm).hexdigest() != PLAN:
                raise RuntimeError("Unrecognized local engine")
            sys.path.insert(0, str(CACHE))
            try:
                import tensorrt_bindings as trt
            finally:
                sys.path.pop(0)
            if trt.__version__ != BUILD or not Path(trt.__file__).resolve().is_relative_to(CACHE.resolve()):
                raise RuntimeError("Unexpected TensorRT installation")
            self.logger = trt.Logger(trt.Logger.ERROR)
            self.runtime = trt.Runtime(self.logger)
            self.engine = self.runtime.deserialize_cuda_engine(mm)
        if self.engine is None or self.engine.num_io_tensors != 2:
            raise RuntimeError("Incompatible engine")
        for name, shape, mode in [("images", (4,3,512,960), trt.TensorIOMode.INPUT),
                                  ("tokens", (4,1920,1024), trt.TensorIOMode.OUTPUT)]:
            if (tuple(self.engine.get_tensor_shape(name)) != shape
                    or self.engine.get_tensor_dtype(name) != trt.float32
                    or self.engine.get_tensor_mode(name) != mode):
                raise RuntimeError("Incompatible engine bindings")
        self.ctx = self.engine.create_execution_context()
        self.tokens = torch.empty((4,1920,1024), device="cuda", dtype=torch.float32)
        if not self.ctx or not self.ctx.set_tensor_address("tokens", self.tokens.data_ptr()):
            raise RuntimeError("Output binding failed")

    def forward(self, x):
        if (x.shape != (4,3,512,960) or not x.is_contiguous()
                or x.dtype != torch.float32 or x.device != self.tokens.device):
            raise ValueError("Invalid input layout")
        if not self.ctx.set_tensor_address("images", x.data_ptr()):
            raise RuntimeError("Input binding failed")
        if not self.ctx.execute_async_v3(torch.cuda.current_stream().cuda_stream):
            raise RuntimeError("TensorRT execution failed")
        return self.tokens


class Runtime:
    @torch.inference_mode()
    def __init__(self):
        self.stream = torch.cuda.Stream()
        self.stream.wait_stream(torch.cuda.current_stream())
        # A separate module registry keeps /commands and reference inference intact.
        self.head = copy.copy(refe.model)
        self.head._modules = refe.model._modules.copy()
        self.graph = self.calib = None
        self.rgb = torch.empty((4,512,960,3), dtype=torch.uint8, pin_memory=True)
        self.arr = self.rgb.numpy()
        self.state = torch.empty(11, dtype=torch.float32, pin_memory=True)
        with torch.cuda.stream(self.stream):
            self.head.backbone = Vision()
            self.raw = torch.empty_like(self.rgb, device="cuda")
            self.kin = torch.zeros((1,7), device="cuda")
            self.nav = torch.zeros((1,4), device="cuda")
            self.raw.zero_()
            self.head.backbone(self.images().flatten(0,1))
        self.stream.synchronize()
        self.pool = ThreadPoolExecutor(max_workers=4)

    def decode(self, job):
        i, image = job
        self.arr[i] = refe.decode_jpeg(image)

    def images(self):
        return (self.raw.permute(0,3,1,2).unsqueeze(0).float()/255).contiguous()

    def forward(self):
        return self.head(self.images(), self.kin, self.nav, calib=self.calib)

    def calibrate(self, calib):
        # Only the positional embedding is constant. Every observation updates
        # all image, ego and command buffers, including during graph replay.
        if self.calib is not None and torch.equal(calib, self.calib):
            return
        self.stream.synchronize()
        self.graph = self.calib = None
        pos = refe.model._pos3d(self.images(), 4, calib)
        self.head._pos3d = lambda *a, **k: pos
        self.calib = calib.clone()

    def replay(self):
        if self.graph is None:
            for _ in range(2):
                self.forward()
            self.stream.synchronize()
            graph = torch.cuda.CUDAGraph()
            with torch.cuda.graph(graph, stream=self.stream):
                self.output = self.forward()
            self.graph = graph
        self.graph.replay()
        return self.output

    @torch.inference_mode()
    def prepare(self, mode, rows):
        """Prime an exact rig with synthetic data. Never return a plan or control."""
        if (mode not in MODES or len(rows) != 4 or tuple(c["name"] for c in rows) != refe.ORDER
                or any(c["width"] != 960 or c["height"] != 512 or "jpeg" in c for c in rows)):
            raise ValueError("Invalid warmup")
        calib = refe.make_calibration(rows)
        if not bool(torch.isfinite(calib).all()) or not bool((calib[..., :2] > 0).all()):
            raise ValueError("Invalid calibration")
        self.stream.synchronize()
        with torch.cuda.stream(self.stream):
            self.raw.zero_()
            self.kin.zero_()
            self.nav.zero_()
            self.nav[0, 1] = 1.
            self.calibrate(calib)
            out = self.replay() if mode in ("trt-graph", REVIEW) else self.forward()
            if not all(bool(torch.isfinite(x).all()) for x in out):
                self.graph = self.calib = None
                raise RuntimeError("Warmup failed")
        self.stream.synchronize()
        return dict(profile=mode, engine_sha256=PLAN, checkpoint=refe.SHA, graph=mode in ("trt-graph", REVIEW))

    def review(self, packet, audit=None):
        """One graph pass and, only for close ranks, a full reference pass.

        Keep original JPEGs and inputs alive until a decision is final.
        Exceptions propagate. Never substitute a stale result on review failure.
        """
        start = time.perf_counter()
        info = {}

        def rank(out):
            path, raw = out
            p = raw.float().sigmoid()[0]
            value = refe.rank(p, refe.feedback(packet["ego"]))
            order = torch.argsort(value, descending=True, stable=True)
            i, j = map(int, order[:2].tolist())
            gap = float(value[i]-value[j])
            spread = float(torch.linalg.vector_norm(path[0,i,:,:2].float()-path[0,j,:,:2].float(), dim=-1).max())
            if not math.isfinite(spread) or not 0 <= gap <= 1:
                raise ValueError("Invalid candidate comparison")
            info.update(mixed_index=i, second_index=j, margin=gap, separation_m=spread,
                        threshold=MARGIN, triggered=gap <= MARGIN, engine_sha256=PLAN,
                        device=GPU, version=BUILD, graph=True)
            if not info["triggered"] and audit is not None:
                audit(out)

        result = self.predict("trt-graph", packet, rank)
        proposal = result["plan"]
        if info["mixed_index"] != proposal["index"]:
            raise RuntimeError("Unexpected ranking")
        info.update(mixed_ms=proposal["inference_ms"], mixed_score=proposal["predicted_score"])
        if info["triggered"]:
            # Exactly the ordinary native preprocessing, backbone, head and tracker.
            x, k, nav, calibration = refe.inputs(**packet)
            output = refe.model(x, k, nav, calib=calibration)
            result = refe.finish(*output, packet["ego"]["vx"], packet["t_us"], start, packet["ego"].get("wheelbase_m", 2.8), refe.feedback(packet["ego"]))
            result["plan"].update(backend="PyTorch", checkpoint=refe.SHA, graph=False)
            if audit is not None:
                audit(output)
        result["plan"].update(profile=REVIEW, review=info,
                              inference_ms=round((time.perf_counter()-start)*1000, 2))
        return result

    @torch.inference_mode()
    def predict(self, mode, packet, audit=None):
        t = time.perf_counter()
        if mode not in MODES:
            raise ValueError("Unsupported mixed precision mode")
        if mode == REVIEW:
            return self.review(packet, audit)
        self.stream.synchronize()
        ego, images = packet["ego"], packet["images"]
        rows = packet["calibration"]
        cmd = packet["navigation"]["command"]
        if (cmd not in refe.COMMANDS or tuple(images) != refe.ORDER
                or tuple(c["name"] for c in rows) != refe.ORDER):
            raise ValueError("Unexpected command or camera order")
        vx, vy = ego["vx"], ego["vy"]
        values = refe.kinematics(ego)
        if not all(map(math.isfinite, values)):
            raise ValueError("Nonfinite ego state")
        self.state.numpy()[:] = values + [float(c==cmd) for c in refe.COMMANDS]
        calib = refe.make_calibration(rows)
        if not bool(torch.isfinite(calib).all()):
            raise ValueError("Invalid calibration")
        # A corrupt JPEG can fail early. Drain every writer before returning
        # the pinned slots to the next HTTP observation, including on failure.
        jobs = []
        try:
            for pair in enumerate(images.values()):
                jobs.append(self.pool.submit(self.decode, pair))
        finally:
            wait(jobs)
        for job in jobs:
            job.result()
        with torch.cuda.stream(self.stream):
            self.raw.copy_(self.rgb, non_blocking=True)
            self.kin[0].copy_(self.state[:7], non_blocking=True)
            self.nav[0].copy_(self.state[7:], non_blocking=True)
            self.calibrate(calib)
            out = self.replay() if mode in ("trt-graph", REVIEW) else self.forward()
            result = refe.finish(*out, vx, packet["t_us"], t, packet["ego"].get("wheelbase_m", 2.8), refe.feedback(packet["ego"]))
            if audit is not None:
                audit(out)
        result["plan"].update(profile=mode, dtype="mixed-fp16-fp32", backend="TensorRT",
            engine_sha256=PLAN, version=BUILD, device=GPU, checkpoint=refe.SHA, graph=mode in ("trt-graph", REVIEW))
        return result

