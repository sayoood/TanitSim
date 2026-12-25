"""Count the dense multiply-adds in the native 4-camera transformer trunk."""
import ast
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
src = ast.parse((root / "tools/c1_model.py").read_text(encoding="utf-8-sig"))
def members(name):
    return next(x for x in src.body if isinstance(x, ast.ClassDef) and x.name == name).body

cfg = {v.target.id: ast.literal_eval(v.value) for v in members("REFeConfig")
       if isinstance(v, ast.AnnAssign) and isinstance(v.value, ast.Constant)}
N, D, B, P, R = [cfg[k] for k in ("n_cameras", "width", "depth", "patch", "lora_rank")]
assert (N, D, B, P, R) == (4, 1024, 24, 16, 32)
M = (cfg["img_h"] // P) * (cfg["img_w"] // P)
S = M + 1 + next(x.value.value for x in members("VitS16")
                 if isinstance(x,ast.Assign) and x.targets[0].id=="N_DINOV3_REG")
assert (M, S) == (1920, 1925)
mac = dict(
    conv=N * M * D * 3 * P ** 2,
    projections=N * B * S * 4 * D ** 2,
    adapters=N * B * S * 4 * D * R,
    mlp=N * B * S * 2 * D * int(cfg["mlp_ratio"] * D),
    attention=N * B * 2 * S ** 2 * D,
)
tf = 2 * sum(mac.values()) / 1e12
metrics = json.loads((root / "evidence/spark21a-metrics.json").read_text(encoding="utf-8-sig"))["summary"]
out = dict(input=[4,3,cfg["img_h"],cfg["img_w"]],patches=M,tokens=S,width=D,blocks=B,
           denseMAC=mac,TFLOP_per_step=tf,TFLOP_per_second_10Hz=tf*10,
           illustrative_ms_at_measured_20_2_TFLOPS=1000*tf/20.2,
           measured_network_median_ms=metrics["eager"]["network_median_ms"],
           measured_total_median_ms=metrics["eager"]["median_ms"],
           convention="two FLOPs per MAC, dense full attention, unmerged adapters, trunk only, excludes normalization, softmax, scoring and transport")
print(json.dumps(out,indent=2))
(root / "evidence/c1-compute.json").write_text(json.dumps(out,indent=2)+"\n",encoding="utf-8")
