"""Two measurements of build 0.110 against photographs. Run with python -I.

  detect  YOLOX-S (COCO, Apache 2.0) on matched before/after views
  compare DINOv2-small features and image statistics against reference photos

usage: realism110.py detect  yolox_s.onnx folder before:after [orig:refs]
       realism110.py compare dinov2.onnx folder photo_folder
"""
import sys,glob,os
import numpy as np,onnxruntime as ort
from PIL import Image

names={0:'person',1:'bicycle',2:'car',3:'motorcycle',5:'bus',7:'truck',9:'traffic light'}
def run(path):
    im=Image.open(path).convert('RGB');out=[]
    # Two overlapping square tiles keep distant actors at a usable size.
    W,H=im.size
    for x0 in (0,W-H) if W>H else (0,):
        t=im.crop((x0,0,x0+H,H)).resize((N,N),Image.BILINEAR);x=np.asarray(t)[:,:,::-1].astype(np.float32).transpose(2,0,1)[None]
        p=sess.run(None,{inp.name:x})[0][0]
        g=[];s=[]
        for st in (8,16,32):
            n=N//st;yy,xx=np.mgrid[:n,:n];g.append(np.stack([xx,yy],-1).reshape(-1,2));s.append(np.full(n*n,st))
        g=np.concatenate(g);s=np.concatenate(s)[:,None]
        c=(p[:,:2]+g)*s;wh=np.exp(p[:,2:4])*s;sc=p[:,4:5]*p[:,5:];k=sc.argmax(1);v=sc.max(1)
        m=v>.10;f=H/N
        for (cx,cy),(w,h),a,b in zip(c[m],wh[m],k[m],v[m]):
            if a in names:out.append([(cx-w/2)*f+x0,(cy-h/2)*f,(cx+w/2)*f+x0,(cy+h/2)*f,float(b),int(a)])
    out.sort(key=lambda r:-r[4]);keep=[]
    for r in out:
        if all(iou(r,q)<.5 or (r[5]!=q[5]and not{r[5],q[5]}<={2,5,7}) for q in keep):keep.append(r)
    return keep
def iou(a,b):
    w=max(0,min(a[2],b[2])-max(a[0],b[0]));h=max(0,min(a[3],b[3])-max(a[1],b[1]));i=w*h
    return i/((a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-i+1e-9)
def detect():
    global sess,inp,N
    sess=ort.InferenceSession(sys.argv[2]);inp=sess.get_inputs()[0];N=inp.shape[2]
    folder,pairs=sys.argv[3],sys.argv[4:];tot={}
    for pair in pairs:
        a,b=pair.split(':')
        for f in sorted(glob.glob(folder+'/'+a+'-*.jpg')):
            g=os.path.join(folder,b+'-'+os.path.basename(f)[len(a)+1:])
            if not os.path.exists(g):continue
            A,B=run(f),run(g);r=[]
            for D in (A,B):
                veh=[d for d in D if d[5] in(2,5,7)];ppl=[d for d in D if d[5] in(0,1)]
                r+= [sum(d[4]>.3 for d in veh),sum(d[4]>.5 for d in veh),sum(d[4] for d in veh),sum(d[4]>.3 for d in ppl)]
            tot.setdefault('all',[]).append(r);print(os.path.basename(f)[len(a)+1:-4].ljust(22),'veh>.3 %d -> %d   veh>.5 %d -> %d   sum %.2f -> %.2f   people>.3 %d -> %d'%(r[0],r[4],r[1],r[5],r[2],r[6],r[3],r[7]))
    t=np.array(tot['all']).sum(0);print('TOTAL',np.round(t,2).tolist())

def compare():
    s=ort.InferenceSession(sys.argv[2]);ev=sys.argv[3];refs=sorted(glob.glob(sys.argv[4]+'/*.webp'),key=lambda p:int(os.path.basename(p).split('.')[0]))
    mean=np.array([.485,.456,.406]);std=np.array([.229,.224,.225])
    def load(p):
        im=Image.open(p).convert('RGB');W,H=im.size;return im
    def crops(im):
        W,H=im.size;k=min(W,H);return [im.crop((x,0,x+k,k)) for x in ([0,(W-k)//2,W-k] if W>H else [0])]
    def feat(im):
        out=[]
        for c in crops(im):
            x=((np.asarray(c.resize((224,224),Image.BICUBIC))/255.-mean)/std).transpose(2,0,1)[None].astype(np.float32)
            h=s.run(None,{s.get_inputs()[0].name:x})[0][0];f=np.concatenate([h[0],h[1:].mean(0)]);out.append(f/np.linalg.norm(f))
        f=np.mean(out,0);return f/np.linalg.norm(f)
    def stats(im):
        a=np.asarray(im.resize((960,512),Image.LANCZOS)).astype(float);l=a@[.2126,.7152,.0722];mx,mn=a.max(2),a.min(2)
        cb,cr=a[:,:,2]-l,a[:,:,0]-l
        g=np.abs(np.diff(l,axis=1)).ravel()
        return np.r_[np.percentile(l,[1,5,25,50,75,95])/255,np.hypot(cb,cr).mean()/60,((mx-mn)/(mx+1)).mean(),np.percentile(g,[50,90])/40]
    R=[feat(load(p)) for p in refs];Q=[stats(load(p)) for p in refs]
    # photograph numbers by condition: 1-5 day in town, 6-7 alpine winter, 8 sodium night
    want={'overcast':[2,3,5,1,4],'winter':[2,3,5,1,4],'setts':[2,3,5,1,4],'street':[2,3,5,1,4],'autumn':[1,3,5],'alpine':[6,7],'snowtown':[6,7],'lane':[6,7],'sodium':[8]}
    rows=[]
    for n,ids in want.items():
        r=[]
        for tag in('orig','refs'):
            im=load(f'{ev}/{tag}-ref-{n}.jpg');f,q=feat(im),stats(im)
            r+=[np.mean([f@R[i-1] for i in ids]),np.mean([np.abs(q-Q[i-1]).mean() for i in ids])]
        rows.append(r);print(n.ljust(10),'DINO similarity %.3f -> %.3f   statistics distance %.3f -> %.3f'%(r[0],r[2],r[1],r[3]))
    m=np.mean(rows,0);print('MEAN      ','%.3f -> %.3f   %.3f -> %.3f'%(m[0],m[2],m[1],m[3]))
    P=[R[i]@R[j] for i in range(8) for j in range(i)];print('photo to photo similarity: mean %.3f, town by day %.3f'%(np.mean(P),np.mean([R[i]@R[j] for i in range(5) for j in range(i)])),' photo to photo statistics, town by day %.3f'%np.mean([np.abs(Q[i]-Q[j]).mean() for i in range(5) for j in range(i)]))

{'detect':detect,'compare':compare}[sys.argv[1]]()
