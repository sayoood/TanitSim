"""Number plates and faces become unreadable before anything is learned from the pictures. Works on the straightened pictures u/ (keeps no copy).
python private.py <clip>  (Grounding DINO, Apache 2.0)"""
import sys, os, json, time, numpy as np, torch, cv2
from PIL import Image
from common import *
c=sys.argv[1]; D=WORK+c+'/'; z=np.load(D+'scene.npz'); K=[int(k) for k in z['keys']]; dev='cuda'
old=json.load(open(D+'private.json')) if len(sys.argv)>2 and sys.argv[2]=='again' else None  # places found before; only the rules are applied again
def good(b,lab,q,x0,y0,w,h):
    # a plate lies inside the outline of its vehicle, in the lower part, wider than high
    b=[int(v) for v in b]; bw,bh=b[2]-b[0],b[3]-b[1]; m=lab[max(0,b[1]):b[3],max(0,b[0]):b[2]]
    return m.size>0 and (m==q).mean()>.6 and bw<=w*.5 and bh<=h*.3 and bw>=1.2*bh and (b[1]+b[3])/2>y0+.38*h
if old is None: from transformers import AutoProcessor, AutoModelForZeroShotObjectDetection
if old is None: N='IDEA-Research/grounding-dino-base'; pr=AutoProcessor.from_pretrained(N); net=AutoModelForZeroShotObjectDetection.from_pretrained(N).to(dev).eval()
n=0; t0=time.time(); log={}
def ask(im,text,th):
    x=pr(images=im,text=text,return_tensors='pt').to(dev)
    with torch.inference_mode(),torch.autocast('cuda',dtype=torch.float16): o=net(**x)
    r=pr.post_process_grounded_object_detection(o,x.input_ids,threshold=th,text_threshold=.2,target_sizes=[im.size[::-1]])[0]; return r['boxes'].cpu().numpy(),r['scores'].cpu().numpy()
for k in K:
    p=f'{D}u/{k:05d}.jpg'; im=cv2.imread(p); lab=cv2.imread(f'{D}um/{k:05d}.png',-1); ob=json.load(open(D+'tracks.json')) if not log else ob; done=[]
    for q in np.unique(lab):
        if not q: continue
        kind=ob.get(str(q),{}).get('kind'); y,x=np.nonzero(lab==q); x0,x1,y0,y1=x.min(),x.max(),y.min(),y.max(); w,h=x1-x0,y1-y0
        if kind=='person':
            # head: the upper sixth of a person who is near enough
            if h>70 and int(q) not in FIXED[c]: done.append((x0,y0,x1,y0+int(h*.17)))
            continue
        if kind not in('car','truck','bus','motorbike') or w<45: continue
        if old is not None: done+=[b for b in old[str(k)] if good(b,lab,q,x0,y0,w,h)]; continue
        a=max(0,x0-8),max(0,y0-8),min(W,x1+8),min(H,y1+8); cut=Image.fromarray(cv2.cvtColor(im[a[1]:a[3],a[0]:a[2]],cv2.COLOR_BGR2RGB)); s=max(1,360/cut.width); cut=cut.resize((int(cut.width*s),int(cut.height*s)))
        B,S=ask(cut,'license plate.',.28)
        for b in B:
            b=b/s+np.array([a[0],a[1],a[0],a[1]])
            if not good(b,lab,q,x0,y0,w,h): continue
            done.append((int(b[0]-2),int(b[1]-1),int(b[2]+2),int(b[3]+1)))
    for x0,y0,x1,y1 in done:
        x0,y0,x1,y1=max(0,x0),max(0,y0),min(W,x1),min(H,y1); r=im[y0:y1,x0:x1]
        if r.size==0: continue
        # keep the colour and the soft shape, lose every letter
        small=cv2.resize(r,(max(1,(x1-x0)//14),max(1,(y1-y0)//14)),interpolation=cv2.INTER_AREA); im[y0:y1,x0:x1]=cv2.resize(small,(x1-x0,y1-y0),interpolation=cv2.INTER_LINEAR); n+=1
    log[k]=[list(map(int,d)) for d in done]; cv2.imwrite(p,im,[1,97])
json.dump(log if old is None else old,open(D+'private.json','w')); print(c,n,'places made unreadable in',len(K),'pictures',round(time.time()-t0),'s')
