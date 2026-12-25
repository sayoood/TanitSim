"""Collect static activation ranges for an OFFLINE FP8 benchmark, on the PC only."""
from pathlib import Path
import hashlib,json,os,sys,zipfile
if sys.platform!='win32' or not __debug__:raise SystemExit('PC only with checks enabled')
os.environ['TANI_REFE_MODE']='reference'
import torch
import refe
from commands import packet_at

root=Path(__file__).resolve().parents[1]
def calibration():
    assert torch.cuda.get_device_name()=='NVIDIA GeForce RTX 4060'
    file=root/'spark-samples24.zip'
    with file.open('rb') as f:sha=hashlib.file_digest(f,'sha256').hexdigest()
    assert sha=='79cf2a09010b41e962a5581f7ce87a1699a9a355b93cfa0da6985a6cf19c3155'
    samples=[0,5,11,16,22,27,33,38]
    acts={}
    def watch(layer,name):
        def before(_,inputs):
            y=inputs[0]
            assert y.ndim==3 and y.shape[:2]==(4,1925)
            acts.setdefault(name,[]).append(torch.amax(y.abs()))
        return layer.register_forward_pre_hook(before)
    handles=[]
    for i,b in enumerate(refe.model.backbone.blocks):
        for layer,key in [(b.attn.q,'attn.packed_T'),(b.attn.proj,'attn.proj.weight_T'),
                          (b.mlp[0],'mlp.0.weight_T'),(b.mlp[2],'mlp.2.weight_T')]:
            handles.append(watch(layer,f'blocks.{i}.'+key))
    with zipfile.ZipFile(file) as z, torch.inference_mode():
        data=json.loads(z.read('manifest.json'))
        for i in samples:
            f=data['frames'][i]
            p=packet_at(z,{'config':{},**data['sources'][f['source']]},f)
            x,*_=refe.inputs(**p)
            y=refe.model.backbone(x.flatten(0,1))
            assert torch.isfinite(y).all()
    for handle in handles:handle.remove()
    assert len(acts)==96 and all(len(a)==len(samples) for a in acts.values())
    result={k:torch.stack(v).tolist() for k,v in acts.items()}
    keys=list(result)
    print(len(result),'layers',len(samples),'sets',keys[:4],max(max(v) for v in result.values()))
    dest=root/'evidence/scales67.json'
    dest.write_text(json.dumps(dict(checkpoint=refe.SHA,fixture=sha,indices=samples,absmax=result),allow_nan=False,indent=2))
if __name__=='__main__':calibration()
