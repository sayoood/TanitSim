"""Inspect fixed crops of the right camera. RGB levels are JPEG channel codes."""
from pathlib import Path
import numpy as np
from PIL import Image
import json
folder=Path(__file__).resolve().parents[1]/'evidence'
def stats(pix):
    peak=np.max(pix,axis=-1)
    return dict(pixels=peak.size,dark_percent=round(100*np.mean(peak<=8),2),median=float(np.median(pix)),
         p90=float(np.percentile(pix,90)),sd=float(np.std(pix)))
rows={}
for mode in ('base','local','reset'):
    pix=np.asarray(Image.open(folder/f'gloss-46-{mode}-lamp-r.jpg').convert('RGB'))
    assert pix.shape==(512,960,3)
    areas=dict(door=pix[342:383,701:820],glass=pix[293:315,701:820],tyre=pix[391:408,776:809],
        shop=pix[120:240,268:660],snow=pix[468:500,312:482])
    rows[mode]={k:stats(v) for k,v in areas.items()}
    print(mode,[(k,r['dark_percent'],r['median'],round(r['sd'],2)) for k,r in rows[mode].items()])
assert rows['base']==rows['reset']
(folder/'gloss-46-pixels.json').write_text(json.dumps(rows,indent=2))


# Always report differences on the two display views separately from sensors.
def pixels(mode,tag):
    with Image.open(folder/f'gloss-46-{mode}-{tag}.jpg') as f:
        return np.array(f.convert('RGB'),dtype=np.int16)
def check():
    import hashlib
    runs={m:json.loads((folder/f'gloss-46-{m}.json').read_text(encoding='utf-8-sig'))['frames'] for m in ['base','control','local','reset']}
    diffs=[]
    for mode,frames in runs.items():
        for before,f in zip(runs['base'],frames,strict=True):
            for field in ['maps','packet','label','tick','calls','triangles']:
                assert before[field]==f[field],(mode,field,f['label'])
            if f['tick']==486:
                for c,pair in zip('flrb',f['maps'],strict=True):
                    for key in ['depth','instance']:
                        b=(folder/f"gloss-46-{mode}-{f['label']}-{c}-{key}.png").read_bytes()
                        assert hashlib.sha256(b).hexdigest()==pair[key]
            for j,suffix in enumerate(['','-side','-f','-l','-r','-b']):
                tag=f['label']+suffix
                b=(folder/f'gloss-46-{mode}-{tag}.jpg').read_bytes()
                assert hashlib.sha256(b).hexdigest()==f['digests'][j]
                if f['digests'][j]==before['digests'][j]:continue
                d=np.abs(pixels('base',tag)-pixels(mode,tag)).max(axis=2)
                yy,xx=np.nonzero(d)
                diffs.append(dict(mode=mode,tag=tag,role='display' if j<2 else 'sensor',changed=len(xx),pixels=d.size,
                                 max=int(d.max()),mean_peak=float(d.mean()),bounds=[int(v) for v in (xx.min(),yy.min(),xx.max(),yy.max())] if len(xx) else []))
    (folder/'gloss-46-deltas.json').write_text(json.dumps(diffs,indent=2))
    for mode in ('control','local','reset'):
        display=[r for r in diffs if r['mode']==mode and r['role']=='display']
        sensors=[r for r in diffs if r['mode']==mode and r['role']=='sensor']
        print(mode,len(display),'display',len(sensors),'sensor')
        if mode!='local':
            print(display)
            assert not sensors
check()
