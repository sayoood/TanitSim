"""TaniWorld adapter for the single private Stage-2 REFe P5C C1 planner."""
import hashlib
import io
import json
import math
import os
import sys
from pathlib import Path
import time
import zipfile

import numpy as np
from PIL import Image
from scipy.spatial.transform import Rotation
import torch

from c1_model import REFe, REFeConfig
from preset import exact_profile
from tracking import feedback, kinematics, pursue, rank, TRACKER

ROOT = Path(__file__).resolve().parents[1]
SHA = "f09949e2a5f2f9661ad47457e77ddfd10f49117d64e095487809c1d04f7a34a4"
LOCAL = ROOT / "model" / "model_final.pt"
CACHE = Path.home() / ".cache" / "taniworld" / "p5c" / "c1" / "model_final.pt"
WEIGHTS = Path(os.environ.get("TANI_REFE_WEIGHTS", LOCAL if LOCAL.is_file() else CACHE))
ORDER = ("CAM_F0", "CAM_L0", "CAM_R0", "CAM_B0")
COMMANDS = ("left", "straight", "right", "unknown")
DEVICE = "cuda"
PROFILE = os.environ.get("TANI_REFE_MODE", "reference")
if PROFILE not in ("reference", "preview", "bf16"):
    raise ValueError("TANI_REFE_MODE must be reference, preview or bf16")
DTYPE = torch.float32 if PROFILE == "reference" else torch.bfloat16
SCALE = 2 if PROFILE == "preview" else 1
if PROFILE == "reference":
    torch.backends.cuda.matmul.allow_tf32 = False
    torch.backends.cudnn.allow_tf32 = False
if SCALE not in (1, 2):
    raise ValueError("TANI_REFE_SCALE must be 1 or 2")
# The unified-memory worker installs its allocator cap before importing this module.
shared_pool = os.environ.get("TANI_SPARK_CAPPED") == "1"
if shared_pool and torch.cuda.get_per_process_memory_fraction() > .04:
    raise RuntimeError("The Spark GPU allocation cap is missing")
torch.set_num_threads(2 if shared_pool else 4)


def load():
    with WEIGHTS.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != SHA:
            raise ValueError("REFe C1 weight digest mismatch")
    # Stream storages to their final device. Avoid a retained CPU copy on GB10.
    state = torch.load(WEIGHTS, weights_only=True, map_location=DEVICE if shared_pool else "cpu", mmap=not shared_pool)
    meta = state["meta"]
    if (meta["ego_yaw_scale"], meta["ego_yaw_slot"], meta["nav_mode"]) != (10., 4, "command"):
        raise ValueError("Unexpected checkpoint convention")
    net = REFe(REFeConfig(nav_mode="command", detach_scorer_context=False))
    net.load_state_dict(state["model"], strict=True, assign=True)
    return net.to(DEVICE, dtype=DTYPE).eval()


def make_calibration(rows):
    baked = exact_profile(rows,model)
    if baked is not None:
        return torch.tensor([baked], dtype=torch.float64)
    if any(c.get('distortion') for c in rows):
        raise ValueError("Unrecognized C1 distortion model")
    out = []
    # Camera (+right,+down,+front) into rear axle (+front,+left,+up).
    base = Rotation.from_matrix([[0, 0, 1], [-1, 0, 0], [0, -1, 0]])
    for c in rows:
        k = c["K"]
        orient = Rotation.from_euler("ZYX", [-c["yaw"], -c["pitch"], -c["roll"]], degrees=True) * base
        x, y, z, w = orient.as_quat()
        sx, sy = 1920 / c["width"], 1080 / c["height"]
        out.append([k[0][0]*sx, k[1][1]*sy, k[0][2]*sx, k[1][2]*sy,
                    0, 0, 0, 0, 0, c["forward"]+1.4, -c["right"], c["up"], w, x, y, z])
    return torch.tensor([out], dtype=torch.float64)


def track(path, speed, wheelbase=2.8):
    # Pure pursuit of model waypoints. The ego controller has no access to the route geometry.
    x, y, _ = path[5]
    norm2 = max(x*x + y*y, 3.0)
    steer = float(np.clip(-math.atan2(2*wheelbase*y, norm2) / .57, -.78, .78))
    desired = float(np.clip(path[4, 0], 0, 32))
    error = desired - speed
    return dict(steer=steer, throttle=float(np.clip(error*.55, 0, 1)), brake=float(np.clip(-error*.35, 0, 1)))


model = load()


def decode_jpeg(data):
    with Image.open(io.BytesIO(data)) as image:
        if image.size != (960, 512):
            raise ValueError("Unexpected image size")
        return np.asarray(image.convert("RGB"))


def inputs(*, images, ego, navigation, calibration, t_us, pool=None):
    if tuple(images) != ORDER or tuple(c["name"] for c in calibration) != ORDER:
        raise ValueError("C1 camera order mismatch")
    decode = pool.map if pool else map
    rgb = np.stack(list(decode(decode_jpeg, images.values())))
    if rgb.shape != (4, 512, 960, 3):
        raise ValueError("C1 expects 4x512x960 RGB")
    frames = torch.from_numpy(rgb).to(DEVICE).permute(0, 3, 1, 2).unsqueeze(0).to(DTYPE) / 255
    if PROFILE == "reference":
        frames = frames.contiguous()
    if SCALE == 2:
        frames = torch.nn.functional.avg_pool2d(frames.squeeze(0), 2).unsqueeze(0)
    vx, vy = ego["vx"], ego["vy"]
    kin = torch.tensor([kinematics(ego)], dtype=DTYPE, device=DEVICE)
    command = torch.tensor([[float(navigation["command"] == k) for k in COMMANDS]], dtype=DTYPE, device=DEVICE)
    return frames, kin, command, make_calibration(calibration)


def finish(traj, score, vx, t_us, start, wheelbase=2.8, enhanced=False, *, tracker=TRACKER):
    p = score.float().sigmoid()[0]
    value = rank(p, enhanced)
    best = int(torch.argmax(value).item())
    path = traj[0, best].float().cpu().numpy()
    if not np.isfinite(path).all() or not torch.isfinite(value).all():
        raise ValueError("nonfinite reference output")
    control = pursue(path, vx, wheelbase, tracker=tracker) if enhanced else track(path, vx, wheelbase)
    control["plan"] = {"name": "REFe P5C C1", "profile": PROFILE, "dtype": str(DTYPE), "scale": SCALE, "t_us": t_us, "index": best,
                       "predicted_score": float(value[best]), "trajectory": path.tolist(),
                       "inference_ms": round((time.perf_counter() - start)*1000, 2)}
    if enhanced:
        control["plan"].update(tracker=tracker, ddc=float(p[best,5]))
    if wheelbase != 2.8:
        control["plan"]["wheelbase_m"] = wheelbase
    return control





@torch.inference_mode()
def predict(**packet):
    start = time.perf_counter()
    frames, kin, command, calibration = inputs(**packet)
    result = model(frames, kin, command, calib=calibration)
    return finish(*result, packet["ego"]["vx"], packet["t_us"], start, packet["ego"].get("wheelbase_m", 2.8), feedback(packet["ego"]))


def offline(source):
    result = []
    with zipfile.ZipFile(source) as z:
        meta = json.loads(z.read("manifest.json"))
        for row in meta["frames"]:
            if not all(name in row["paths"] for name in ORDER):
                continue
            e = row["ego"]
            item = predict(images={k: z.read(row["paths"][k]) for k in ORDER},
                           ego={"vx": e["v"], "vy": 0, "ax": e["acc"], "ay": -e["yaw"]*e["v"], "yaw_rate": -e["yaw"],
                                **({"tire_steering_angle":-e["steer"]} if meta["config"].get("refeMode")=="feedback" else {}),
                                **({"wheelbase_m": 2.95} if e.get("model") in ("a6", "avant") else {"wheelbase_m": 2.764} if e.get("model") == "q4" else {})},
                           navigation={"command": row["nav"]["command"]}, calibration=meta["rig"][:4], t_us=row["t_us"])
            result.append(item)
    return result


if __name__ == "__main__":
    if len(sys.argv) > 1:
        PROFILE = "preview" if sys.argv[1] == "2" else "bf16"
        DTYPE = torch.bfloat16
        model = model.to(DTYPE)
        SCALE = int(sys.argv[1])
    if SCALE not in (1, 2):
        raise ValueError("Supported scales 1 and 2")
    output = offline(ROOT/"evidence"/"TaniWorld-sample.zip")
    times = [r["plan"]["inference_ms"] for r in output[1:]]
    report = {"sha256": SHA, "scale": SCALE, "parameters": sum(t.numel() for t in model.parameters()),
              "device": torch.cuda.get_device_name(), "dtype": str(DTYPE), "calls": len(output),
              "warm_median_ms": float(np.median(times)), "warm_p95_ms": float(np.percentile(times, 95)),
              "peak_mib": torch.cuda.max_memory_allocated() / 2**20}
    print(report)
    print("first", output[0]["plan"]["trajectory"][4], "last", output[-1]["plan"]["trajectory"][4])
    path = ROOT/"evidence"/("refe-native.json" if PROFILE == "reference" else "refe-inference.json")
    if SCALE == 2:
        original = json.loads(path.read_text())["results"]
        assert [o["plan"]["t_us"] for o in original] == [o["plan"]["t_us"] for o in output]
        def xy(rows):
            return np.array([o["plan"]["trajectory"] for o in rows])[:, :, :2]
        diff = np.linalg.norm(xy(original) - xy(output), axis=-1)
        comparison = {"mean_waypoint_delta_m": float(diff.mean()), "mean_last_delta_m": float(diff[:, -1].mean()),
                      "max_last_delta_m": float(diff[:, -1].max()), "mean_1s_delta_m": float(diff[:, 4].mean())}
        print(comparison)
        report["comparison"] = comparison
        path = ROOT/"evidence"/"refe-half.json"
    path.write_text(json.dumps({**report, "results": output}, indent=2))

