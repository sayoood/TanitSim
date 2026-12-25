"""Check the first installed run against the long sweep, including all differing bytes."""
import json
import zipfile
import hashlib
import torch
from infer84 import r,ev,inputs,assess,p,Runtime,digest
from sensitivity82 import pixels


@torch.inference_mode()
def run():
    _, pairs, rows=inputs()
    original=json.loads((ev/'infer84.json').read_text())
    path=ev/'spray84-installed.zip'
    records=[]
    with zipfile.ZipFile(path) as z:
        for idx,(pair,row) in enumerate(zip(pairs,rows,strict=True)):
            for mode in ('on','off'):
                if f"{row['i']}-{mode}-CAM_B0.jpg" not in z.namelist():
                    continue
                prev=pair[mode]
                images={c:z.read(f"{row['i']}-{mode}-{c}.jpg") for c in r.ORDER}
                new=dict(prev, images=images)
                changed={c:pixels(prev,new,c) for c in r.ORDER if prev['images'][c]!=images[c]}
                if not changed:
                    continue
                print(row['i'],mode,changed,flush=True)
                records.append((idx,mode,prev,new,dict(i=row['i'],mode=mode,changed=changed,
                     sha=[hashlib.sha256(b).hexdigest() for b in images.values()])))
    for key in ('native','graph'):
        rt=None if key=='native' else Runtime()
        if rt:
            rt.prepare('trt-graph',pairs[0]['on']['calibration'])
        try:
            for idx,mode,prev,new,rec in records:
                a=assess(prev,rt)
                assert a['sha256']==original['rows'][idx][key][mode]['sha256']
                b=assess(new,rt)
                rec[key]=dict(result=b,comparison=p.compare(a,b))
                print(key,a['index'],b['index'],rec[key]['comparison']['last_xy_m'])
        finally:
            if rt:
                rt.pool.shutdown()
    (ev/'recheck84.json').write_text(json.dumps(dict(source=digest(path),rows=[v[-1] for v in records]),allow_nan=False))


if __name__=='__main__':
    run()
