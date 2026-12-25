"""Audit the archived JPEGs from the regular four-camera capture path."""
import argparse
import hashlib
import io
import itertools
import json
from collections import defaultdict
from pathlib import Path
from zipfile import ZipFile

import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[1] / "evidence"
cams = ("CAM_F0", "CAM_L0", "CAM_R0", "CAM_B0")


def check(tag, length, passes, sessions):
    base = root / ("packets107-" + tag)
    source = base.with_suffix(".json").read_bytes()
    data = json.loads(source)
    if sessions < 2 or passes < 2 or not (6 <= length <= 30):
        raise ValueError("Need at least two sessions, two passes and 6 to 30 poses")
    if len(data["sessions"]) != sessions or data["errors"]:
        raise ValueError("Incomplete run or browser error")
    seen = set()
    groups = defaultdict(dict)
    for row in data["samples"]:
        s, p, h, t = (row[k] for k in ("session", "pass", "hour", "tick"))
        if set(row["hashes"]) != set(cams) or (s,p,h,t) in seen or not (0 <= row["ms"] < 10000):
            raise ValueError("Invalid or duplicate sample")
        seen.add((s,p,h,t))
        for cam, digest in row["hashes"].items():
            groups[h,t,cam][s,p] = digest
    if seen != set(itertools.product(range(sessions), range(passes), (14.2,21.5), range(1110,1110+length*6,6))):
        raise ValueError("Missing or unexpected observations")
    diffs = []
    hashes = {digest for group in groups.values() for digest in group.values()}
    with ZipFile(base.with_suffix(".zip")) as z:
        names = {digest + ".jpg" for digest in hashes} | {"manifest.json"}
        if z.read("manifest.json") != source or sorted(z.namelist()) != sorted(names):
            raise ValueError("Archive and manifest disagree")
        pixels = {}
        for digest in hashes:
            raw = z.read(digest+".jpg")
            if hashlib.sha256(raw).hexdigest() != digest:
                raise ValueError("Camera file digest mismatch")
            with Image.open(io.BytesIO(raw)) as im:
                if im.size != (960,512) or im.mode != "RGB" or im.format != "JPEG":
                    raise ValueError("Unexpected camera encoding")
                pixels[digest] = np.asarray(im)
        for key, group in sorted(groups.items()):
            unique = set(group.values())
            if len(unique) < 2:
                continue
            delta = np.ptp(np.stack([pixels[h] for h in unique]),axis=0)
            yy,xx = np.where(np.any(delta!=0,axis=2))
            within = [s for s in range(sessions) if len({group[s,p] for p in range(passes)})>1]
            diffs.append(dict(key=key,variants=len(unique),withinSessions=within,
                              rgbPixels=len(yy),maxDelta=int(delta.max()),
                              bounds=[int(v) for v in (xx.min(),yy.min(),xx.max(),yy.max())] if len(yy) else None))
    other = {}
    for trial in ("light107-stage", "serial106-stage", "pixels106-stage", "packets107-stage"):
        if tag=="stage" and trial=="packets107-stage":
            continue
        if not (root/(trial+".json")).is_file():
            continue
        ext = defaultdict(set)
        for row in json.loads((root/(trial+".json")).read_bytes())["samples"]:
            for cam, digest in (row.get("hashes") or {row["cam"]:row["jpeg"]}).items():
                ext[row["hour"],row["tick"],cam].add(digest)
        keys = set(groups).intersection(ext)
        other[trial] = dict(common=len(keys),changed=sorted(k for k in keys if set(groups[k].values()) != ext[k]))
    ms = np.array([r["ms"] for r in data["samples"]])
    report = dict(source=base.name,sha256=hashlib.sha256(source).hexdigest(),
                  sessions=sessions,passes=passes,observations=len(ms),images=len(ms)*4,groups=len(groups),
                  uniqueFiles=len(hashes),changed=len(diffs),differences=diffs,comparisons=other,
                  captureRigMs=dict(p50=round(float(np.median(ms)),2),p95=round(float(np.percentile(ms,95)),2)))
    print(json.dumps(report,indent=2)[:1800])
    (root/(base.name+"-report.json")).write_text(json.dumps(report,indent=2)+"\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag",default="stage",choices=["stage","ordered","installed"])
    parser.add_argument("--sessions",default=4,type=int)
    parser.add_argument("--passes",default=2,type=int)
    parser.add_argument("--length",default=12,type=int)
    check(**vars(parser.parse_args()))
