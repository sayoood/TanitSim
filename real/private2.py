"""Second, stricter pass over number plates and faces: private.py asked only inside the outlines of tracked vehicles and missed readable plates.
Here every picture is searched in large tiles and inside every vehicle that the detector finds by itself; places found in one picture are followed into the neighbours.
python private2.py <clip> [look]   changes u/ in place, writes private2.json; look: only searches and writes what is still found"""
import sys, os, json, time, numpy as np, torch, cv2
from PIL import Image
from common import *
from transformers import AutoProcessor, AutoModelForZeroShotObjectDetection
c=sys.argv[1]; LOOK=len(sys.argv)>2; D=WORK+c+'/'; K=[int(k) for k in np.load(D+'scene.npz')['keys']]; dev='cuda'; N='IDEA-Research/grounding-dino-base'; pr=AutoProcessor.from_pretrained(N); net=AutoModelForZeroShotObjectDetection.from_pretrained(N).to(dev).eval(); t0=time.time()
def ask(im,text,th):
    x=pr(images=Image.fromarray(cv2.cvtColor(im,cv2.COLOR_BGR2RGB)),text=text,return_tensors='pt').to(dev)
    with torch.inference_mode(),torch.autocast('cuda',dtype=torch.float16): o=net(**x)
    r=pr.post_process_grounded_object_detection(o,x.input_ids,threshold=th,text_threshold=.15,target_sizes=[im.shape[:2]])[0]; return [(*[float(v) for v in b],float(s),t) for b,s,t in zip(r['boxes'].cpu().numpy(),r['scores'].cpu().numpy(),r.get('text_labels',r['labels']))]
inside=lambda b,v,m=.55: max(0,min(b[2],v[2])-max(b[0],v[0]))*max(0,min(b[3],v[3])-max(b[1],v[1]))>m*max(1,(b[2]-b[0])*(b[3]-b[1]))
def plate(b,v):
    w,h,vw,vh=b[2]-b[0],b[3]-b[1],v[2]-v[0],v[3]-v[1]; return inside(b,v,.8) and 5<=w<=.5*vw and h<=.3*vh and w>=1.1*h and (b[1]+b[3])/2>v[1]+.3*vh
if 'again' in sys.argv:
    # second round, less strict: every larger vehicle once more, enlarged; the two best places that can be a plate are made unreadable, also when the detector is not sure
    done=json.load(open(D+'private2.json')); m=0; new={}
    for n,k in enumerate(K):
        im=cv2.imread(f'{D}u/{k:05d}.jpg'); put=[]
        for v in done[str(k)]['vehicles']:
            if v[2]-v[0]<60: continue
            a=[int(max(0,v[0]-6)),int(max(0,v[1]-6)),int(min(W,v[2]+6)),int(min(900,v[3]+6))]; t=im[a[1]:a[3],a[0]:a[2]]; s=min(6,max(.6,800/max(t.shape[1],1))); t=cv2.resize(t,None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC); q=[(z[4],[z[0]/s+a[0],z[1]/s+a[1],z[2]/s+a[0],z[3]/s+a[1]]) for z in ask(t,'license plate. number plate.',.09)]
            put+=[b for _,b in sorted([x for x in q if plate(x[1],v)],key=lambda x:-x[0])[:2]]
        for x0,y0,x1,y1 in put:
            gx,gy=2+.06*(x1-x0),2+.12*(y1-y0); x0,y0,x1,y1=int(max(0,x0-gx)),int(max(0,y0-gy)),int(min(W,x1+gx)),int(min(im.shape[0],y1+gy)); r=im[y0:y1,x0:x1]
            if r.size: im[y0:y1,x0:x1]=cv2.resize(cv2.resize(r,(max(1,(x1-x0)//16),max(1,(y1-y0)//12)),interpolation=cv2.INTER_AREA),(x1-x0,y1-y0),interpolation=cv2.INTER_LINEAR); m+=1
        if put: cv2.imwrite(f'{D}u/{k:05d}.jpg',im,[1,97])
        new[k]=[[round(q) for q in b] for b in put]
        if n%60==0: print(c,n,len(K),round(time.time()-t0),'s',flush=True)
    json.dump(new,open(D+'private3.json','w')); print(c,'second round, places',m,round(time.time()-t0),'s'); sys.exit()
found={}
for n,k in enumerate(K):
    im=cv2.imread(f'{D}u/{k:05d}.jpg')[:900]; V=[]; P=[]; F=[]
    for q in ask(im,'car. truck. van. bus. person.',.25):
        (F if 'person' in q[5] else V).append(q)
    V=[q for q in V if q[2]-q[0]>=38 and q[2]-q[0]<1500]
    for x0 in (0,640,1280):  # tiles, twice as large
        t=cv2.resize(im[260:820,max(0,x0-40):x0+680],None,fx=1.8,fy=1.8,interpolation=cv2.INTER_CUBIC)
        for q in ask(t,'license plate.',.2): b=[q[0]/1.8+max(0,x0-40),q[1]/1.8+260,q[2]/1.8+max(0,x0-40),q[3]/1.8+260]; P+=[b] if any(plate(b,v) for v in V) else []
    for v in V:
        a=[int(max(0,v[0]-6)),int(max(0,v[1]-6)),int(min(W,v[2]+6)),int(min(900,v[3]+6))]; t=im[a[1]:a[3],a[0]:a[2]]; s=min(6,max(.6,900/max(t.shape[1],1))); t=cv2.resize(t,None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC); r=[]
        for q in ask(t,'license plate.',.22): b=[q[0]/s+a[0],q[1]/s+a[1],q[2]/s+a[0],q[3]/s+a[1]]; r+=[b] if plate(b,v) else []
        P+=r
    H=[[f[0],f[1]-2,f[2],f[1]+.2*(f[3]-f[1])] for f in F if f[3]-f[1]>55 and f[2]-f[0]<.9*(f[3]-f[1])]
    found[k]=dict(plates=[[round(v) for v in b] for b in P],heads=[[round(v) for v in b] for b in H],vehicles=[[round(x) for x in v[:4]] for v in V])
    if n%60==0: print(c,n,len(K),round(time.time()-t0),'s',flush=True)
# a plate that is missing between or beside two finds: taken over at the same place of the vehicle
add=0
for d in (1,-1):
    ks=K[::d]
    for a,b in zip(ks,ks[1:]):
        for v in found[a]['vehicles']:
            o=[q for q in found[b]['vehicles'] if inside(q,v,.35) and .55<(q[2]-q[0])/max(1,v[2]-v[0])<1.8]
            if not o: continue
            q=max(o,key=lambda q: min(q[2],v[2])-max(q[0],v[0]))
            if any(inside(x,q) for x in found[b]['plates']): continue
            for x in [x for x in found[a]['plates'] if inside(x,v)]:
                f=lambda t,i: q[i]+(t-v[i])/max(1,v[i+2]-v[i])*(q[i+2]-q[i]); g=.12*(q[2]-q[0])*.5; found[b]['plates'].append([round(f(x[0],0)-g),round(f(x[1],1)-g*.6),round(f(x[2],0)+g),round(f(x[3],1)+g*.6)]); add+=1
m=0
for k in K:
    im=cv2.imread(f'{D}u/{k:05d}.jpg'); ch=False
    for x0,y0,x1,y1 in found[k]['plates']+found[k]['heads']:
        gx,gy=2+.06*(x1-x0),2+.12*(y1-y0); x0,y0,x1,y1=int(max(0,x0-gx)),int(max(0,y0-gy)),int(min(W,x1+gx)),int(min(im.shape[0],y1+gy)); r=im[y0:y1,x0:x1]
        if r.size==0: continue
        s=cv2.resize(r,(max(1,(x1-x0)//16),max(1,(y1-y0)//12)),interpolation=cv2.INTER_AREA); im[y0:y1,x0:x1]=cv2.resize(s,(x1-x0,y1-y0),interpolation=cv2.INTER_LINEAR); m+=1; ch=True
    if ch and not LOOK: cv2.imwrite(f'{D}u/{k:05d}.jpg',im,[1,97])
json.dump(found,open(D+('private-left.json' if LOOK else 'private2.json'),'w')); print(c,'places',m,'taken over from neighbours',add,'pictures with plates',sum(bool(v['plates']) for v in found.values()),round(time.time()-t0),'s')
