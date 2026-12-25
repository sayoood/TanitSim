"""Stream the private C1 vision trunk to a fixed-size ONNX graph on this PC.
No external exporter, network or live bridge. External tensor file stays local.
"""
import contextlib, argparse, hashlib, json, os, sys, time
from pathlib import Path
import numpy as np
import torch
import onnx as ox
from onnx import helper as h, TensorProto as T
from c1_model import build_axial_rope

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'engine-work'
MODEL="f09949e2a5f2f9661ad47457e77ddfd10f49117d64e095487809c1d04f7a34a4"
def digest(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def emit(fp16=False,plain=False,fused=False,memory_source=None,grid=None,batch=4,rotary=False):
    if rotary and (not fp16 or not fused or plain or memory_source is not None or grid or batch!=4):
        raise ValueError("The rotary comparison requires the full four-camera packed FP16 trunk")
    if batch not in (1,2,4):raise ValueError("Invalid camera batch")
    gh,gw=grid or (32,60)
    if (gh,gw) not in ((32,60),(24,45),(16,30)):raise ValueError("Unregistered input grid")
    patches=gh*gw
    seq=patches+5
    torch.set_num_threads(2)
    start=time.monotonic()
    path=ROOT/'model'/'model_final.pt'
    if not path.exists():path=Path.home()/'.cache/taniworld/p5c/c1/model_final.pt'
    if memory_source is not None:path=Path(memory_source)
    if digest(path)!=MODEL:raise ValueError("unverified checkpoint")
    bank={k.removeprefix('backbone.'):v for k,v in torch.load(path,weights_only=True,map_location='cpu',mmap=True)['model'].items() if k.startswith('backbone.')}
    if memory_source is None:OUT.mkdir(exist_ok=True)
    label=('vision16' if fp16 else 'vision32')+('-plain' if plain else '')+('-packed' if fused else '')
    if rotary:label+='-rope'
    if batch!=4:label+=f'-b{batch}'
    if grid:label+=f'-g{gh}x{gw}'
    params=OUT/(label+'.bin')
    dest=OUT/(label+'.onnx')
    nodes,initializers=[],[]
    low=T.FLOAT16 if fp16 else T.FLOAT
    with (contextlib.nullcontext(None) if memory_source is not None else params.open('wb')) as raw:
        def data(w):
            return w.detach().cpu().contiguous().numpy() if torch.is_tensor(w) else np.asarray(w)
        def put(name,w,cast=False):
            a=data(w)
            if a.dtype==np.float64:a=a.astype('float32')
            if a.dtype.kind=='f' and cast and fp16:a=a.astype('float16')
            t=ox.numpy_helper.from_array(a,name)
            if raw is not None and a.nbytes>=4096:
                raw.write(bytes((-raw.tell())%256))
                ox.external_data_helper.set_external_data(t,location=params.name,offset=raw.tell(),length=len(t.raw_data))
                raw.write(t.raw_data)
                t.ClearField('raw_data')
            initializers.append(t)
            return name
        def weight(k,cast=False):return put(k,bank.pop(k),cast)
        def op(kind,*args,name=None,**attrs):
            tag=name or 'v'+str(len(nodes))
            inputs=[a if isinstance(a,str) else put(tag+'_'+str(i),a) for i,a in enumerate(args)]
            nodes.append(h.make_node(kind,inputs,[tag],name=tag,**attrs))
            return tag
        def cast(x,kind):return op('Cast',x,to=kind) if fp16 else x
        def layout(x,shape):return op('Reshape',x,shape)
        def perm(x,p):return op('Transpose',x,perm=p)
        def plus(a,b):return op('Add',a,b)
        def mul(a,b):return op('Mul',a,b)
        def cat(*xs,axis=-1):return op('Concat',*xs,axis=axis)
        def norm(x,p):
            return op('LayerNormalization',x,weight(p+'.weight'),weight(p+'.bias'),axis=-1,epsilon=1e-5)
        def mm(x,p):
            return op('MatMul',x,put(p+'_T',bank.pop(p).transpose(0,1),True))
        def linear(x,p):
            y=mm(x,p+'.weight')
            return plus(y,weight(p+'.bias',True)) if p+'.bias' in bank else y
        def lora(x,p):
            y=linear(x,p+'.base')
            return plus(y,mul(mm(mm(x,p+'.A'),p+'.B'),lora_scale))
        if not fused:lora_scale=put('lora_scale',np.float32(1/32),True)
        def pack(z,p):
            # Merge the rank-32 residual in FP32 before the optional single rounding.
            # Equivalent in real arithmetic. Candidate still requires numerical checks.
            def projection(name):
                key=p+name
                if name=='k':return bank.pop(key+'.weight')
                w=bank.pop(key+'.base.weight')
                left=bank.pop(key+'.B')
                right=bank.pop(key+'.A')
                assert left.shape[1]==right.shape[0]==32
                return torch.addmm(w,left,right,alpha=1/32)
            mat=torch.cat([projection(n) for n in ('q','k','v')])
            v=op('MatMul',z,put(p+'packed_T',mat.T,True))
            v=layout(v,[batch,seq,3,16,64])
            return [perm(op('Gather',v,np.array(i,dtype=np.int64),axis=2),[0,2,1,3]) for i in range(3)]
        def heads(x):return perm(layout(x,[batch,seq,16,64]),[0,2,1,3])
        # Native rotary table on the local CUDA device. Prefix is identity.
        co,si=build_axial_rope(gh,gw,64,device="cuda")
        co=torch.cat([torch.ones_like(co[:5]),co])
        si=torch.cat([torch.zeros_like(si[:5]),si])
        if rotary:
            # Original axial rotation pairs channel i with i+32. The 5 prefix
            # tokens use unit cosine and zero sine. Preserve FP32 rotation.
            for table in [co,si]:
                assert tuple(table.shape)==(seq,64) and torch.equal(table[:,:32],table[:,32:])
            co,si=co[:,:32],si[:,:32]
            positions=put('positions',np.tile(np.arange(seq,dtype=np.int64),(batch,1)))
        co=put('cos',co)
        si=put('sin',si)
        def rotate(x):
            x=cast(x,T.FLOAT)
            if rotary:
                return cast(op('RotaryEmbedding',x,co,si,positions,interleaved=0),low)
            a=op('Slice',x,[0],[32],[3])
            b=op('Slice',x,[32],[64],[3])
            return cast(plus(mul(x,co),mul(cat(op('Neg',b),a),si)),low)
        def attention(q,k,v):
            if not plain:return op('Attention',q,k,v)
            scale=put('s'+str(len(nodes)),np.float32(64**-.25),True)
            ab=op('MatMul',mul(q,scale),perm(mul(k,scale),[0,1,3,2]))
            return op('MatMul',op('Softmax',ab,axis=-1),v)
        x=op('Div',op('Sub','images',np.array([.485,.456,.406]).reshape(1,3,1,1)),np.array([.229,.224,.225]).reshape(1,3,1,1))
        x=op('Conv',cast(x,low),weight('patch_embed.weight',True),weight('patch_embed.bias',True),kernel_shape=[16,16],strides=[16,16])
        x=perm(layout(cast(x,T.FLOAT),[batch,1024,patches]),[0,2,1])
        prefix=torch.cat([bank.pop('cls_token'),bank.pop('reg_token')],dim=1).expand(batch,-1,-1)
        x=cat(put('prefix',prefix),x,axis=1)
        for i in range(24):
            b=f'blocks.{i}.'
            a=b+'attn.'
            z=cast(norm(x,b+'n1'),low)
            if fused:
                q,k,v=pack(z,a)
                q,k=rotate(q),rotate(k)
            else:
                q=rotate(heads(lora(z,a+'q')))
                k=rotate(heads(linear(z,a+'k')))
                v=heads(lora(z,a+'v'))
            att=layout(perm(attention(q,k,v),[0,2,1,3]),[batch,seq,1024])
            out=cast(linear(att,a+'proj'),T.FLOAT)
            x=plus(x,mul(weight(b+'gamma_1'),out))
            z=cast(norm(x,b+'n2'),low)
            mid=op('Gelu',linear(z,b+'mlp.0'),approximate="none")
            out=cast(linear(mid,b+'mlp.2'),T.FLOAT)
            x=plus(x,mul(weight(b+'gamma_2'),out))
        op('Slice',norm(x,'norm'),[5],[seq],[1],name='tokens')
        if bank:raise RuntimeError('unmapped vision weights '+str(list(bank)[:10]))
    model=h.make_model(h.make_graph(nodes,'C1vision',[h.make_tensor_value_info('images',T.FLOAT,[batch,3,gh*16,gw*16])],
             [h.make_tensor_value_info('tokens',T.FLOAT,[batch,patches,1024])],initializer=initializers),
             producer_name='TaniWorld',opset_imports=[h.make_opsetid('',23)],ir_version=10)
    if memory_source is not None:
        return model.SerializeToString()
    dest.write_bytes(model.SerializeToString())
    ox.checker.check_model(str(dest))
    proof=dict(model=MODEL,batch=batch,grid=[gh,gw],nodes=len(nodes),tensors=len(initializers),seconds=time.monotonic()-start,
               bytes=params.stat().st_size,onnx=digest(dest),weights=digest(params),dtype='mixed' if fp16 else 'float',
               torch=str(torch.__version__),onnx_version=ox.__version__)
    print(proof)
    (OUT/(label+'.json')).write_text(json.dumps(proof,indent=2))
if __name__=='__main__':emit('--half' in sys.argv,'--plain' in sys.argv,'--packed' in sys.argv,rotary='--rotary' in sys.argv,batch=2 if '--pair' in sys.argv else 1 if '--single' in sys.argv else 4,grid=(24,45) if '--three-quarters' in sys.argv else (16,30) if '--preview' in sys.argv else None)

