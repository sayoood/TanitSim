"""Build a compact evaluation input from the local shadow archive. No model or credentials."""
import hashlib
import json
from pathlib import Path
import zipfile

src = Path("evidence/REFe-shadow.zip")
dest = Path("spark-samples21.zip")
proof = json.loads(src.with_suffix(".commands.json").read_text(encoding="utf-8"))
with src.open("rb") as f:
    assert hashlib.file_digest(f, "sha256").hexdigest() == proof["archive"]
idx = {r["tick"]:r for r in proof["rows"]}
with zipfile.ZipFile(src) as z, zipfile.ZipFile(dest,"w") as out:
    meta = json.loads(z.read("manifest.json"))
    rig = meta["rig"]
    keys = [c["name"] for c in rig]
    all_frames = [r for r in meta["frames"] if all(n in r["paths"] for n in keys)]
    frames = []
    for i, f in enumerate(all_frames):
        if i%5 and not f.get("result"):
            continue
        t = f["tick"]
        for name in keys:
            p = f["paths"][name]
            raw = z.read(p)
            out.writestr(p,raw)
        frames.append(dict(tick=t,t_us=f["t_us"],ego=f["ego"],nav=f["nav"],paths=f["paths"],
                           expected=idx[t]["plans"][1],live=bool(f.get("result"))))
    out.writestr("manifest.json",json.dumps(dict(frames=frames,rig=rig,source=proof["archive"])))
with dest.open("rb") as f:
    print(dest, len(frames), dest.stat().st_size, hashlib.file_digest(f, "sha256").hexdigest())

