"""Audit all recorded image hashes and compare repeated JPEG channel codes."""
from pathlib import Path
import numpy as np
from PIL import Image
import json
folder=Path(__file__).resolve().parents[1]/'evidence'
# Always report differences on the two display views separately from sensors.
def pixels(mode,tag):
    with Image.open(folder/f'cross-49-{mode}-{tag}.jpg') as f:
        return np.array(f.convert('RGB'),dtype=np.int16)
def check():
    import hashlib
    runs={m:json.loads((folder/f'cross-49-{m}.json').read_text(encoding='utf-8-sig'))['frames'] for m in ['base','control','local','reset']}
    diffs=[]
    for mode,frames in runs.items():
        for before,f in zip(runs['base'],frames,strict=True):
            for field in ['maps','packet','label','tick','calls','triangles']:
                assert before[field]==f[field],(mode,field,f['label'])
            if f['tick']==720:
                for c,pair in zip('flrb',f['maps'],strict=True):
                    for key in ['depth','instance']:
                        b=(folder/f"cross-49-{mode}-{f['label']}-{c}-{key}.png").read_bytes()
                        assert hashlib.sha256(b).hexdigest()==pair[key]
            for j,suffix in enumerate(['','-side','-f','-l','-r','-b']):
                tag=f['label']+suffix
                b=(folder/f'cross-49-{mode}-{tag}.jpg').read_bytes()
                assert hashlib.sha256(b).hexdigest()==f['digests'][j]
                if f['digests'][j]==before['digests'][j]:continue
                d=np.abs(pixels('base',tag)-pixels(mode,tag)).max(axis=2)
                yy,xx=np.nonzero(d)
                diffs.append(dict(mode=mode,tag=tag,role='display' if j<2 else 'sensor',changed=len(xx),pixels=d.size,
                                 max=int(d.max()),mean_peak=float(d.mean()),bounds=[int(v) for v in (xx.min(),yy.min(),xx.max(),yy.max())] if len(xx) else []))
    (folder/'cross-49-deltas.json').write_text(json.dumps(diffs,indent=2))
    for mode in ('control','local','reset'):
        display=[r for r in diffs if r['mode']==mode and r['role']=='display']
        sensors=[r for r in diffs if r['mode']==mode and r['role']=='sensor']
        print(mode,len(display),'display',len(sensors),'sensor')
        if mode!='local':
            print(display)
            print(sensors)
check()

def examine(mode,scene):
    path=folder/f'cross-49-{mode}-{scene}-r'
    ids=np.asarray(Image.open(str(path)+'-instance.png'))
    Y=np.asarray(Image.open(str(path)+'.jpg').convert('L'))
    v=Y[ids==1004]
    assert len(v)>1000
    return dict(pixels=int(v.size),median=float(np.median(v)),dark=int(np.sum(v<=8)),p90=float(np.percentile(v,90)))
rows={s:{m:examine(m,s) for m in ['base','local','reset']} for s in ['queue','night','sun']}
print(rows)
(folder/'cross-49-crops.json').write_text(json.dumps(rows,indent=2))
import hashlib
data=json.loads((folder/'cross-49-transition.json').read_text())
assert len(data)==44
out={}
for motion in ['fixed','moving']:
    for mode in ['base','local']:
        prev=None
        summary=[]
        for r in data:
            if (r['motion'],r['mode'])!=(motion,mode):continue
            base=folder/f'cross-49-transition-{motion}-'
            def load(key,ext,field):
                path=Path(str(base)+f"{key}-{r['tick']}."+ext)
                assert hashlib.sha256(path.read_bytes()).hexdigest()==r[field]
                return Image.open(path)
            ids=np.array(load('ids','png','instance'))
            y=np.array(load(mode,'jpg','image').convert('L'),dtype=np.int16)
            if prev is not None:
                if motion=='fixed':
                    assert np.array_equal(prev[0],ids) and prev[2]==r['depth']
                for actor in [301,302]:
                    mask=(ids==actor)&(prev[0]==actor)
                    if not np.any(mask):continue
                    delta=np.abs(y[mask]-prev[1][mask])
                    summary.append(dict(id=actor,tick=r['tick'],n=int(mask.sum()),mean=float(delta.mean()),p99=float(np.percentile(delta,99)),peak=int(delta.max()),jumps=int(np.sum(delta>8))))
            prev=(ids,y,r['depth'])
        out[motion+'_'+mode]=summary
        if motion=='fixed':
            for actor in [301,302]:
                q=[e for e in summary if e['id']==actor]
                print(motion,mode,actor,max(q,key=lambda e:e['mean']),max(q,key=lambda e:e['peak']))
(folder/'cross-49-changes.json').write_text(json.dumps(out,indent=2))

# Reference daylight brightness provides two geometric proxies only.
def region(mode,tag):
    name=f'cross-49-{mode}-{tag}-r'
    return np.array(Image.open(folder/(name+'.jpg')).convert('L'))[337:352,322:461]
day=region('base','sun')
paint=day>=180
road=day<=120
bands={}
for s in ('sun','night','queue'):
    for m in ['base','local']:
        y=region(m,s)
        bands[s+'_'+m]=dict(nPaint=int(paint.sum()),nRoad=int(road.sum()),paint=float(np.median(y[paint])),road=float(np.median(y[road])))
print(bands)
(folder/'cross-49-stripes.json').write_text(json.dumps(bands,indent=2))
