"""Audit all recorded image hashes and compare repeated JPEG channel codes."""
from pathlib import Path
import numpy as np
from PIL import Image
import json
folder=Path(__file__).resolve().parents[1]/'evidence'
# Always report differences on the two display views separately from sensors.
def pixels(mode,tag):
    with Image.open(folder/f'side-48-{mode}-{tag}.jpg') as f:
        return np.array(f.convert('RGB'),dtype=np.int16)
def check():
    import hashlib
    runs={m:json.loads((folder/f'side-48-{m}.json').read_text(encoding='utf-8-sig'))['frames'] for m in ['base','control','local','reset']}
    diffs=[]
    for mode,frames in runs.items():
        for before,f in zip(runs['base'],frames,strict=True):
            for field in ['maps','packet','label','tick','calls','triangles']:
                assert before[field]==f[field],(mode,field,f['label'])
            if f['tick']==720:
                for c,pair in zip('flrb',f['maps'],strict=True):
                    for key in ['depth','instance']:
                        b=(folder/f"side-48-{mode}-{f['label']}-{c}-{key}.png").read_bytes()
                        assert hashlib.sha256(b).hexdigest()==pair[key]
            for j,suffix in enumerate(['','-side','-f','-l','-r','-b']):
                tag=f['label']+suffix
                b=(folder/f'side-48-{mode}-{tag}.jpg').read_bytes()
                assert hashlib.sha256(b).hexdigest()==f['digests'][j]
                if f['digests'][j]==before['digests'][j]:continue
                d=np.abs(pixels('base',tag)-pixels(mode,tag)).max(axis=2)
                yy,xx=np.nonzero(d)
                diffs.append(dict(mode=mode,tag=tag,role='display' if j<2 else 'sensor',changed=len(xx),pixels=d.size,
                                 max=int(d.max()),mean_peak=float(d.mean()),bounds=[int(v) for v in (xx.min(),yy.min(),xx.max(),yy.max())] if len(xx) else []))
    (folder/'side-48-deltas.json').write_text(json.dumps(diffs,indent=2))
    for mode in ('control','local','reset'):
        display=[r for r in diffs if r['mode']==mode and r['role']=='display']
        sensors=[r for r in diffs if r['mode']==mode and r['role']=='sensor']
        print(mode,len(display),'display',len(sensors),'sensor')
        if mode!='local':
            print(display)
            print(sensors)
check()

def examine(mode,scene):
    path=folder/f'side-48-{mode}-{scene}-r'
    ids=np.asarray(Image.open(str(path)+'-instance.png'))
    Y=np.asarray(Image.open(str(path)+'.jpg').convert('L'))
    crop=np.s_[280:310,580:610]
    assert np.all(ids[crop]==301)
    body=Y[crop]
    v=Y[ids==301]
    return dict(pixels=int(v.size),median=float(np.median(v)),bodyMedian=float(np.median(body)),
                bodyDark=int(np.sum(body<=8)),bodyMax=int(body.max()),bodySd=float(np.std(body)))
rows={s:{m:examine(m,s) for m in ['base','local','reset']} for s in ['queue','night','sun']}
print(rows)
(folder/'side-48-crops.json').write_text(json.dumps(rows,indent=2))

