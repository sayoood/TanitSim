"""Numerical audit of all changed daytime JPEGs. No image is modified."""
import io
import json
import zipfile
from pathlib import Path
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parent.parent/'evidence'
a = zipfile.ZipFile(root/'crossing75-new.zip')
b = zipfile.ZipFile(root/'sensors76-installed.zip')
rows = []
for name in a.namelist():
    if not name.endswith('.jpg') or a.read(name) == b.read(name):
        continue
    x,y = [np.asarray(Image.open(io.BytesIO(f.read(name))).convert('RGB')).astype('int16') for f in (a,b)]
    d = abs(x-y)
    v,u = np.where(np.any(d,axis=2))
    bounds = list(map(int,(u.min(),v.min(),u.max(),v.max()))) if len(v) else []
    rows.append(dict(name=name,pixels=int(len(v)),total=int(d.shape[0]*d.shape[1]),
                     max=int(d.max()),mean=float(d.mean()),bounds=bounds,over8=int((d.max(axis=2)>8).sum())))
print(rows)
(root/'diff76.json').write_text(json.dumps(rows,indent=2))
