"""Audit all recorded image hashes and compare repeated JPEG channel codes."""
from pathlib import Path
import numpy as np
from PIL import Image
import json
folder=Path(__file__).resolve().parents[1]/'evidence'
# Always report differences on the two display views separately from sensors.
def pixels(mode,tag):
    with Image.open(folder/f'glare-47-{mode}-{tag}.jpg') as f:
        return np.array(f.convert('RGB'),dtype=np.int16)
def check():
    import hashlib
    runs={m:json.loads((folder/f'glare-47-{m}.json').read_text(encoding='utf-8-sig'))['frames'] for m in ['base','control','local','reset']}
    diffs=[]
    for mode,frames in runs.items():
        for before,f in zip(runs['base'],frames,strict=True):
            for field in ['maps','packet','label','tick','calls','triangles']:
                assert before[field]==f[field],(mode,field,f['label'])
            if f['tick']==486:
                for c,pair in zip('flrb',f['maps'],strict=True):
                    for key in ['depth','instance']:
                        b=(folder/f"glare-47-{mode}-{f['label']}-{c}-{key}.png").read_bytes()
                        assert hashlib.sha256(b).hexdigest()==pair[key]
            for j,suffix in enumerate(['','-side','-f','-l','-r','-b']):
                tag=f['label']+suffix
                b=(folder/f'glare-47-{mode}-{tag}.jpg').read_bytes()
                assert hashlib.sha256(b).hexdigest()==f['digests'][j]
                if f['digests'][j]==before['digests'][j]:continue
                d=np.abs(pixels('base',tag)-pixels(mode,tag)).max(axis=2)
                yy,xx=np.nonzero(d)
                diffs.append(dict(mode=mode,tag=tag,role='display' if j<2 else 'sensor',changed=len(xx),pixels=d.size,
                                 max=int(d.max()),mean_peak=float(d.mean()),bounds=[int(v) for v in (xx.min(),yy.min(),xx.max(),yy.max())] if len(xx) else []))
    (folder/'glare-47-deltas.json').write_text(json.dumps(diffs,indent=2))
    for mode in ('control','local','reset'):
        display=[r for r in diffs if r['mode']==mode and r['role']=='display']
        sensors=[r for r in diffs if r['mode']==mode and r['role']=='sensor']
        print(mode,len(display),'display',len(sensors),'sensor')
        if mode!='local':
            print(display)
            print(sensors)
check()
a,b=[np.asarray(Image.open(folder/('glare-47-initial-'+m+'.jpg')),dtype=np.int16) for m in 'ab']
d=np.max(abs(a-b),axis=2)
y,x=np.nonzero(d)
print('Initial L frame A/B',int(d.max()),len(x),int(x.min()),int(x.max()),int(y.min()),int(y.max()))

# The independent review selected this patch over the following car.
# It is a local seam diagnostic, not a perceptual fidelity score.
def edge(mode):
    p=folder/f'glare-47-{mode}-lamp-b'
    crop=np.s_[330:375,520:652]
    image=np.asarray(Image.open(str(p)+'.jpg').convert('L'),dtype=np.int32)[crop]
    depth=np.asarray(Image.open(str(p)+'-depth.png'),dtype=np.int32)[crop]
    ids=np.asarray(Image.open(str(p)+'-instance.png'))[crop]
    assert np.all(ids==5) and np.all(depth>0)
    pairs=np.concatenate([np.abs(np.diff(image,axis=i))[np.abs(np.diff(depth,axis=i))<=1] for i in [0,1]])
    return dict(pairs=len(pairs),above64=int(np.sum(pairs>64)),max=int(pairs.max()),
                p99=round(float(np.percentile(pairs,99)),2),median=float(np.median(image)))
edges={m:edge(m) for m in ['base','control','local','reset']}
print(edges)
(folder/'glare-47-edges.json').write_text(json.dumps(edges,indent=2))

