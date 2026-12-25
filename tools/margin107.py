"""Paired open-loop replay of every post-handoff decision from both unassisted trials."""
import json
from hashlib import sha256
from time import perf_counter
from zipfile import ZipFile

import numpy as np
import torch

from crossing75 import Runtime, r, p, api, digest, assess, ev, PLAN
from commands import tensor_hash
from trt_runtime import MARGIN


def packets(run):
    path=ev/('drive107-installed-'+run['name']+'.zip')
    assert digest(path)==run['digest']
    with ZipFile(path) as z:
        data=json.loads(z.read('manifest.json'))
        assert data['build']=='TaniWorld 0.107.0' and not data['errors']
        assert not any(data[k] for k in ('assisted','lateral','heading','branch','temporal','exit'))
        assert len(data['rows'])==run['count']
        rig=data['rig']
        assert r.exact_profile(rig,r.model) is not None
        for i,row in enumerate(data['rows']):
            tick=row['tick']
            assert tick==1110+6*i and r.feedback(row['ego']) and row['ego']['wheelbase_m']==2.764
            assert row['navigation']['one_hot']==[int(k==row['navigation']['command']) for k in r.COMMANDS]
            plan=row['answer']['plan']
            assert plan['engine_sha256']==PLAN and plan['checkpoint']==r.SHA and plan['tracker']==r.TRACKER
            assert plan['t_us']==round(tick*1e6/60)
            images={k:z.read(str(tick)+'-'+k+'.jpg') for k in r.ORDER}
            assert all(sha256(v).hexdigest()==row['sha'][k] for k,v in images.items())
            if i==0:
                continue  # the handoff has already been used for the camera study
            yield row,dict(ego=row['ego'],navigation=row['navigation'],t_us=plan['t_us'],calibration=rig,images=images)


def mixed(runtime, sample):
    torch.cuda.synchronize()
    start=perf_counter()
    out=[]
    reply=runtime.predict('trt-graph',sample,out.append)
    torch.cuda.synchronize()
    ms=1000*(perf_counter()-start)
    assert len(out)==1 and all(t.isfinite().all() for t in out[0])
    path, logits=out[0]
    scores=r.rank(logits.float().sigmoid()[0],True)
    order=torch.argsort(scores,descending=True,stable=True)
    i,j=map(int,order[:2].tolist())
    assert i==reply['plan']['index']
    return dict(ms=ms, **api['state'](reply,tensor_hash(out[0])),runner_up=j,margin=float(scores[i]-scores[j]),
                spread=float(torch.linalg.vector_norm(path[0,i,:,:2]-path[0,j,:,:2],dim=-1).max()))


def counterfactual(data,margin):
    def fallback(row):
        return margin is not None and row['graph']['margin']<=margin
    retained=[row for row in data if not fallback(row)]
    lost=[[row['name'],row['tick']] for row in retained if not row['delta']['index_same']]
    ms=[row['graph']['ms']+(row['native']['ms'] if fallback(row) else 0) for row in data]
    return dict(margin=margin,decisions=len(data),reruns=len(data)-len(retained),different_index=lost,
                max_path_delta_m=max((row['delta']['max_xy_m'] for row in retained),default=0),
                worst_control=max((row['delta']['max_control'] for row in retained),default=0),
                mean_estimate_ms=float(np.mean(ms)),p95_estimate_ms=float(np.percentile(ms,95)))


@torch.inference_mode()
def run():
    assert __debug__ and r.PROFILE=='reference' and r.SCALE==1 and r.DTYPE==torch.float32 and not r.shared_pool
    assert not torch.backends.cuda.matmul.allow_tf32 and not torch.backends.cudnn.allow_tf32
    summary=ev/'review107-raw.json'
    runs=json.loads(summary.read_bytes())
    assert [entry['name'] for entry in runs]==['day-new','night-new']
    runtime=Runtime()
    rows=[]
    try:
        _,first=next(packets(runs[0]))
        runtime.prepare('trt-graph',first['calibration'])
        for _ in range(2):
            assess(first,None)
            mixed(runtime,first)
        for trial in runs:
            for observed,packet in packets(trial):
                row=dict(name=trial['name'],tick=observed['tick'])
                for mode in (('native','graph') if len(rows)%2 else ('graph','native')):
                    row[mode]=assess(packet,None) if mode=='native' else mixed(runtime,packet)
                response=observed['answer']
                assert row['graph']['path']==response['plan']['trajectory']
                assert row['graph']['controls']==[response[k] for k in ('steer','throttle','brake')]
                row['delta']=p.compare(row['native'],row['graph'])
                assert row['delta']['valid']
                rows.append(row)
                if len(rows)%20==0:
                    print('Verified',len(rows),'candidate changes',sum(not t['delta']['index_same'] for t in rows),flush=True)
    finally:
        runtime.pool.shutdown()
    assert len(rows)==145
    modes={mode:dict(median_ms=float(np.median([row[mode]['ms'] for row in rows])),
                     under100=sum(row[mode]['ms']<100 for row in rows)) for mode in ('native','graph')}
    test=[counterfactual(rows,q) for q in (None,MARGIN,.0002,.0005,.001,.002,.005)]
    output=dict(source=digest(summary),checkpoint=r.SHA,engine=PLAN,tracker=r.TRACKER,modes=modes,rows=rows,estimates=test)
    (ev/'margin107.json').write_text(json.dumps(output,allow_nan=False,indent=2)+'\n',encoding='utf-8')
    print(modes,flush=True)
    for result in test:
        print(result['margin'],result['reruns'],len(result['different_index']),result['max_path_delta_m'],result['mean_estimate_ms'])


if __name__=='__main__':
    run()
