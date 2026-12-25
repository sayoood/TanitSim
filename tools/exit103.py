"""Paired offline command interventions. Never send these commands to a live vehicle."""
import json
import torch
import numpy as np
from estate103 import packets, trial, r, ev, digest


@torch.inference_mode()
def run():
    assert not r.shared_pool and r.PROFILE == 'reference' and __debug__
    source = ev / 'orchard103-installed.zip'
    profiles = json.loads((ev/'review103.json').read_text())
    reference = json.loads((ev/'orchard103-responses.json').read_text())
    assert profiles['model']==reference['model']==r.SHA
    assert reference['source']==digest(source)
    controls=[]
    for i,(frame,pkt) in enumerate(packets(source)):
        if frame['tick'] not in (1110,1260) or not frame['current']:
            continue
        row=profiles['cases'][i//2]
        assert row['tick']==frame['tick'] and row['hour']==frame['hour'] and row['command']=='left'
        traces={}
        for command in ('left','straight','right'):
            nav=dict(command=command,one_hot=[int(k==command) for k in r.COMMANDS])
            (_,answer),meta=trial(r.model,dict(pkt,navigation=nav))
            if command=='left':
                assert meta['control']==reference['rows'][i//2]['new']['control']
            xy=np.asarray(answer['plan']['trajectory'])[:,:2]
            err=np.linalg.norm(xy-np.asarray(row['pilotXY']),axis=-1)
            traces[command]=dict(hash=meta['control'],index=meta['index'],steer=answer['steer'],
                                 ade=float(err.mean()),fde=float(err[-1]),xy=xy.tolist())
        print(frame['tick'],frame['hour'],[(k,v['index'],round(v['ade'],3),round(v['fde'],3)) for k,v in traces.items()])
        controls.append(dict(tick=frame['tick'],hour=frame['hour'],native='left',tests=traces))
    assert len(controls)==4
    (ev/'exit103.json').write_text(json.dumps(dict(model=r.SHA,source=digest(source),rows=controls),indent=2,allow_nan=False)+'\n')


if __name__=='__main__':
    run()
