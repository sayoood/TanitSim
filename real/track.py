"""Find and follow vehicles and people: D-FINE finds them, SAM 2.1 gives exact outlines through time.
python track.py <clip>   ->  <work>/<clip>/tracks.json and masks/<frame>.png (8 bit: track number, 0 = static world)"""
import sys, json, os, numpy as np, torch, cv2
from PIL import Image
from common import *
c=sys.argv[1]; K=keys(c); out=WORK+c+'/masks'; os.makedirs(out,exist_ok=True); dev='cuda'
KIND={'person':'person','bicycle':'bike','car':'car','motorcycle':'motorbike','bus':'bus','truck':'truck'}
from transformers import AutoImageProcessor, DFineForObjectDetection
name='ustc-community/dfine-xlarge-obj2coco'; ip=AutoImageProcessor.from_pretrained(name); det=DFineForObjectDetection.from_pretrained(name,torch_dtype=torch.float16).to(dev).eval(); lab=det.config.id2label
found=[]
def nms(b,s,t=.6):
    o=np.argsort(-s); keep=[]
    while len(o):
        i=o[0]; keep.append(i); r=o[1:]; x0=np.maximum(b[i,0],b[r,0]); y0=np.maximum(b[i,1],b[r,1]); x1=np.minimum(b[i,2],b[r,2]); y1=np.minimum(b[i,3],b[r,3]); q=np.clip(x1-x0,0,None)*np.clip(y1-y0,0,None); a=(b[:,2]-b[:,0])*(b[:,3]-b[:,1]); o=r[q/(a[i]+a[r]-q)<t]
    return keep
with torch.no_grad():
    for i in K:
        im=Image.open(frame(c,i)).convert('RGB'); B=[];Sc=[];L=[]
        # the whole picture, then a zoom on the middle for far cars
        for box in ((0,0,1920,1080),(560,260,1360,710)):
            q=im.crop(box); x=ip(images=q,return_tensors='pt').to(dev); x['pixel_values']=x['pixel_values'].half(); r=ip.post_process_object_detection(det(**x),target_sizes=[(q.height,q.width)],threshold=.4)[0]
            for b,s,l in zip(r['boxes'].cpu().numpy(),r['scores'].cpu().numpy(),r['labels'].cpu().numpy()):
                n=lab[int(l)].lower(); n={'motorbike':'motorcycle'}.get(n,n)
                if n not in KIND: continue
                b=b+np.array([box[0],box[1]]*2); w,h=b[2]-b[0],b[3]-b[1]
                if b[1]>745 or w*h<130 or w>1500: continue
                if box[0] and (b[0]<box[0]+4 or b[2]>box[2]-4 or b[1]<box[1]+4 or b[3]>box[3]-4): continue
                B.append(b);Sc.append(s);L.append(KIND[n])
        B=np.array(B).reshape(-1,4);Sc=np.array(Sc); k=nms(B,Sc) if len(B) else []; found.append([(B[j].round(1).tolist(),round(float(Sc[j]),3),L[j]) for j in k])
del det; torch.cuda.empty_cache(); json.dump(dict(keys=K,found=found),open(WORK+c+'/found.json','w')); print('found per picture',round(np.mean([len(f) for f in found]),1),flush=True)
