"""One current four-camera graph. On near ties recompute the front and left features in FP32.
Runs entirely offline on the local PC. No bridge or actuator integration.
"""
import copy
import json
from time import perf_counter
import numpy as np
import torch

from commands import tensor_hash
from decision73 import samples
from features107 import Fixed
from margin107 import packets
from crossing75 import Runtime, PLAN, api, digest, ev, r, p

LIMIT=.002


def observations():
    base=json.loads((ev/'margin107.json').read_bytes())
    summary=ev/'review107-raw.json'
    assert base['engine']==PLAN and base['checkpoint']==r.SHA and base['source']==digest(summary)
    index=0
    for run in json.loads(summary.read_bytes()):
        for log,packet in packets(run):
            row=base['rows'][index]
            assert row['tick']==log['tick'] and row['name']==run['name']
            index+=1
            yield 'orchard',dict(name=row['name'],tick=row['tick']),packet,row['native'],row['graph']
    assert index==len(base['rows'])==145
    yield from samples()


def evaluate(live,pkt):
    torch.cuda.synchronize()
    start=perf_counter()
    reply=live.predict('trt-graph',pkt)
    with torch.cuda.stream(live.stream):
        graph=live.output
        scores=r.rank(graph[1][0].float().sigmoid(),True)
        a,b=map(int,torch.argsort(scores,descending=True,stable=True)[:2].tolist())
        assert a==reply['plan']['index']
        gap=float(scores[a]-scores[b])
        assert 0<=gap<=1
        final=graph
        if gap<=LIMIT:
            # Buffer ownership lasts only until the next request. No stale cameras.
            x=live.images()
            bank=Fixed(x)
            first=r.model.backbone(x.flatten(0,1)[:2])
            rest=live.head.backbone.tokens[2:]
            bank.tokens=torch.cat([first,rest],0)
            model=copy.copy(live.head)
            model._modules=live.head._modules.copy()
            model.backbone=bank
            final=model(x,live.kin,live.nav,calib=live.calib)
            ego=pkt['ego']
            reply=r.finish(*final,ego['vx'],pkt['t_us'],start,ego.get('wheelbase_m',2.8),True)
    torch.cuda.synchronize()
    elapsed=(perf_counter()-start)*1000
    assert all(t.isfinite().all() for t in final)
    return dict(graph_index=a,runner_up=b,gap=gap,reviewed=gap<=LIMIT,ms=elapsed,
                result=api['state'](reply,tensor_hash(final)),graph_hash=tensor_hash(graph))


def stats(rows):
    ms=[x['ms'] for x in rows]
    return dict(n=len(rows),reviewed=sum(x['reviewed'] for x in rows),
                median_ms=float(np.median(ms)),mean_ms=float(np.mean(ms)),p95_ms=float(np.percentile(ms,95)),
                under100=sum(t<100 for t in ms),
                graph_changes=sum(not x['before']['index_same'] for x in rows),
                changes=sum(not x['after']['index_same'] for x in rows),
                exact=sum(x['after']['raw_same'] for x in rows),
                pedal_changes=sum(not x['after']['action_same'] for x in rows),
                peak_m=max(x['after']['max_xy_m'] for x in rows),
                max_control=max(x['after']['max_control'] for x in rows))


@torch.inference_mode()
def run():
    assert __debug__ and r.PROFILE=='reference' and r.SCALE==1 and r.DTYPE==torch.float32 and not r.shared_pool
    assert not torch.backends.cuda.matmul.allow_tf32 and not torch.backends.cudnn.allow_tf32
    assert r.ORDER==('CAM_F0','CAM_L0','CAM_R0','CAM_B0')
    live=Runtime()
    rows=[]
    try:
        for group,key,pkt,ref,mixed in observations():
            if not rows:
                live.prepare('trt-graph',pkt['calibration'])
                for _ in range(2):
                    evaluate(live,pkt)
            entry=evaluate(live,pkt)
            assert mixed['sha256']==entry['graph_hash'],(group,key,'different graph')
            assert mixed['index']==entry['graph_index']
            before=p.compare(ref,mixed)
            after=p.compare(ref,entry['result'])
            assert before['valid'] and after['valid']
            if not entry['reviewed']:
                assert entry['result']['sha256']==mixed['sha256']
            rows.append(dict(group=group,**key,native=ref['index'],before=before,after=after,**entry))
            if len(rows)%40==0:
                print(group,len(rows),'changed',sum(not q['after']['index_same'] for q in rows),flush=True)
    finally:
        live.pool.shutdown()
    groups={k:stats([x for x in rows if x['group']==k]) for k in ('orchard','sequence','other')}
    assert [v['n'] for v in groups.values()]==[145,224,85]
    print(groups,flush=True)
    result=dict(engine=PLAN,checkpoint=r.SHA,tracker=r.TRACKER,threshold=LIMIT,groups=groups,
                sources={name:digest(ev/name) for name in ['margin107.json','native73.json','cadence73.json','pair70.json']},
                rows=rows)
    (ev/'selective107.json').write_text(json.dumps(result,allow_nan=False,indent=2)+'\n',encoding='utf-8')


if __name__=='__main__':
    run()
