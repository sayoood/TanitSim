"""Offline CUDA execution only. No engine is selected by the simulator."""
from pathlib import Path
import copy, gc, hashlib, json, os, sys, time, zipfile
import numpy as np
import torch

if not __debug__:raise SystemExit('Validation requires Python without -O')
if sys.platform!='win32':raise SystemExit('This runner is PC-only')
root=Path(__file__).resolve().parents[1]
private=root/'engine-work'
deps=root/'engine-deps'
sys.path.insert(0,str(deps))
os.environ['PATH']=os.pathsep.join([str(deps/'tensorrt_libs'),str(Path(torch.__file__).parent/'lib'),os.environ['PATH']])
os.environ['TANI_REFE_MODE']='reference'
def digest(path):
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def artifact(label):
    export=json.loads((private/(label+'.json')).read_text())
    path=private/(label+'.onnx')
    if digest(path)!=export['onnx'] or digest(path.with_suffix('.bin'))!=export['weights']:
        raise RuntimeError('Unverified vision export')
    return path,export

class Ort:
    def __init__(self,label):
        import onnxruntime as rt
        assert 'CUDAExecutionProvider' in rt.get_available_providers()
        path,export=artifact(label)
        ops=rt.SessionOptions()
        ops.intra_op_num_threads=2
        ops.inter_op_num_threads=1
        ops.add_session_config_entry('session.disable_cpu_ep_fallback','1')
        opts=dict(device_id=0,use_tf32=0,gpu_mem_limit=3670016000,arena_extend_strategy='kSameAsRequested',
                  user_compute_stream=str(torch.cuda.current_stream().cuda_stream),cudnn_conv_algo_search='HEURISTIC')
        start=time.perf_counter()
        session=rt.InferenceSession(str(path),sess_options=ops,providers=[('CUDAExecutionProvider',opts)])
        session.disable_fallback()
        active=session.get_provider_options()
        assert active['CUDAExecutionProvider']['use_tf32']=='0'
        self.info=dict(export=export,session_s=time.perf_counter()-start,version=rt.__version__,backend='CUDA',
                       tf32=False,gpu_arena_limit=opts['gpu_mem_limit'],cpu_fallback=False)
        self.session=session
    def __call__(self,x):
        assert x.is_contiguous()
        y=torch.empty((4,1920,1024),device=x.device,dtype=torch.float32)
        io=self.session.io_binding()
        io.bind_input('images','cuda',0,np.float32,tuple(x.shape),x.data_ptr())
        io.bind_output('tokens','cuda',0,np.float32,tuple(y.shape),y.data_ptr())
        self.session.run_with_iobinding(io)
        return y

@torch.inference_mode()
def measure(cls,label,smoke):
    import precision as p
    from commands import packet_at
    base=json.loads((root/'evidence/pc24a-metrics.json').read_text())
    summary=base['summary']
    assert p.refe.SHA==summary['model'] and torch.cuda.get_device_name()==summary['device']
    assert summary['torch']==str(torch.__version__)
    fixture=root/'spark-samples24.zip'
    assert digest(fixture)==summary['fixture_sha256']
    lookup={(r['source'],r['tick'],r['command']):r['fp32'] for r in base['rows']}
    mode=cls.__name__.lower()+'-'+label
    p.refe.model.backbone=torch.nn.Identity()
    gc.collect()
    torch.cuda.empty_cache()
    free0=torch.cuda.mem_get_info()[0]
    engine=cls(label)
    print(mode,engine.info,flush=True)
    rows=[]
    with zipfile.ZipFile(fixture) as z:
        data=json.loads(z.read('manifest.json'))
        for i,f in enumerate(data['frames'][:1 if smoke else 40]):
            packet=packet_at(z,data['sources'][f['source']],f)
            if i==0:
                for _ in range(2):p.observe(packet,engine)
            for cmd,out in p.observe(packet,engine):
                ref=lookup[(f['source'],f['tick'],cmd)]
                out['vs_fp32']=p.compare(ref,out)
                rows.append(dict(source=f['source'],tick=f['tick'],recorded=cmd==f['nav']['command'],command=cmd,**{mode:out}))
            if i%10==0:print(i,round(rows[-3][mode]['ms'],2),rows[-3][mode]['vs_fp32'],flush=True)
    info=p.stats(rows,mode)
    print(info,flush=True)
    meta=dict(mode=mode,reference_sha256=digest(root/'evidence/pc24a-metrics.json'),device=summary['device'],
              torch=summary['torch'],model=summary['model'],fixture=summary['fixture_sha256'],engine=engine.info,
              change_free_mib=(free0-torch.cuda.mem_get_info()[0])/2**20,summary=info,rows=rows)
    if not smoke:(root/'evidence'/('pc25-'+mode+'.json')).write_text(json.dumps(meta,allow_nan=False,separators=(',',':')))
    return meta

def build_trt(label,level):
    import tensorrt_bindings as trt
    path,export=artifact(label)
    name=label+'-l'+str(level)
    dest=private/(name+'.plan')
    logger=trt.Logger(trt.Logger.WARNING)
    start=time.perf_counter()
    builder=trt.Builder(logger)
    net=builder.create_network(1<<int(trt.NetworkDefinitionCreationFlag.STRONGLY_TYPED))
    parser=trt.OnnxParser(net,logger)
    if not parser.parse_from_file(str(path)):
        for i in range(parser.num_errors):print(parser.get_error(i))
        raise RuntimeError('TensorRT parse failed')
    parsed=time.perf_counter()
    cfg=builder.create_builder_config()
    cfg.clear_flag(trt.BuilderFlag.TF32)
    assert not cfg.get_flag(trt.BuilderFlag.TF32)
    workspace=2048 if label=='vision32-plain' else 512
    cfg.set_memory_pool_limit(trt.MemoryPoolType.WORKSPACE,workspace*2**20)
    cfg.builder_optimization_level=level
    print('Parsed',net.num_layers,'layers in',parsed-start,'s',flush=True)
    data=builder.build_serialized_network(net,cfg)
    end=time.perf_counter()
    if data is None:raise RuntimeError('TensorRT build failed')
    with dest.open('wb') as f:f.write(data)
    proof=dict(backend='TensorRT',version=trt.__version__,export=export,workspace_limit_mib=workspace,
               tf32=False,strong_types=True,level=level,device=torch.cuda.get_device_name(),layers=net.num_layers,
               engine_sha256=digest(dest),size=dest.stat().st_size,parse_s=parsed-start,build_s=end-parsed)
    dest.with_suffix('.json').write_text(json.dumps(proof,indent=2))
    print(proof,flush=True)

class Trt:
    def __init__(self,label):
        import tensorrt_bindings as trt
        import mmap
        plan=private/(label+'.plan')
        m=json.loads(plan.with_suffix('.json').read_text())
        if digest(plan)!=m['engine_sha256'] or m['version']!=trt.__version__:
            raise RuntimeError('Unverified engine or version')
        assert torch.cuda.get_device_name()==m['device']
        self.logger=trt.Logger(trt.Logger.WARNING)
        self.runtime=trt.Runtime(self.logger)
        start=time.perf_counter()
        with plan.open('rb') as f,mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ) as mm:
            self.engine=self.runtime.deserialize_cuda_engine(mm)
        if self.engine is None:raise RuntimeError('Could not load local engine')
        self.ctx=self.engine.create_execution_context()
        gh,gw=m['export'].get('grid',[32,60])
        self.spatial=(gh*16,gw*16)
        self.batch=m['export'].get('batch',4)
        self.out_shape=(self.batch,gh*gw,1024)
        assert tuple(self.engine.get_tensor_shape("tokens"))==self.out_shape
        assert tuple(self.engine.get_tensor_shape("images"))==(self.batch,3,*self.spatial)
        assert all(self.engine.get_tensor_dtype(n)==trt.float32 for n in ('images','tokens'))
        self.stream=torch.cuda.Stream()
        self.info=dict(**m,session_s=time.perf_counter()-start,device_memory_bytes=self.engine.device_memory_size_v2,
                       engine_layers=self.engine.num_layers)
    def __call__(self,x):
        assert x.is_contiguous()
        if tuple(x.shape)!=(self.batch,3,*self.spatial):raise ValueError("Wrong input shape")
        y=torch.empty(self.out_shape,device=x.device,dtype=torch.float32)
        if not self.ctx.set_tensor_address('images',x.data_ptr()) or not self.ctx.set_tensor_address('tokens',y.data_ptr()):
            raise RuntimeError('TensorRT binding failed')
        self.stream.wait_stream(torch.cuda.current_stream())
        if not self.ctx.execute_async_v3(self.stream.cuda_stream):raise RuntimeError('TensorRT execution failed')
        torch.cuda.current_stream().wait_stream(self.stream)
        return y

if __name__=='__main__':
    if '--build' in sys.argv:build_trt(sys.argv[1],int(sys.argv[2]))
    else:measure(Trt if '--trt' in sys.argv else Ort,sys.argv[1],'--smoke' in sys.argv)

