"""Locate the first differing camera and control, accounting for input pose."""
import json
import hashlib
import io
import zipfile
import numpy as np
from pathlib import Path
from PIL import Image

def compare(light):
    files=[Path('evidence/drive109-exit-'+kind+'-'+light) for kind in ('stage','installed')]
    runs=[json.loads(path.with_suffix('.json').read_text()) for path in files]
    records=list(zip(*(r['rows'] for r in runs)))
    assert runs[0]['initial']==runs[1]['initial']
    keys={'cameras':lambda r:r['sha'],'ego':lambda r:r['ego'],'control':lambda r:r['answer'],
          'candidate':lambda r:r['raw']['plan']['index'],'preview':lambda r:r['pedals']['applied'],
          'navigation':lambda r:r['navigation']}
    first={k:next((a['tick'] for a,b in records if f(a)!=f(b)),None) for k,f in keys.items()}
    out=dict(light=light,common_count=len(records),first_different_tick=first,images={})
    if first['cameras'] is None:
        return out
    tick=first['cameras']
    a,b=next((x,y) for x,y in records if x['tick']==tick)
    out.update(same_ego=a['ego']==b['ego'],same_navigation=a['navigation']==b['navigation'],
               steering_change=b['answer']['steer']-a['answer']['steer'],
               brake_change=b['answer']['brake']-a['answer']['brake'])
    for name,value in a['sha'].items():
        if b['sha'][name]==value:
            continue
        images=[]
        for path,r in zip(files,[a,b]):
            with zipfile.ZipFile(path.with_suffix('.zip')) as z:
                buf=z.read(str(tick)+'-'+name+'.jpg')
            assert hashlib.sha256(buf).hexdigest()==r['sha'][name]
            images.append(np.asarray(Image.open(io.BytesIO(buf)).convert('RGB'),dtype=np.int16))
        dif=np.abs(images[1]-images[0])
        y,x=np.where(dif.max(axis=2)>0)
        box=[int(x.min()),int(y.min()),int(x.max()),int(y.max())] if x.size else None
        out['images'][name]=dict(changed_pixels=int(x.size),max_channel=int(dif.max()),bounds_xyxy=box)
    return out

if __name__=='__main__':
    rows=[compare(k) for k in ('day','night')]
    Path('evidence/repeat109.json').write_text(json.dumps(rows,indent=2))
    print(rows)
