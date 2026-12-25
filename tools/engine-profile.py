"""One local C1 network, a copied head and one four-camera pinned batch. Offline only."""
import copy, gc, json, math, sys, time, zipfile, runpy
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
import torch

if not __debug__ or sys.platform!='win32':raise SystemExit('Run with validated Python on the PC')
api=runpy.run_path(str(Path(__file__).with_name('engine-test.py')))
import precision as p
from commands import packet_at,tensor_hash,SharedImage
refe=p.refe
root=refe.ROOT
digest=api['digest']

class Stage:
    def __init__(self,pool):
        self.rgb=torch.empty((4,512,960,3),dtype=torch.uint8,pin_memory=True)
        self.arr=self.rgb.numpy()
        self.pool=pool
    def load(self,job):
        i,b=job
        self.arr[i]=refe.decode_jpeg(b)
    def __call__(self,pkt):
        assert tuple(pkt['images'])==refe.ORDER
        assert tuple(c['name'] for c in pkt['calibration'])==refe.ORDER
        list(self.pool.map(self.load,enumerate(pkt['images'].values())))
        x=self.rgb.to('cuda',non_blocking=True).permute(0,3,1,2).unsqueeze(0).float()
        x=(x/255).contiguous()
        e=pkt['ego']
        vx,vy=e['vx'],e['vy']
        k=torch.tensor([[vx,vy,e['ax'],e['ay'],10*e['yaw_rate'],0.,math.hypot(vx,vy)]],device='cuda',dtype=torch.float32)
        nav=torch.tensor([[float(pkt['navigation']['command']==c) for c in refe.COMMANDS]],device='cuda',dtype=torch.float32)
        return x,k,nav,refe.make_calibration(pkt['calibration'])

@torch.inference_mode()
def run(engineName):
    base=root/'evidence/pc24a-metrics.json'
    ref=json.loads(base.read_text())
    src=root/'spark-samples24.zip'
    assert digest(src)==ref['summary']['fixture_sha256']
    assert refe.SHA==ref['summary']['model'] and ref['summary']['torch']==str(torch.__version__)
    assert ref['summary']['device']==torch.cuda.get_device_name()
    native=engineName=='native'
    mode='staged-'+engineName
    direct=ref if native else json.loads((root/'evidence'/('pc25-trt-'+engineName+'.json')).read_text())
    lookup=lambda source,key:{(r['source'],r['tick'],r['command']):r[key] for r in source['rows']}
    refs=lookup(ref,'fp32')
    original=lookup(direct,'fp32' if native else direct['mode'])
    model=refe.model
    if native:
        engine=model.backbone
    else:
        model.backbone=torch.nn.Identity()
        gc.collect()
        torch.cuda.empty_cache()
        engine=api['Trt'](engineName)
        assert direct['engine']['engine_sha256']==engine.info['engine_sha256']
    head=copy.copy(model)
    head._modules=model._modules.copy()
    rows=[]
    def invoke(pkt,stage):
        torch.cuda.synchronize()
        start=time.perf_counter()
        x,k,nav,calib=stage(pkt)
        torch.cuda.synchronize()
        ready=time.perf_counter()
        head.backbone=SharedImage(engine,x)
        tokens=head.backbone(x.flatten(0,1))
        torch.cuda.synchronize()
        onward=time.perf_counter()
        cmd=pkt['navigation']['command']
        results=[]
        for i,c in enumerate([cmd]+[n for n in refe.COMMANDS[:3] if n!=cmd]):
            if i:nav=torch.tensor([[float(n==c) for n in refe.COMMANDS]],device=x.device)
            output=head(x,k,nav,calib=calib)
            torch.cuda.synchronize()
            decoded=time.perf_counter()
            r=refe.finish(*output,pkt['ego']['vx'],pkt['t_us'],start,pkt['ego'].get('wheelbase_m',2.8))
            torch.cuda.synchronize()
            end=time.perf_counter()
            plan=r['plan']
            result=dict(index=plan['index'],value=plan['predicted_score'],path=plan['trajectory'],
                        controls=[r['steer'],r['throttle'],r['brake']],sha256=tensor_hash(output))
            if not all(bool(torch.isfinite(t).all()) for t in output):raise RuntimeError('invalid')
            if not i:
                result.update(ms=(end-start)*1000,net_ms=(decoded-ready)*1000,pre_ms=(ready-start)*1000,
                              vision_ms=(onward-ready)*1000,head_ms=(decoded-onward)*1000,track_ms=(end-decoded)*1000)
            results.append((c,result))
        assert head.backbone.calls==1
        return results,(x,k,calib)
    with ThreadPoolExecutor(max_workers=4) as pool,zipfile.ZipFile(src) as z:
        stage=Stage(pool)
        data=json.loads(z.read('manifest.json'))
        for i,f in enumerate(data['frames']):
            packet=packet_at(z,data['sources'][f['source']],f)
            if not i:
                for _ in range(2):invoke(packet,stage)
            got,(x,k,calib)=invoke(packet,stage)
            controls=refe.inputs(**packet)
            assert all(torch.equal(a,b) for a,b in zip((x,k,calib),(controls[0],controls[1],controls[3])))
            for command,val in got:
                key=f['source'],f['tick'],command
                val.update(vs_fp32=p.compare(refs[key],val),vs_engine=p.compare(original[key],val))
                rows.append(dict(source=f['source'],tick=f['tick'],command=command,recorded=command==f['nav']['command'],**{mode:val}))
            if i%10==0:print(i,round(got[0][1]['ms'],2),flush=True)
    stats=p.stats(rows,mode)
    for k in ('pre_ms','vision_ms','head_ms','track_ms'):
        vals=[r[mode][k] for r in rows if r['recorded']]
        stats[k]=dict(median=float(np.median(vals)),p95=float(np.percentile(vals,95)))
    stats['same_as_original_engine']=sum(r[mode]['vs_engine']['raw_same'] for r in rows)
    print(stats)
    meta=dict(mode=mode,reference_sha256=digest(base),device=torch.cuda.get_device_name(),torch=str(torch.__version__),
        model=refe.SHA,fixture=digest(src),engine=None if native else engine.info,summary=stats,rows=rows)
    (root/'evidence'/('pc25-'+mode+'.json')).write_text(json.dumps(meta,allow_nan=False,separators=(',',':')))
    if stats['same_as_original_engine']!=120:raise RuntimeError('different from engine before staging')
if __name__=='__main__':run(sys.argv[1])

