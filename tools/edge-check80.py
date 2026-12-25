"""Offline sensor scoring and deterministic reconstruction from recorded JPEGs."""
from edge80 import Rays
from probe80 import frames
import json
import sys
import time
from pathlib import Path
import numpy as np

def inspect(name):
    from ruts80 import Tracks
    mode=json.loads(Path('evidence/'+name+'.json').read_text())['experiment']
    truth=json.loads(Path(name+'-truth80.json').read_text())
    out=[]
    errors=[]
    for i,(rgb,c,f) in enumerate(frames(name)):
        if not i:
            rays=Tracks(c,refine=mode!='tracks',centred=mode=='tracks3') if mode.startswith('tracks') else Rays(c)
            if isinstance(rays, Rays) and not isinstance(rays, Tracks):
                rays.prepare()
        t=time.perf_counter()
        edge=rays.read(rgb)
        ms=1000*(time.perf_counter()-t)
        g=truth[i]
        assert g['tick']==f['tick']
        row=dict(**g,estimated=edge,ms=ms)
        if edge:
            errors.append([i,edge['offset']-g['edge'],edge['slope']-g['slope'],edge['support'],edge['votes'],ms])
        out.append(row)
    assert len(out)==len(truth)
    d=np.array(errors)
    print(name,len(errors),'of',len(truth))
    if len(errors):
        report(d)
    Path('evidence/'+name+'-edge80.json').write_text(json.dumps(out))

def report(d):
    print('signed median',np.median(d,axis=0).round(4))
    print('absolute p95, max',np.percentile(abs(d),[95,100],axis=0).round(4))
    print('worst',d[np.argsort(-abs(d[:,1]))[:4]].round(4))
if __name__=='__main__':
    for name in sys.argv[1:]:
        assert name.replace('-','').isalnum()
        inspect(name)
