"""Offline one-return split for C1. Two serial workers on the PC, no server or socket."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import runpy, time, json, zipfile, subprocess
import torch
import numpy as np
from paired_attention import Paired, Partial
api=runpy.run_path(str(Path(__file__).with_name('split-test55.py')))
p=api['p']
r=p.refe
ev=api['folder']
digest=api['api']['digest']
clock=time.perf_counter

def observations():
    hist=json.loads((ev/'guard56.json').read_text())
    assert hist['summary']['model']==r.SHA and hist['summary']['engine']==api['signature']
    assert hist['summary']['tracker']==r.TRACKER
    for (name,sha,f,pkt),row in zip(api['samples'](),hist['rows'],strict=True):
        assert (name,sha,f['tick'])==(row['scenario'],row['source'],row['tick'])
        yield name,sha,row['tick'],pkt,row['native']
    for rev,name in [(67,'day'),(68,'night')]:
        path=ev/f'surface-packets{rev}.zip'
        hist=json.loads((ev/f'surface-inference{rev}.json').read_text())
        assert digest(path)==hist['fixture'] and hist['model']==r.SHA and hist['controller']==r.TRACKER
        with zipfile.ZipFile(path) as z:
            data=json.loads(z.read('manifest.json'))
            for pose,row in zip(data['poses'],hist['rows'],strict=True):
                assert row['tick']==pose['tick']
                images={c:z.read(pose['views']['revised'][c]) for c in r.ORDER}
                inputs=pose['packet']
                pkt=dict(images=images,ego=inputs['ego'],navigation=inputs['navigation'],t_us=inputs['t_us'],calibration=data['info']['rig'])
                yield name,hist['fixture'],row['tick'],pkt,row['native']['revised']

def elapsed(start):return (clock()-start)*1000

def host(shape,dtype):
    return torch.empty(shape,device='cpu',pin_memory=True,dtype=dtype)

class Capture:
    def __init__(self,op):
        stream=torch.cuda.current_stream()
        for _ in range(3):op()
        stream.synchronize()
        self.graph=torch.cuda.CUDAGraph()
        with torch.cuda.graph(self.graph,stream=stream):
            self.output=op()
        self()
    def __call__(self):
        self.graph.replay()
        return self.output

class LocalPair:
    def __init__(self,engine,split,idx,pos):
        self.raw=host((2,512,960,3),torch.uint8)
        self.array=self.raw.numpy()
        self.frame=torch.empty_like(self.raw,device='cuda')
        self.viewport=r.ORDER[idx:idx+2]
        self.engine=engine
        def forward():
            x=(self.frame.permute(0,3,1,2).float()/255).contiguous()
            if not engine.ctx.set_tensor_address('images',x.data_ptr()):raise RuntimeError('input binding')
            if not engine.ctx.set_tensor_address('tokens',self.y.data_ptr()):raise RuntimeError('output binding')
            if not engine.ctx.execute_async_v3(torch.cuda.current_stream().cuda_stream):raise RuntimeError('enqueue')
            return split.partial(self.y,pos)
        self.frame.zero_()
        self.y=torch.empty((2,1920,1024),device='cuda',dtype=torch.float32)
        self.graph=Capture(forward)
    def decode(self,job):
        i,image=job
        self.array[i]=r.decode_jpeg(image)
    def apply(self,pool,images):
        list(pool.map(self.decode,enumerate(images[c] for c in self.viewport)))
        self.frame.copy_(self.raw,non_blocking=True)
        return self.graph()

# Identical byte buffers on the two sides. Stats retain float32 precision.
class Return:
    def __init__(self,sample,name):
        self.dtype={'score8':torch.int8,'score16':torch.float16,'lossless':torch.float32}[name]
        # Score8 encodes one FP32 step per 64 values. The register path stays FP32.
        self.packed=name=='score8'
        offset=266240+(61440 if self.packed else 0)
        self.bytes=host((offset+983040*torch.empty((),dtype=self.dtype).element_size(),),torch.uint8)
        self.received=torch.empty_like(self.bytes,device='cuda')
        self.shape=tuple(a.shape for a in sample)
        assert tuple(a.numel() for a in sample)==(983040,65536,1024)
        visual,mean,mass=self.shape
        self.staged=Partial(self.bytes[offset:].view(self.dtype).view(visual),
                            self.bytes[:262144].view(torch.float32).view(mean),
                            self.bytes[262144:266240].view(torch.float32).view(mass))
        self.view=Partial(self.received[offset:].view(self.dtype).view(visual),
                          self.received[:262144].view(torch.float32).view(mean),
                          self.received[262144:266240].view(torch.float32).view(mass))
        if self.packed:
            self.steps=self.bytes[266240:offset].view(torch.float32)
            self.scale=self.received[266240:offset].view(torch.float32)
    def stage(self,part):
        if self.packed:
            blocks=part.visual.reshape(-1,64)
            step=blocks.abs().amax(dim=1).clamp_min(1e-12)/127
            self.steps.copy_(step,non_blocking=True)
            codes=(blocks/step[:,None]).round().clamp(-127,127).to(torch.int8)
            part=Partial(codes.reshape_as(part.visual),part.mean,part.log_mass)
        for dst,src in zip(self.staged,part,strict=True):
            dst.copy_(src.to(dtype=dst.dtype).contiguous(),non_blocking=True)
    def upload(self):
        self.received.copy_(self.bytes,non_blocking=True)
    def read(self):
        visual=self.view.visual.float()
        if self.packed:visual=(visual.reshape(-1,64)*self.scale[:,None]).reshape_as(visual)
        return Partial(visual,self.view.mean,self.view.log_mass)

class Trial:
    def __init__(self,engine,rig):
        split=Paired(r.model)
        self.calibration=r.make_calibration(rig)
        assert r.exact_profile(rig,r.model) is not None
        pos=r.model._pos3d(torch.empty((1,4,3,512,960),device='cuda'),4,self.calibration).chunk(2,dim=1)
        # Static inputs must outlive CUDA graph captures, including pre-projected register queries.
        self.split,self.pos=split,pos
        self.remote=LocalPair(engine,split,2,pos[1])
        self.local=LocalPair(engine,split,0,pos[0])
        self.input=host((11,),torch.float32)
        self.state=torch.zeros(11,device='cuda')
        self.packs={}
        self.decoders={}
        for name in ['lossless','score16','score8']:
            pak=Return(self.remote.graph.output,name)
            pak.stage(self.remote.graph.output)
            pak.upload()
            self.packs[name]=pak
            self.decoders[name]=Capture(lambda:split.decode(split.merge(self.local.graph.output,pak.read()),
                                                           self.state[:7][None],self.state[7:][None]))
        self.input_array=self.input.numpy()
        torch.cuda.synchronize()
    def observe(self,pool,pkt,index,check):
        reverse=index%2
        assert tuple(pkt['images'])==r.ORDER and torch.equal(self.calibration,r.make_calibration(pkt['calibration']))
        assert r.feedback(pkt['ego']) and pkt['navigation']['command'] in r.COMMANDS[:3]
        # SINGLE GPU. Stop and time both workers independently before computing any potential overlap.
        stream=torch.cuda.current_stream()
        stream.synchronize()
        e=pkt['ego']
        clocked={}
        for worker in (['right_rear','front_left'] if not reverse else ['front_left','right_rear']):
            start=clock()
            if worker=='right_rear':
                remote=self.remote.apply(pool,pkt['images'])
            else:
                self.input_array[:]=r.kinematics(e)+[float(c==pkt['navigation']['command']) for c in r.COMMANDS]
                self.state.copy_(self.input,non_blocking=True)
                local=self.local.apply(pool,pkt['images'])
            stream.synchronize()
            clocked[worker]=elapsed(start)
        results={}
        order=list(self.packs)
        order=order[index%3:]+order[:index%3]
        if reverse:order.reverse()
        for name in order:
            pak=self.packs[name]
            start=clock()
            pak.stage(remote)
            stream.synchronize()
            down=elapsed(start)
            start=clock()
            pak.upload()
            out=self.decoders[name]()
            u=r.finish(*out,e['vx'],pkt['t_us'],start,e['wheelbase_m'],True)
            stream.synchronize()
            tail=elapsed(start)
            assert all(t.isfinite().all() for t in out)
            if check and name=='lossless':
                for a,b in zip(remote,pak.read(),strict=True):assert torch.equal(a,b)
                # Compare the captured partial results with ordinary execution and original JPEGs.
                x,k,cmd,cal=r.inputs(**pkt)
                assert torch.equal(self.state,torch.cat((k,cmd),dim=1)[0])
                pos=r.model._pos3d(x,4,cal).chunk(2,dim=1)
                for i,(work,item) in enumerate([(self.local,local),(self.remote,remote)]):
                    v=x.flatten(0,1)[2*i:2*i+2]
                    assert torch.equal(v,(work.frame.permute(0,3,1,2).float()/255).contiguous())
                    # Use separate engine context for the control call.
                    fresh=Paired(r.model).partial(check(v),pos[i])
                    checks=[(a-b).abs().max().item() for a,b in zip(item,fresh,strict=True)]
                    if any(checks):print('mismatch',i,checks,'token max',float((work.y-check(v)).abs().max()),flush=True)
                    assert not any(checks)
            result=api['state'](u,api['tensor_hash'](out))
            result.update(stage_ms=down,decode_ms=tail,bytes=pak.bytes.numel())
            results[name]=result
        return clocked,results

def summarize(rows,variant):
    vals=[r[variant] for r in rows]
    metrics=[v['vs_fp32'] for v in vals]
    stats=api['stats']
    local=np.array([r['ms']['front_left'] for r in rows])
    remote=np.array([r['ms']['right_rear'] for r in rows])
    stage=np.array([v['stage_ms'] for v in vals])
    tail=np.array([v['decode_ms'] for v in vals])
    floor=local+tail
    info={k:stats(vec) for k,vec in dict(pc=local,second_pc=remote,stage=stage,tail=tail,serial=floor+remote+stage,
                                        pc_only_floor=floor).items()}
    info.update(bytes=vals[0]['bytes'],pc_only_under100=int((floor<100).sum()),n=len(vals))
    for k in ('index_same','action_same','raw_same','controls_same','steer_same'):
        info[k]=sum(m[k] for m in metrics)
    for k in ('max_control','steer_delta','max_xy_m'):
        info[k]=stats([m[k] for m in metrics])
    return info

@torch.inference_mode()
def measure():
    assert not torch.backends.cuda.matmul.allow_tf32 and not torch.backends.cudnn.allow_tf32
    assert digest(api['api']['private']/(api['label']+'.plan'))==api['signature']
    inputs=list(observations())
    assert len(inputs)==90
    r.model.backbone=torch.nn.Identity()
    torch.cuda.empty_cache()
    # Load the installed four-camera engine before importing the research pair engines.
    from trt_runtime import Runtime,PLAN
    operating=[]
    for _ in range(3):
        data=subprocess.check_output(['nvidia-smi','--query-gpu=utilization.gpu,memory.used,temperature.gpu',
                                      '--format=csv,noheader,nounits'],text=True,creationflags=subprocess.CREATE_NO_WINDOW)
        operating.append(list(map(int,data.strip().split(','))))
        time.sleep(.5)
    live=Runtime()
    live.prepare('trt-graph',inputs[0][3]['calibration'])
    def full(pkt):
        start=clock()
        u=live.predict('trt-graph',pkt)
        ms=elapsed(start)
        return dict(**api['state'](u,api['tensor_hash'](live.output)),ms=ms)
    full(inputs[0][3])
    engine=api['api']['Trt'](api['label'])
    baseline=api['api']['Trt'](api['label'])
    rows=[]
    stream=torch.cuda.Stream()
    stream.wait_stream(torch.cuda.current_stream())
    with torch.cuda.stream(stream),ThreadPoolExecutor(max_workers=2) as pool:
        trial=None
        for i,(name,sha,tick,pkt,ref) in enumerate(inputs):
            if trial is None or not torch.equal(trial.calibration,r.make_calibration(pkt['calibration'])):
                trial=Trial(engine,pkt['calibration'])
                for _ in range(2):trial.observe(pool,pkt,False,None)
            check=bool(i%6==0)
            if not i%2:four=full(pkt)
            ms,values=trial.observe(pool,pkt,i,baseline if check else None)
            if i%2:four=full(pkt)
            values['deployed']=four
            for out in values.values():out['vs_fp32']=p.compare(ref,out)
            row=dict(scenario=name,source=sha,tick=tick,ms=ms,check=check,
                     jpeg_up=sum(len(pkt['images'][k]) for k in r.ORDER[2:]),reference=ref,
                     score16_vs_lossless=p.compare(values['lossless'],values['score16']),
                     score8_vs_lossless=p.compare(values['lossless'],values['score8']),**values)
            rows.append(row)
            if not (i+1)%6:print(name,i+1,ms,values['lossless']['decode_ms'],flush=True)
    stats={k:summarize(rows,k) for k in ('lossless','score16','score8')}
    for k,v in stats.items():print(k,v['serial'],v['pc_only_floor'],v['pc_only_under100'],v['index_same'],v['max_xy_m'])
    stats['deployed']=dict(ms=api['stats']([r['deployed']['ms'] for r in rows]),
                           engine=PLAN,under100=sum(r['deployed']['ms']<100 for r in rows))
    report=dict(pretest_gpu_pct_mib_c=operating,summary=stats,model=r.SHA,engine=api['signature'],torch=str(torch.__version__),device=torch.cuda.get_device_name(),
                tracker=r.TRACKER,checks=sum(x['check'] for x in rows),network=False,workers='serial on one PC',
                reference={f:digest(ev/f) for f in ['guard56.json','surface-inference67.json','surface-inference68.json']},rows=rows)
    (ev/'pair70.json').write_text(json.dumps(report,allow_nan=False))

if __name__=='__main__':measure()
