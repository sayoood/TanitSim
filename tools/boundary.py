"""Quantify the repeatability of a resumed C1 observation."""
import io
import sys
calibrated = "--calibrated" in sys.argv
trial = "calibrated" if calibrated else "support"
import json
import zipfile
from pathlib import Path
import numpy as np
from PIL import Image

root=Path(__file__).resolve().parents[1]/'evidence'
def sample(name,j):
    with zipfile.ZipFile(root/('REFe-circle-'+trial+name+'.zip')) as z:
        frames=json.loads(z.read('manifest.json'))['frames']
        f=frames[j]
        for r in frames:
            if r.get('impacts'):
                print(r['tick'],r['impacts'])
        return f,{c:z.read(v) for c,v in f['paths'].items()}

def compare():
    a,aa=sample('',-1)
    b,bb=sample('-next',0)
    out={}
    assert a['tick']==b['tick']==(1020 if calibrated else 1140)
    for field in ('ego','cars','people','weather','nav','signals','elevated'):
        assert a[field]==b[field]
    for name in aa:
        x,y=[np.asarray(Image.open(io.BytesIO(m[name])).convert('RGB')).astype(np.int16) for m in (aa,bb)]
        d=np.abs(x-y)
        u,v=np.where(d.max(axis=2)>0)
        out[name]=dict(identical=aa[name]==bb[name],mean_abs=float(d.mean()),max_abs=int(d.max()),changed=int(u.size),
                       affected_xyxy=[int(v.min()),int(u.min()),int(v.max()),int(u.max())] if u.size else None)
    print(out)
    (root/('calibrated-boundary.json' if calibrated else 'control-boundary.json')).write_text(json.dumps(dict(tick=a['tick'],frames=out),indent=2))

if __name__=='__main__':
    compare()
