"""Verify the stored framebuffer and JPEG hashes, then compare fresh sessions."""
from collections import defaultdict
from pathlib import Path
import hashlib
import io
import json
import zipfile

import numpy as np
from PIL import Image

base = Path(__file__).resolve().parents[1] / "evidence"


def check(kind):
    path = base/f"{kind}106-stage"
    raw = json.loads(path.with_suffix(".json").read_bytes())
    assert len(raw["sessions"]) == 3 and not raw["errors"]
    groups = defaultdict(list)
    for row in raw["samples"]:
        hashes = row.get("hashes") or {row["cam"]: row["jpeg"]}
        for camera, jpeg in hashes.items():
            framebuffer = row["raw"] if kind == "serial" or camera == "CAM_B0" else None
            groups[row["hour"], row["tick"], camera].append((jpeg, framebuffer))
    assert len(groups) == 48
    with zipfile.ZipFile(path.with_suffix(".zip")) as z:
        assert json.loads(z.read("manifest.json")) == raw
        for key in z.namelist():
            if key != "manifest.json":
                assert hashlib.sha256(z.read(key)).hexdigest() == key.split(".")[0]
        report = {"jpeg_groups": 48, "raw_groups": 0, "jpeg_changes": 0, "raw_changes": 0, "details": []}
        for (hour, tick, camera), rows in groups.items():
            assert len(rows) == 3
            jpegs = set(j for j, _ in rows)
            buffers = set(b for _, b in rows if b)
            report["raw_groups"] += int(bool(buffers))
            report["jpeg_changes"] += int(len(jpegs) > 1)
            report["raw_changes"] += int(len(buffers) > 1)
            if len(jpegs) < 2 and len(buffers) < 2:
                continue
            delta = {"hour": hour, "tick": tick, "camera": camera}
            if buffers:
                frames = np.stack([np.frombuffer(z.read(b+".rgba"), np.uint8).reshape(512, 960, 4)[::-1] for b in sorted(buffers)])
                spread = np.ptp(frames, axis=0)
                y, x = np.where(spread.any(axis=2))
                delta.update(raw_pixels=len(x), raw_max=int(spread.max()),
                             raw_xy=list(map(list, zip(x.tolist()[:15], y.tolist()[:15]))))
                images = np.stack([np.array(Image.open(io.BytesIO(z.read(j+".jpg"))).convert("RGB")) for j in sorted(jpegs)])
                spread = np.ptp(images, axis=0)
                delta.update(decoded_pixels=int(spread.any(axis=2).sum()), decoded_max=int(spread.max()))
            report["details"].append(delta)
    return report


if __name__ == "__main__":
    result = {k: check(k) for k in ("pixels", "serial")}
    (base/"framecheck106.json").write_text(json.dumps(result, indent=2)+"\n")
    print(result)
