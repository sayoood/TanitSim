"""Numerical comparison of archived full-size camera JPEGs. No image is modified."""
import hashlib
import io
import json
from pathlib import Path
import sys
import zipfile
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parent.parent/'evidence'
def load(key):
    return json.loads((root/(key+'.json')).read_text())
def sha(data):
    return hashlib.sha256(data).hexdigest()
def compare(label):
    assert label.replace('-','').isalnum()
    rig = load('rig82-'+label)
    name = rig['source']
    baseline = [json.loads(x) for x in (root/(name+'-trace.jsonl')).read_text().splitlines()]
    names=rig['setup']['names']
    rows=[]
    selections=[]
    for s in rig['samples']:
        if s['pass']:
            continue
        for j,h in enumerate(s['hash']):
            old=baseline[s['i']]['jpeg'][j]
            if h!=old:
                selections.append((s['tick'],names[j],h,old))
    with zipfile.ZipFile(root/('rig82-'+label+'.zip')) as current:
        for part in load(name)['files']:
            if not selections:
                break
            with zipfile.ZipFile(root/Path(part['path']).name) as z:
                table={x['tick']:x for x in json.loads(z.read('manifest.json'))['frames']}
                for tick,c,h,old in selections[:]:
                    if tick not in table:
                        continue
                    a=z.read(table[tick]['paths'][c])
                    b=current.read(h+'.jpg')
                    assert sha(a)==old and sha(b)==h
                    p,q=[np.asarray(Image.open(io.BytesIO(data)).convert('RGB')).astype('int16') for data in (a,b)]
                    delta=np.abs(p-q)
                    y,x=np.where(delta.max(axis=2)>0)
                    bounds=list(map(int,(x.min(),y.min(),x.max(),y.max()))) if len(x) else []
                    rows.append(dict(tick=tick,camera=c,original=old,replay=h,
                       pixels=len(x),maxDelta=int(delta.max()),meanDelta=float(delta.mean()),bounds=bounds))
                    selections.remove((tick,c,h,old))
    assert not selections
    print(label,len(rows),'of',rig['limit']*4,'JPEGs changed')
    print(rows[:2])
    (root/('diff82-'+label+'.json')).write_text(json.dumps(rows,indent=2))
if __name__=='__main__':
    for label in sys.argv[1:]:
        compare(label)
