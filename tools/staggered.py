"""Offline test of staggered full-resolution features. Never controls the car."""
from pathlib import Path
import copy, gc, json, os, runpy, time, zipfile
import numpy as np
import torch
from concurrent.futures import ThreadPoolExecutor

api=runpy.run_path(str(Path(__file__).with_name('engine-test.py')))
import precision as p
from commands import packet_at, tensor_hash, valid_rig
refe=p.refe
root=api['root']
folder=root/'evidence'
label='vision16-packed-b2-l3'
signature='86bf9bd1ab1fa48111e6a363e1ae2b86d5511d1ca7606cfd42ccc948820c66ec'
policies={'front':[(0,1),(0,2),(0,3)],'alternating':[(0,1),(2,3)]}

class Memory(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.register_buffer('tokens',torch.zeros((4,1920,1024),device='cuda'))
    def forward(self, x):
        assert tuple(x.shape)==(4,3,512,960)
        return self.tokens

def summary(rows,key):
    result={name:sum(r[key][name] for r in rows) for name in ('index_same','controls_same','raw_same','action_same','steer_same','threshold_same')}
    for k in ('steer_delta','max_control','max_xy_m'):
        values=[r[key][k] for r in rows]
        result[k]=dict(maximum=max(values),median=float(np.median(values)),p95=float(np.percentile(values,95)),
                       tick=rows[int(np.argmax(values))]['tick'])
    return result

def aggregate(rows):
    warm=[r['ms'] for r in rows if not r['first']]
    return dict(observations=len(rows),warm=len(warm),below100=sum(v<100 for v in warm),
                median_ms=float(np.median(warm)),p95_ms=float(np.percentile(warm,95)),
                first_ms=[r['ms'] for r in rows if r['first']],vs_fp32=summary(rows,'fp32'),vs_fresh=summary(rows,'fresh'))

class Staggered:
    def __init__(self,model,engine,packet):
        self.engine,self.model=engine,model
        self.pool=ThreadPoolExecutor(max_workers=2)
        self.rgb=torch.empty((2,512,960,3),dtype=torch.uint8,pin_memory=True)
        self.array=self.rgb.numpy()
        self.staging=torch.zeros(13,pin_memory=True)
        self.raw=torch.zeros_like(self.rgb, device='cuda')
        self.state=torch.zeros(13,device='cuda')
        self.state[11:]=torch.tensor([0.,1.],device='cuda')
        self.calibration=packet['calibration']
        self.calib=refe.make_calibration(self.calibration)
        self.dummy=torch.empty((1,4,3,512,960),device='cuda')
        pos=model._pos3d(self.dummy,4,self.calib)
        model._pos3d=lambda *a,**k:pos
        for _ in range(3):self.run()
        torch.cuda.synchronize()
        self.graph=torch.cuda.CUDAGraph()
        with torch.cuda.graph(self.graph,stream=torch.cuda.current_stream()):
            self.out=self.run()
        self.graph.replay()
        torch.cuda.synchronize()
        self.reset()

    def reset(self):
        self.model.backbone.tokens.zero_()
        self.ticks=[None]*4

    def run(self):
        rgb=self.raw.permute(0,3,1,2).float().div_(255).contiguous()
        fresh=self.engine(rgb)
        self.model.backbone.tokens.index_copy_(0,self.state[11:].long(),fresh)
        return self.model(self.dummy,self.state[:7][None],self.state[7:11][None],calib=self.calib)

    def decode(self,slot,jpeg):
        self.array[slot]=refe.decode_jpeg(jpeg)

    def predict(self,packet,tick,pair):
        start=time.perf_counter()
        assert self.calibration==packet['calibration'] and tuple(packet['images'])==refe.ORDER
        first=self.ticks[0] is None
        if first:
            # At the first tick all four exposures are current. Two full
            # graph executions include a discarded intermediate plan.
            other=tuple(i for i in range(4) if i not in pair)
            pairs=[other,pair]
        else:
            assert max(self.ticks)==tick-6
            pairs=[pair]
        e=packet['ego']
        vx,vy=e['vx'],e['vy']
        for ids in pairs:
            jobs=[self.pool.submit(self.decode,i,packet['images'][refe.ORDER[j]]) for i,j in enumerate(ids)]
            self.staging.numpy()[:]=[vx,vy,e['ax'],e['ay'],10*e['yaw_rate'],0.,np.hypot(vx,vy)]+[
                float(packet['navigation']['command']==c) for c in refe.COMMANDS]+list(ids)
            for job in jobs:job.result()
            self.raw.copy_(self.rgb,non_blocking=True)
            self.state.copy_(self.staging,non_blocking=True)
            self.graph.replay()
            if first:torch.cuda.current_stream().synchronize()
            for j in ids:self.ticks[j]=tick
        ages=[tick-k for k in self.ticks]
        assert max(ages)<=12 and min(ages)==0
        result=refe.finish(*self.out,vx,packet['t_us'],start,e['wheelbase_m'])
        duration=(time.perf_counter()-start)*1000
        plan=result['plan']
        return dict(first=first,age_ticks=ages,ms=duration,index=plan['index'],value=plan['predicted_score'],
                    controls=[result[k] for k in ('steer','throttle','brake')],sha256=tensor_hash(self.out),
                    path=plan['trajectory'])

@torch.inference_mode()
def run():
    assert not torch.backends.cudnn.allow_tf32 and not torch.backends.cuda.matmul.allow_tf32
    assert refe.PROFILE=='reference' and refe.SCALE==1
    model=refe.model
    model.backbone=Memory()
    gc.collect()
    torch.cuda.empty_cache()
    assert api['digest'](api['private']/(label+'.plan'))==signature
    engine=api['Trt'](label)
    assert engine.batch==2 and engine.info['export']['model']==refe.SHA
    worker=None
    for case in ('unmarked','turn','signal','bends','circle','follow'):
        ref=folder/('route-audit-52-'+case+'.json')
        if not ref.is_file():continue
        audit=json.loads(ref.read_text())
        assert refe.SHA==audit['model']
        results={}
        for policy,sequence in policies.items():
            output=[]
            if worker:worker.reset()
            for fname,sha in audit['parts'].items():
                assert api['digest'](folder/fname)==sha
                with zipfile.ZipFile(folder/fname) as z:
                    meta=json.loads(z.read('manifest.json'))
                    assert valid_rig(meta['rig']) and meta['config']['egoModel']=='a6'
                    for f in meta['frames']:
                        if not f.get('result'):continue
                        i=len(output)
                        assert f['tick']==audit['rows'][i]['tick']==i*6
                        packet=packet_at(z,meta,f)
                        if worker is None:worker=Staggered(model,engine,packet)
                        row=worker.predict(packet,f['tick'],sequence[i%len(sequence)])
                        if policy=='front':assert row['age_ticks'][0]==0
                        else:assert max(row['age_ticks'])<=6
                        row.update(tick=f['tick'],fp32=p.compare(audit['rows'][i]['fp32'],row),
                                   fresh=p.compare(audit['rows'][i]['fp16'],row))
                        output.append(row)
            assert len(output)==len(audit['rows'])
            results[policy]=dict(summary=aggregate(output),rows=output)
            print(case,policy,results[policy]['summary'],flush=True)
        dest=folder/('staggered-53-'+case+'.json')
        dest.write_text(json.dumps(dict(model=refe.SHA,plan=signature,order=refe.ORDER,reference=api['digest'](ref),
             policies=policies,results=results),allow_nan=False,separators=(',',':')))
    if worker:worker.pool.shutdown()

if __name__=='__main__':
    stream=torch.cuda.Stream()
    stream.wait_stream(torch.cuda.current_stream())
    with torch.cuda.stream(stream):run()
    stream.synchronize()
