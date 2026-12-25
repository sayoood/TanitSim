"""Audit 40 genuine route observations with the local Windows engines, without a network listener."""
import hashlib
import json
import math
import statistics as stats
import time
import zipfile
import numpy as np
import torch

from bench99 import trial, r, fork, ev, digest, MODULE
from trt_runtime import Runtime, GPU, PLAN


def samples():
    source = ev / 'junction103-installed.zip'
    with zipfile.ZipFile(source) as z:
        meta = json.loads(z.read('manifest.json'))
        assert meta == json.loads((ev/'junction103-installed.json').read_text())
        assert not meta['errors'] and len(meta['samples']) == 40
        rig = meta['rig']
        assert tuple(c['name'] for c in rig) == r.ORDER
        assert r.exact_profile(rig, r.model) is not None
        for row in meta['samples']:
            nav, ego = row['navigation'],row['ego']
            assert nav['one_hot'] == [int(nav['command']==k) for k in r.COMMANDS]
            assert r.feedback(ego) and not row['contacts']
            assert row['t_us'] == round(row['tick']*1e6/60)
            images = {}
            for c in r.ORDER:
                f = row['files'][c]
                images[c] = z.read(f['path'])
                assert hashlib.sha256(images[c]).hexdigest() == f['sha']
            yield row, dict(images=images,ego=ego,calibration=rig,navigation=nav,t_us=row['t_us'])


def timings(rows, mode):
    times=sorted(row[mode]['ms'] for row in rows)
    return dict(median=stats.median(times),p95=times[math.ceil(.95*len(times))-1],
                under100=sum(v<100 for v in times),peak=max(times))


def mixed_run(runtime, pkt):
    torch.cuda.synchronize()
    start=time.perf_counter()
    res=runtime.predict('trt-graph',pkt)
    torch.cuda.synchronize()
    elapsed=(time.perf_counter()-start)*1000
    assert res['plan']['engine_sha256']==PLAN
    return res,elapsed


@torch.inference_mode()
def run():
    assert not r.shared_pool and r.PROFILE=='reference' and __debug__ and torch.cuda.get_device_name()==GPU
    packets=list(samples())
    nets={'stock':r.model,'fused':fork(r.model)}
    mixed=Runtime()
    mixed.prepare('trt-graph',packets[0][1]['calibration'])
    for _,pkt in packets[:2]:
        for net in nets.values():
            trial(net,pkt)
        mixed_run(mixed,pkt)
    print('Warmed all profiles', flush=True)
    records=[]
    for i,(frame,pkt) in enumerate(packets):
        row=dict(origin=frame['from'],destination=frame['to'],tick=frame['tick'],
                 command=frame['navigation']['command'],status=frame['status'])
        answers={}
        modes=['stock','fused','trt']
        modes=modes[i%3:]+modes[:i%3]
        if i%2:
            modes.reverse()
        for mode in modes:
            if mode=='trt':
                answer,ms=mixed_run(mixed,pkt)
                row[mode]=dict(index=answer['plan']['index'],ms=ms)
            else:
                answers[mode],row[mode]=trial(nets[mode],pkt)
        row['exact']=answers['stock']==answers['fused']
        ref=answers['stock'][1]
        row['index_match']=ref['plan']['index']==answer['plan']['index']
        row['delta']={k:abs(ref[k]-answer[k]) for k in ('steer','brake','throttle')}
        row['reference']={k:ref[k] for k in row['delta']}
        row['mixed']={k:answer[k] for k in row['delta']}
        def xy(p):
            return np.asarray(p['plan']['trajectory'])[:,:2]
        d=np.linalg.norm(xy(ref)-xy(answer),axis=-1)
        row['waypoint_m']=d.tolist()
        row['last_m']=float(d[-1])
        row['max_m']=float(d.max())
        row['score_delta']=abs(ref['plan']['predicted_score']-answer['plan']['predicted_score'])
        row['reference_ddc']=ref['plan']['ddc']
        records.append(row)
        if i%8==0:
            print(i,row['command'],frame['tick'],row['exact'],row['index_match'],flush=True)
    mixed.pool.shutdown()
    summary={k:timings(records,k) for k in ('stock','fused','trt')}
    for cmd in ['all',*r.COMMANDS]:
        group=[q for q in records if cmd in ('all',q['command'])]
        summary[cmd]=dict(count=len(group),exact=sum(q['exact'] for q in group),
                          index_match=sum(q['index_match'] for q in group),
                          mean_last_m=stats.mean(q['last_m'] for q in group),
                          max_waypoint_m=max(q['max_m'] for q in group),
                          max_delta={k:max(q['delta'][k] for q in group) for k in ('steer','brake','throttle')})
    print(summary,flush=True)
    report=dict(source=digest(ev/'junction103-installed.zip'),model=r.SHA,kernel=digest(MODULE),
                engine=PLAN,torch=torch.__version__,gpu=GPU,summary=summary,rows=records)
    (ev/'turns103.json').write_text(json.dumps(report,indent=2,allow_nan=False)+'\n')
    assert summary['all']['exact']==40


if __name__=='__main__':
    run()
