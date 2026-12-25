"""Isolated mixed-precision experiment. Never started by the live bridge."""
import copy, hashlib, json, os, time, zipfile
from pathlib import Path
import numpy as np
import torch

if Path('/srv/spark').exists() and os.environ.get('TANI_SPARK_CAPPED')!='1':
    raise SystemExit('Use the capped Spark runner')
os.environ["TANI_REFE_MODE"]="reference"
import refe
from commands import SharedImage, packet_at, tensor_hash, valid_rig

class Vision(torch.nn.Module):
    def __init__(self,src,variant):
        super().__init__()
        self.src=src
        self.mode=variant
    def forward(self,x):
        if callable(self.mode):return self.mode(x)
        if self.mode=='fp32':return self.src(x)
        if self.mode=='split':
            return torch.cat([self.src(a) for a in x.chunk(2,dim=0)],dim=0)
        if self.mode=='tf32':
            try:
                torch.backends.cuda.matmul.allow_tf32=True
                torch.backends.cudnn.allow_tf32=True
                return self.src(x)
            finally:
                torch.backends.cuda.matmul.allow_tf32=False
                torch.backends.cudnn.allow_tf32=False
        dtype={'fp16':torch.float16,'bf16':torch.bfloat16}[self.mode]
        with torch.autocast('cuda',dtype=dtype):
            tokens=self.src(x)
        return tokens.float()

def compare(a,b):
    if b.get('invalid'):return dict(valid=False)
    ref=np.array(a['path'])
    path=np.array(b['path'])
    err=np.linalg.norm(ref[:,:2]-path[:,:2],axis=1)
    def action(r):
        return 'throttle' if r['controls'][1]>0 else ('brake' if r['controls'][2]>0 else 'coast')
    return dict(valid=True,raw_same=a['sha256']==b['sha256'],index_same=a['index']==b['index'],
        controls_same=a['controls']==b['controls'],action_same=action(a)==action(b),
        steer_same=np.sign(a['controls'][0]).item()==np.sign(b['controls'][0]).item(),
        threshold_same=(a['controls'][1]>.13/4.3)==(b['controls'][1]>.13/4.3),
        max_control=float(np.max(np.abs(np.array(a['controls'])-b['controls']))),
        steer_delta=abs(a['controls'][0]-b['controls'][0]),mean_xy_m=float(err.mean()),
        last_xy_m=float(err[-1]),max_xy_m=float(err.max()),score_delta=abs(a['value']-b['value']))

def stats(rows,mode):
    vals=[r[mode] for r in rows]
    valid=[r['vs_fp32'] for r in vals if r['vs_fp32']['valid']]
    measured=[v for v in vals if 'ms' in v]
    t=np.array([v['ms'] for v in measured])
    s=dict(predictions=len(vals),valid=len(valid),timed_packets=len(measured),
           median_ms=float(np.median(t)),p95_ms=float(np.percentile(t,95)),
           net_median_ms=float(np.median([v['net_ms'] for v in measured])),
           within100=int((t<=100).sum()),within400=int((t<=400).sum()))
    for k in ('raw_same','index_same','controls_same','action_same','steer_same','threshold_same'):
        s[k]=sum(v[k] for v in valid)
    if valid:
        for k in ('max_control','steer_delta','mean_xy_m','last_xy_m','max_xy_m','score_delta'):
            a=[v[k] for v in valid]
            s[k]=dict(mean=float(np.mean(a)),p95=float(np.percentile(a,95)),maximum=max(a))
    return s

def observe(packet,mode):
    net=copy.copy(refe.model)
    net._modules=refe.model._modules.copy()
    torch.cuda.synchronize()
    start=time.perf_counter()
    x,k,nav,calib=refe.inputs(**packet)
    if getattr(mode,'spatial',x.shape[-2:])!=x.shape[-2:]:
        x=torch.nn.functional.interpolate(x.flatten(0,1),size=mode.spatial,mode='area').contiguous().unsqueeze(0)
    torch.cuda.synchronize()
    ready=time.perf_counter()
    net.backbone=SharedImage(Vision(refe.model.backbone,mode),x)
    recorded=packet['navigation']['command']
    assert recorded in refe.COMMANDS[:3]
    results=[]
    for i,command in enumerate([recorded]+[c for c in refe.COMMANDS[:3] if c!=recorded]):
        if i:nav=torch.tensor([[float(c==command) for c in refe.COMMANDS]],device=x.device,dtype=x.dtype)
        output=net(x,k,nav,calib=calib)
        torch.cuda.synchronize()
        done=time.perf_counter()
        assert all(t.dtype==torch.float32 for t in output)
        assert not torch.backends.cuda.matmul.allow_tf32 and not torch.backends.cudnn.allow_tf32
        try:
            r=refe.finish(*output,packet['ego']['vx'],packet['t_us'],start,packet['ego'].get('wheelbase_m',2.8))
            torch.cuda.synchronize()
            elapsed=(time.perf_counter()-start)*1000
            plan=r['plan']
            result=dict(index=plan['index'],value=plan['predicted_score'],path=plan['trajectory'],
                        controls=[r['steer'],r['throttle'],r['brake']])
        except ValueError as exc:
            if "nonfinite" not in str(exc):raise
            elapsed=(time.perf_counter()-start)*1000
            result=dict(invalid=True)
        if not i:result.update(ms=elapsed,net_ms=(done-ready)*1000)
        result['sha256']=tensor_hash(output)
        if not all(bool(torch.isfinite(t).all()) for t in output):result['invalid']=True
        results.append((command,result))
    assert net.backbone.calls==1
    return results

@torch.inference_mode()
def run(path,check=lambda:None,log=print,limit=40,variants=('fp32','fp16','bf16','tf32','split')):
    assert refe.PROFILE=='reference' and refe.SCALE==1 and refe.DTYPE==torch.float32
    with path.open('rb') as f:sha=hashlib.file_digest(f,'sha256').hexdigest()
    assert sha=='79cf2a09010b41e962a5581f7ce87a1699a9a355b93cfa0da6985a6cf19c3155'
    rows=[]
    with zipfile.ZipFile(path) as z:
        data=json.loads(z.read('manifest.json'))
        frames=data['frames'][:limit]
        for j,f in enumerate(frames):
            check()
            source=data['sources'][f['source']]
            assert valid_rig(source['rig'])
            pkt=packet_at(z,source,f)
            if j==0:
                for v in variants:
                    check()
                    observe(pkt,v)
                    log('warm',v)
                torch.cuda.reset_peak_memory_stats()
            batch={}
            offset=j%len(variants)
            for mode in variants[offset:]+variants[:offset]:
                check()
                for cmd,val in observe(pkt,mode):
                    row=batch.setdefault(cmd,dict(source=f['source'],tick=f['tick'],command=cmd,
                                                  recorded=cmd==f['nav']['command']))
                    row[mode]=val
            for r in batch.values():
                if r['fp32'].get('invalid'):raise RuntimeError('invalid native reference')
                for m in variants:r[m]['vs_fp32']=compare(r['fp32'],r[m])
                rows.append(r)
            if j%5==0:log('packet',j+1,'of',len(frames),{v:round(next(iter(batch.values()))[v]['ms'],2) for v in variants})
    info=dict(model=refe.SHA,device=torch.cuda.get_device_name(),torch=str(torch.__version__),cuda=torch.version.cuda,
              peak_mib=torch.cuda.max_memory_allocated()/2**20,fixture_sha256=sha,packets=len(frames))
    for v in variants:
        info[v]=stats(rows,v)
        log(v,{k:n for k,n in info[v].items() if not isinstance(n,dict)})
    return dict(schema="tani.precision/1",summary=info,rows=rows,sources=data['sources'])

if __name__=="__main__":
    import sys
    sample=Path("spark-samples24.zip")
    short="--smoke" in sys.argv
    info=run(sample,limit=1 if short else 40)
    path=Path("precision-smoke.json" if short else "evidence/pc24a-metrics.json")
    path.write_text(json.dumps(info,separators=(',',':'),allow_nan=False))

