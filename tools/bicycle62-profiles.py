"""Offline photo measurements. Save contours in pixel units, no source frames."""
import argparse, json, hashlib, os
from pathlib import Path
import numpy as np
from PIL import Image
import torch
from sam3.model_builder import build_sam3_image_model
from sam3.model.sam3_image_processor import Sam3Processor

parser=argparse.ArgumentParser()
parser.add_argument("photos",nargs=1, type=Path,metavar="PNG")
parser.add_argument("--weights",type=Path)
parser.add_argument("--out",type=Path,default=Path("evidence/bicycle62-profiles.json"))
args=parser.parse_args()
ckpt=args.weights or next((Path.home()/".cache/huggingface/hub/models--facebook--sam3/snapshots").glob("*/sam3.pt"))
labels=[["white bicycle rear wheel cover","white panel","bicycle seat","bicycle","red basket","wheel fender","white mudguard","bicycle saddle"]]
def profile(mask):
    y,x=np.where(mask)
    if len(x)<100: return
    x0,y0,x1,y1=int(min(x)),int(min(y)),int(max(x)),int(max(y))
    def spans(a,b,lo,hi):
        values=[]
        for i in np.rint(np.linspace(lo,hi,min(65,hi-lo+1))).astype(int):
            t=b[a==i]
            values.append([int(i),int(t.min()),int(t.max())] if len(t) else [int(i),None,None])
        return values
    return dict(pixels=len(x),bounds=[x0,y0,x1,y1],rows=spans(y,x,y0,y1),columns=spans(x,y,x0,x1))
torch.set_num_threads(4)
torch.manual_seed(120)
output=dict(model="SAM 3 image",checkpoint=ckpt.parent.name,sources=[])
with torch.inference_mode():
    model=build_sam3_image_model(checkpoint_path=str(ckpt),load_from_HF=False,device="cpu").to(device="cuda")
    p=Sam3Processor(model,confidence_threshold=.24)
    with torch.autocast(device_type="cuda",dtype=torch.bfloat16,cache_enabled=False):
        for path,search in zip(args.photos,labels):
            photo=Image.open(path).convert("RGB")
            source=dict(sha256=hashlib.sha256(path.read_bytes()).hexdigest(),size=photo.size,objects=[])
            roi=(0,900,730,1358)
            source['roi_xyxy']=roi
            state=p.set_image(photo.crop(roi))
            for prompt in search:
                p.reset_all_prompts(state)
                result=p.set_text_prompt(prompt,state)
                for k in torch.argsort(result["scores"],descending=True)[:8]:
                    score=round(float(result["scores"][k]),4)
                    shape=profile(result["masks"][k,0].cpu().numpy())
                    if shape:
                        print(prompt,score,shape["bounds"],flush=True)
                        source["objects"].append(dict(prompt=prompt,score=score,**shape))
            del state,result
            output["sources"].append(source)
            args.out.write_text(json.dumps(output,separators=(",",":"))+"\n",encoding="utf-8")
    print("Allocated peak",round(torch.cuda.max_memory_allocated()/2**20),"MiB")

