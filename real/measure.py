"""How close is the replay in the page to the film? Compares pictures of the page (real/shoot.mjs) with the straightened film pictures.
python measure.py <clip> list [n]   writes a list of n film pictures that were never used for anything  ->  <work>/<clip>/unseen.json
python measure.py <clip> score <folder with pictures> [world]  ->  fidelity.json (PSNR, SSIM, LPIPS over everything outside the bonnet, and the same vehicles found?)"""
import sys, json, math, numpy as np
from common import *
c,step=sys.argv[1:3]; D=WORK+c+'/'; z=np.load(D+'scene.npz'); keys=z['keys']; tm=z['time']-z['time'][0]
if step=='list':
    # film pictures between the used ones: they were never used for the world, the road users or the fine structure
    f=json.load(open(D+'film.json')); q=[(t,p) for t,p in zip(f['t'],f['file']) if p.startswith('ub/')]; q=q[7::max(1,len(q)//int(sys.argv[3]) if len(sys.argv)>3 else 16)]; json.dump([dict(name=p[3:-4],file=p,t=t) for t,p in q],open(D+'unseen.json','w')); print(len(q),'unseen pictures')
else:
    import cv2, torch, torch.nn.functional as F, lpips; dev='cuda'; L=lpips.LPIPS(net='alex',verbose=False).to(dev); folder=sys.argv[3]+'/'; hood=torch.tensor(cv2.imread(D+'uhood.png',0)>0,device=dev); hood=F.max_pool2d(hood.float()[None,None],25,1,12)[0,0]>0; g=torch.tensor([math.exp(-(x-5)**2/4.5) for x in range(11)],device=dev); g=g/g.sum(); rows=[]
    blur=lambda x: F.conv2d(F.conv2d(x,g.view(1,1,1,11).expand(3,1,1,11),padding=(0,5),groups=3),g.view(1,1,11,1).expand(3,1,11,1),padding=(5,0),groups=3)
    def ssim(a,b): ma,mb=blur(a),blur(b); return ((2*ma*mb+1e-4)*(2*(blur(a*b)-ma*mb)+9e-4)/((ma*ma+mb*mb+1e-4)*(blur(a*a)-ma*ma+blur(b*b)-mb*mb+9e-4)))
    rd=lambda p: torch.tensor(cv2.cvtColor(cv2.imread(p),cv2.COLOR_BGR2RGB),device=dev).permute(2,0,1).float()[None]/255
    try:
        from transformers import AutoImageProcessor, DFineForObjectDetection; NAME='ustc-community/dfine-xlarge-obj2coco'; pr=AutoImageProcessor.from_pretrained(NAME); net=DFineForObjectDetection.from_pretrained(NAME).to(dev).eval()
        def find(p):
            im=cv2.cvtColor(cv2.imread(p),cv2.COLOR_BGR2RGB); im[hood.cpu().numpy()]=60
            with torch.inference_mode(): o=net(**pr(images=im,return_tensors='pt').to(dev)); r=pr.post_process_object_detection(o,target_sizes=[im.shape[:2]],threshold=.4)[0]
            G=dict(car='vehicle',truck='vehicle',bus='vehicle',person='person',bicycle='bike',motorcycle='bike'); G['traffic light']='light'; G['stop sign']='sign'
            return [(G[net.config.id2label[int(l)]],s.item(),b.cpu().numpy()) for l,s,b in zip(r['labels'],r['scores'],r['boxes']) if net.config.id2label[int(l)] in G]
    except Exception as e: print('no detector',str(e)[:100]); find=None
    def iou(a,b): w=max(0,min(a[2],b[2])-max(a[0],b[0])); h=max(0,min(a[3],b[3])-max(a[1],b[1])); return w*h/((a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-w*h+1e-9)
    hit={}; ov=[]
    for q in json.load(open(D+'unseen.json')):
        a,b=rd(folder+q['name']+'.jpg'),rd(D+q['file']); m=(~hood)[None,None].float(); m[...,:6,:]=0; m[...,:6]=0; m[...,-6:]=0; e=((a-b)**2*m).sum()/m.sum()/3; s=(ssim(a,b)*m).sum()/m.sum()/3
        with torch.no_grad(): lp=L(a*m*2-1,b*m*2-1).item()
        rows.append((q['name'],-10*math.log10(e.item()),s.item(),lp))
        if find:
            A,B=find(folder+q['name']+'.jpg'),find(D+q['file'])
            for k,sc,bx in B:
                if sc<.5 or (bx[2]-bx[0])*(bx[3]-bx[1])<500: continue
                v=max([iou(bx,y) for kk,_,y in A if kk==k] or [0]); h=hit.setdefault(k,[0,0,0]); h[0]+=1; h[1]+=int(v>.5); ov.append(v) if v>.5 else 0
            for k,sc,bx in A:
                if sc>=.5 and (bx[2]-bx[0])*(bx[3]-bx[1])>=500 and max([iou(bx,y) for kk,_,y in B if kk==k] or [0])<.5: hit.setdefault(k,[0,0,0])[2]+=1
    r=np.array([x[1:] for x in rows]); out=dict(clip=c,pictures=len(rows),psnr=round(float(r[:,0].mean()),2),ssim=round(float(r[:,1].mean()),4),lpips=round(float(r[:,2].mean()),4),worst=min(rows,key=lambda x:x[1])[:2],found={k:dict(film=v[0],also=v[1],extra=v[2]) for k,v in hit.items()},overlap=round(float(np.mean(ov)),3) if ov else None); text=json.dumps(out,indent=1); open(D+'fidelity.json','w').write(text); print(text)
