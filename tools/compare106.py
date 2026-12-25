"""Compare synchronized runs until their first differing inputs. Decode as in refe.py."""
import hashlib
import io
import json
from pathlib import Path
import zipfile

import numpy as np
from PIL import Image, __version__ as pillow


ev = Path(__file__).resolve().parents[1] / "evidence"


def inspect(light):
    sources = [ev / f"drive106-stage-{light}-new-branch-{suffix}" for suffix in ("full", "continuous")]
    a, b = [json.loads(p.with_suffix(".json").read_bytes()) for p in sources]
    assert a["initial"] == b["initial"] and a["rig"] == b["rig"]
    assert a["restored"]["tick"] == 3210 and "restored" not in b
    summary = {"light": light, "pillow": pillow, "same_input_decisions": 0, "change": None,
               "first_different_candidate_tick": None, "first_different_ego_tick": None,
               "end_ticks": [d["end"]["tick"] for d in (a, b)]}
    for x, y in zip(a["rows"], b["rows"]):
        tick = x["tick"]
        assert y["tick"] == tick
        p, q = (r["answer"]["plan"] for r in (x, y))
        if x["ego"] != y["ego"] and summary["first_different_ego_tick"] is None:
            summary["first_different_ego_tick"] = tick
        if p["index"] != q["index"] and summary["first_different_candidate_tick"] is None:
            summary["first_different_candidate_tick"] = tick
        if summary["change"] is not None:
            continue
        if all(x[key] == y[key] for key in ("sha", "ego", "navigation")):
            summary["same_input_decisions"] += 1
            assert p["trajectory"] == q["trajectory"] and x["states"] == y["states"]
            continue
        cameras = {}
        for cam in x["sha"]:
            if x["sha"][cam] == y["sha"][cam]:
                continue
            pair = []
            for source, row in zip(sources, (x, y)):
                with zipfile.ZipFile(source.with_suffix(".zip")) as z:
                    data = z.read(f"{tick}-{cam}.jpg")
                assert hashlib.sha256(data).hexdigest() == row["sha"][cam]
                with Image.open(io.BytesIO(data)) as image:
                    assert image.size == (960, 512)
                    pair.append(np.array(image.convert("RGB"), dtype=np.int16))
            diff = np.abs(pair[0]-pair[1])
            rows, cols = np.where(diff.any(axis=2))
            cameras[cam] = dict(pixels=int(rows.size), max_code_delta=int(diff.max()),
                                bbox_xyxy=[int(cols.min()), int(rows.min()), int(cols.max()), int(rows.max())] if rows.size else None)
        summary["change"] = dict(tick=tick, cameras=cameras, ego_equal=x["ego"] == y["ego"],
                                 navigation_equal=x["navigation"] == y["navigation"],
                                 index=[p["index"], q["index"]], brake=[x["answer"]["brake"], y["answer"]["brake"]],
                                 max_xy_m=float(np.linalg.norm((np.array(p["trajectory"])-np.array(q["trajectory"]))[:, :2], axis=1).max()))
    return summary


if __name__ == "__main__":
    results = [inspect(light) for light in ("day", "night")]
    print(results)
    (ev/"compare106.json").write_text(json.dumps(results, indent=2, allow_nan=False)+"\n")
