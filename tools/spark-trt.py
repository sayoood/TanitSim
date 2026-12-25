"""One GB10-only comparison in the leased unit. No weights or engine files are written."""
from pathlib import Path
import copy, gc, hashlib, json, os, runpy, time, zipfile
import numpy as np
import torch

if not __debug__ or os.environ.get('TANI_SPARK_CAPPED')!='1' or Path('/srv/spark') not in Path.cwd().parents:
    raise SystemExit('Use the leased GB10 runner')
import tensorrt_bindings as trt
from commands import packet_at,tensor_hash,SharedImage,valid_rig
import precision as p
refe=p.refe

class Engine:
    def __init__(self,plan,logger):
        self.logger=logger
        self.runtime=trt.Runtime(logger)
        self.engine=self.runtime.deserialize_cuda_engine(plan)
        if self.engine is None:raise RuntimeError('Engine could not be deserialized')
        if self.engine.device_memory_size_v2>1.5*2**30:raise RuntimeError('Context exceeds budget')
        if self.engine.num_io_tensors!=2:raise RuntimeError('Unexpected bindings')
        for name,shape in [('images',(4,3,512,960)),('tokens',(4,1920,1024))]:
            if tuple(self.engine.get_tensor_shape(name))!=shape or self.engine.get_tensor_dtype(name)!=trt.float32:
                raise RuntimeError('Unexpected tensor layout')
        self.ctx=self.engine.create_execution_context()
        self.ctx.persistent_cache_limit=0
        self.stream=torch.cuda.Stream()
    def __call__(self,x):
        if not x.is_contiguous():raise RuntimeError('Expect contiguous input')
        y=torch.empty((4,1920,1024),device=x.device,dtype=torch.float32)
        if not self.ctx.set_tensor_address('images',x.data_ptr()) or not self.ctx.set_tensor_address('tokens',y.data_ptr()):
            raise RuntimeError('Binding error')
        self.stream.wait_stream(torch.cuda.current_stream())
        if not self.ctx.execute_async_v3(self.stream.cuda_stream):raise RuntimeError('Inference failed')
        torch.cuda.current_stream().wait_stream(self.stream)
        return y

def make(check,log):
    start=time.monotonic()
    emit=runpy.run_path('vision-export.py')['emit']
    proto=emit(fp16=True,fused=True,memory_source=refe.WEIGHTS)
    check()
    logger=trt.Logger(trt.Logger.WARNING)
    builder=trt.Builder(logger)
    net=builder.create_network(1<<int(trt.NetworkDefinitionCreationFlag.STRONGLY_TYPED))
    parser=trt.OnnxParser(net,logger)
    if not parser.parse(proto):
        for i in range(parser.num_errors):log(str(parser.get_error(i))[:280])
        raise RuntimeError('Network parse failed')
    cfg=builder.create_builder_config()
    cfg.clear_flag(trt.BuilderFlag.TF32)
    cfg.set_memory_pool_limit(trt.MemoryPoolType.WORKSPACE,512*2**20)
    cfg.set_memory_pool_limit(trt.MemoryPoolType.TACTIC_DRAM,1024*2**20)
    cfg.builder_optimization_level=3
    if cfg.get_flag(trt.BuilderFlag.TF32) or cfg.get_memory_pool_limit(trt.MemoryPoolType.WORKSPACE)!=512*2**20 or cfg.get_memory_pool_limit(trt.MemoryPoolType.TACTIC_DRAM)!=1024*2**20:
        raise RuntimeError('Unexpected build flags')
    info=dict(trt=trt.__version__,layers=net.num_layers,proto_sha256=hashlib.sha256(proto).hexdigest(),
              setup_s=time.monotonic()-start,workspace_mib=512,tactic_dram_mib=1024,kv_cache=0,tf32=False,level=3)
    log('parsed',info)
    check()
    t=time.monotonic()
    plan=builder.build_serialized_network(net,cfg)
    if plan is None or memoryview(plan).nbytes>1024*2**20:raise RuntimeError('Engine unavailable or exceeds budget')
    info.update(build_s=time.monotonic()-t,plan_bytes=memoryview(plan).nbytes)
    log('built',info)
    check()
    del proto,net,parser,cfg,builder
    gc.collect()
    engine=Engine(plan,logger)
    info.update(engine_layers=engine.engine.num_layers,context_bytes=engine.engine.device_memory_size_v2)
    return engine,info

@torch.inference_mode()
def benchmark(check,log):
    assert torch.cuda.get_device_capability()==(12,1)
    assert not torch.backends.cuda.matmul.allow_tf32 and not torch.backends.cudnn.allow_tf32
    assert refe.PROFILE=='reference' and refe.SCALE==1 and refe.DTYPE==torch.float32
    engine,info=make(check,log)
    check()
    rows=[]
    with zipfile.ZipFile('samples.zip') as z:
        data=json.loads(z.read('manifest.json'))
        for i,f in enumerate(data['frames']):
            check()
            source=data['sources'][f['source']]
            if not valid_rig(source['rig']):raise ValueError('Unexpected camera calibration')
            pkt=packet_at(z,source,f)
            if i==0:
                for _ in range(2):
                    p.observe(pkt,engine)
                    p.observe(pkt,'fp32')
            if i%2:a=p.observe(pkt,'fp32')
            b=p.observe(pkt,engine)
            if not i%2:a=p.observe(pkt,'fp32')
            for (cmd,ref),(action,val) in zip(a,b,strict=True):
                assert cmd==action and not ref.get('invalid')
                val['vs_fp32']=p.compare(ref,val)
                ref['vs_fp32']=p.compare(ref,ref)
                rows.append(dict(source=f['source'],tick=f['tick'],command=cmd,recorded=cmd==f['nav']['command'],fp32=ref,trt=val))
            if i%8==0:log('packet',i,round(a[0][1]['ms'],2),round(b[0][1]['ms'],2))
    info.update(fp32=p.stats(rows,'fp32'),trt_mixed=p.stats(rows,'trt'),torch_peak_mib=torch.cuda.max_memory_allocated()/2**20)
    log('GB10 medians',info['fp32']['median_ms'],info['trt_mixed']['median_ms'],'indices',info['trt_mixed']['index_same'])
    return dict(schema='tani.gb10/1',summary=info,rows=rows)

