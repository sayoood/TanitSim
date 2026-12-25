"""Diagnostic only. Substitute whole camera token arrays at fixed inputs and precision."""
import copy
import json
from time import perf_counter
import torch

from commands import tensor_hash
from infer107 import inputs
from margin107 import packets
from crossing75 import Runtime, PLAN, api, digest, ev, r, p


class Fixed(torch.nn.Module):
    def __init__(self,img):
        super().__init__()
        self.img=img.flatten(0,1)
        self.tokens=None

    def forward(self,x):
        assert self.img.data_ptr()==x.data_ptr() and x.shape==self.img.shape
        assert self.tokens.shape==(4,1920,1024)
        return self.tokens


def chosen():
    source=json.loads((ev/'margin107.json').read_bytes())
    summary=ev/'review107-raw.json'
    assert source['engine']==PLAN and source['checkpoint']==r.SHA and digest(summary)==source['source']
    failed=[row for row in source['rows'] if not row['delta']['index_same']]
    agreed=sorted((row for row in source['rows'] if row['delta']['index_same']),key=lambda x:x['graph']['margin'])[:4]
    subset={(row['name'],row['tick']):row for row in failed+agreed}
    assert len(subset)==7
    for run in json.loads(summary.read_bytes()):
        for log,packet in packets(run):
            key=(run['name'],log['tick'])
            if key in subset:
                v=subset.pop(key)
                yield dict(name=key[0],tick=key[1]),packet,v['native'],v['graph']
    assert not subset
    sources,pairs=inputs()
    original=json.loads((ev/'infer107.json').read_bytes())
    assert original['sources']==sources
    for (label,(_,after)),row in zip(pairs,original['rows'],strict=True):
        if not row['precision']['index_same']:
            assert label['kind']=='scene' and label['tick']==1044 and label['hour']==14.2
            yield dict(name='day-pilot',tick=label['tick']),after,row['native']['after'],row['graph']['after']


@torch.inference_mode()
def run():
    assert __debug__ and r.PROFILE=='reference' and r.SCALE==1 and r.DTYPE==torch.float32 and not r.shared_pool
    assert not torch.backends.cuda.matmul.allow_tf32 and not torch.backends.cudnn.allow_tf32
    rt=Runtime()
    results=[]
    try:
        for meta,packet,native,graph in chosen():
            x,kin,cmd,calib=r.inputs(**packet)
            assert x.is_contiguous()
            a=r.model.backbone(x.flatten(0,1))
            rt.stream.wait_stream(torch.cuda.current_stream())
            with torch.cuda.stream(rt.stream):
                b=rt.head.backbone(x.flatten(0,1)).clone()
            rt.stream.synchronize()
            assert a.shape==b.shape==(4,1920,1024) and a.dtype==b.dtype==torch.float32
            assert a.isfinite().all() and b.isfinite().all()
            model=copy.copy(r.model)
            model._modules=r.model._modules.copy()
            model.backbone=Fixed(x)
            cases=[]
            for mask in range(16):
                fixed=[k for i,k in enumerate(r.ORDER) if mask&(1<<i)]
                model.backbone.tokens=torch.stack([a[i] if k in fixed else b[i] for i,k in enumerate(r.ORDER)])
                t=perf_counter()
                output=model(x,kin,cmd,calib=calib)
                response=r.finish(*output,packet['ego']['vx'],packet['t_us'],t,2.764,True)
                state=api['state'](response,tensor_hash(output))
                if mask in (0,15):
                    target=graph if mask==0 else native
                    assert all(target[k]==val for k,val in state.items()),(meta,mask,'baseline did not reproduce')
                scores=r.rank(output[1].float().sigmoid()[0],True)
                order=torch.argsort(scores,descending=True,stable=True)
                margin=float(scores[order[0]]-scores[order[1]])
                gap=float(scores[native['index']]-scores[graph['index']])
                diff=p.compare(native,state)
                assert diff['valid']
                cases.append(dict(mask=mask,native_views=fixed,index=state['index'],matches=diff['index_same'],
                    margin=margin,native_minus_graph_choice=gap,peak_m=diff['max_xy_m'],max_control=diff['max_control'],
                    sha256=state['sha256']))
            result=dict(**meta,native=native['index'],graph=graph['index'],cases=cases)
            results.append(result)
            print(meta,native['index'],graph['index'],[c['mask'] for c in cases if c['matches']],flush=True)
    finally:
        rt.pool.shutdown()
    assert len(results)==8
    summary=[]
    for i in range(16):
        changed=[row for row in results if row['native']!=row['graph']]
        stable=[row for row in results if row['native']==row['graph']]
        summary.append(dict(mask=i,native_views=results[0]['cases'][i]['native_views'],
            recovered=sum(v['cases'][i]['matches'] for v in changed),
            stable=sum(v['cases'][i]['matches'] for v in stable),
            peak_m=max(v['cases'][i]['peak_m'] for v in results)))
    report=dict(checkpoint=r.SHA,engine=PLAN,order=r.ORDER,rows=results,summary=summary,
                data={f:digest(ev/f) for f in ('infer107.json','margin107.json')})
    (ev/'features107.json').write_text(json.dumps(report,indent=2,allow_nan=False)+'\n',encoding='utf-8')


if __name__=='__main__':
    run()
