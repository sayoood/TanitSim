"""Create an isolated, static FP8 vision variant from a specific verified mixed ONNX graph."""
from pathlib import Path
import argparse,copy,hashlib,json,shutil,sys
import numpy as np
import onnx as ox
from onnx import helper as h, TensorProto as T
if sys.platform!='win32' or not __debug__:raise SystemExit('PC only with checks enabled')
root=Path(__file__).resolve().parents[1]
private=root/'engine-work'
def digest(path):
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def export(variant):
    src=private/'vision16-packed.onnx'
    dest=private/f'vision67-{variant}.onnx'
    data=json.loads((root/'evidence/scales67.json').read_text())
    meta=json.loads(src.with_suffix('.json').read_text())
    assert meta['model']==data['checkpoint']
    assert digest(src)==meta['onnx']=='46a9d78447a72d62d6962684e8328797857b0d23dafae4077c4069dd33268545'
    assert digest(src.with_suffix('.bin'))==meta['weights']=='d99243e01b747d3b815a7c6e6c1a384d0a35085353ccae5a8eacec438f7b6807'
    graph=ox.load(src,load_external_data=False)
    g=graph.graph
    init={t.name:t for t in g.initializer}
    nodes=[]
    seen=set()
    scales={}
    def qdq(x,name,scale):
        s,z=name+'_scale',name+'_zero'
        q,d=name+'_q',name+'_dq'
        scale=np.array(scale,dtype=np.float16)
        assert scale>0 and np.isfinite(scale)
        scales[name]=float(scale)
        g.initializer.extend([ox.numpy_helper.from_array(scale,s),h.make_tensor(z,T.FLOAT8E4M3FN,[],b'\x00',raw=True)])
        nodes.extend([h.make_node('QuantizeLinear',[x,s,z],[q],name=q),h.make_node('DequantizeLinear',[q,s,z],[d],name=d)])
        return d
    for node in g.node:
        if node.op_type=='MatMul' and node.input[1] in data['absmax']:
            x,key=node.input
            tf=init[key]
            assert tf.data_type==T.FLOAT16 and key not in seen
            seen.add(key)
            if variant=='mlp8' and '.mlp.' not in key:
                nodes.append(node)
                continue
            weight=ox.numpy_helper.to_array(copy.deepcopy(tf),base_dir=str(private))
            node.input[0]=qdq(x,key+'_act',1.125*max(data['absmax'][key])/448.)
            node.input[1]=qdq(key,key+'_w',float(np.abs(weight).max())/448.)
        nodes.append(node)
    assert seen==set(data['absmax']) and len(seen)==96 and len(scales)==(192 if variant=='fp8' else 96)
    del g.node[:]
    g.node.extend(nodes)
    for t in g.initializer:
        for field in t.external_data:
            if field.key=='location':
                assert field.value==src.with_suffix('.bin').name
                field.value=dest.with_suffix('.bin').name
    if not dest.with_suffix('.bin').exists():shutil.copyfile(src.with_suffix('.bin'),dest.with_suffix('.bin'))
    assert digest(dest.with_suffix('.bin'))==meta['weights']
    ox.save(graph,dest)
    ox.checker.check_model(str(dest),full_check=True)
    meta.update(nodes=len(g.node),tensors=len(g.initializer),onnx=digest(dest),dtype=variant,
        scale_source=digest(root/'evidence/scales67.json'),qdq=len(scales),activation_margin=1.125)
    for k in ['seconds','bytes']:meta.pop(k,None)
    dest.with_suffix('.json').write_text(json.dumps(meta,indent=2))
    print(dest.name,meta,flush=True)
if __name__=='__main__':
    arg=argparse.ArgumentParser()
    arg.add_argument('--variant',choices=['fp8','mlp8'],default='fp8')
    export(arg.parse_args().variant)
