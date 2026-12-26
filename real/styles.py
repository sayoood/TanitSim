"""Weather and light for a filmed street: the picture model repaints real pictures of the drive, then every point of the world learns one more colour per look.
Shapes stay as filmed, so signs, kerbs and lane marks cannot move, and a look is the same from every side.
python styles.py paint <clip> [look ...] [extra=g]     -> <work>/<clip>/styles/<look>/<number>.jpg; extra: also a spread of the painted views beyond the film (folder of grow.py)
python styles.py learn <clip> <world> <actors> [look ...] [extra=g]  -> <work>/<clip>/<world>/styles.pt"""
import sys, os, json, time, math, random, numpy as np, torch, cv2, torch.nn.functional as F
from common import *
# from=<folder>: pictures painted by another model instead (list.json: film pictures by number, new streets by camera; all of one size, cut out of the film picture at box)
cmd,c=sys.argv[1:3]; D=WORK+c+'/'; LOOKS=['sun','evening','night','rain','snow','autumn']; CUT=dict(city=790,village=790)[c]; w,h=1248,512; FROM=next((a[5:] for a in sys.argv if a.startswith('from=')),None); LIST=json.load(open(FROM+'/list.json')) if FROM else None; BOX=(0,0,W,CUT); SV=(VW,VH,VF,.44)
if LIST: w,h=LIST['size']; BOX=LIST['box']; SV=(w,h,LIST['f'],LIST['cy'])
z=np.load(D+'scene.npz'); keys=z['keys']; n=len(keys); args=[a for a in sys.argv[3:] if '=' not in a]; EX=next((a[6:] for a in sys.argv if a.startswith('extra=')),None)
# painted views beyond the film, so that side streets get real night or snow and not only another tint
BEY=spread([v for v in json.load(open(f'{D}{EX}/views.json')) if os.path.exists(f"{D}{EX}/{v['name']}-join.png")],36) if EX else []
def file(look,i): return f"{FROM}/{look}/{keys[i]:05d}.png" if FROM else f'{D}styles/{look}/{keys[i]:05d}.jpg'
def chosen():
    if LIST: return [int(np.flatnonzero(keys==k)[0]) for k in LIST['film']]
    # about one picture every 7 m, never two at the same place
    C=z['C']; s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(C,axis=0),axis=1))]; o=[0]
    for i in range(n):
        if s[i]-s[o[-1]]>s[-1]/52: o.append(i)
    return o
if cmd=='paint':
    from PIL import Image
    from paint import Painter
    p=Painter(); t0=time.time()
    for look in args or LOOKS:
        os.makedirs(D+'styles/'+look,exist_ok=True); first=None
        for i in chosen():
            q=f'{D}styles/{look}/{keys[i]:05d}.jpg'
            im=Image.open(f'{D}u/{keys[i]:05d}.jpg').crop((0,0,W,CUT)).resize((w,h),Image.LANCZOS)
            if not os.path.exists(q): p.paint([im],look,w,h,7).save(q,quality=95)
        for v in BEY:
            q=f"{D}styles/{look}/{EX}-{v['name']}.jpg"
            if not os.path.exists(q): p.paint([Image.open(f"{D}{EX}/{v['name']}-join.png").convert('RGB')],look,VW,VH,7).save(q,quality=95)
        print(c,look,len(os.listdir(D+'styles/'+look)),round(time.time()-t0),'s',flush=True)
if cmd=='learn':
    from gsplat import rasterization
    import lpips
    world,actors=args[:2]; dev='cuda'; Wd=torch.load(D+world+'/world.pt',map_location=dev,weights_only=False); s=Wd['splats']; lim=Wd.get('limit'); sky0=Wd['sky']; A=torch.load(D+actors+'/actors.pt',map_location=dev,weights_only=False) if actors!='-' else None; LP=lpips.LPIPS(net='vgg',verbose=False).to(dev)
    K=torch.tensor(z['K'],dtype=torch.float32,device=dev).clone(); fx=w/(BOX[2]-BOX[0]); fy=h/(BOX[3]-BOX[1]); K[0,2]-=BOX[0]; K[1,2]-=BOX[1]; K[0]*=fx; K[1]*=fy; R=torch.tensor(z['R'],dtype=torch.float32,device=dev); t=torch.tensor(z['t'],dtype=torch.float32,device=dev); pose=Wd['pose']
    def rod(v): a=v.norm()+1e-12; k=v/a; Kx=torch.stack([torch.stack([v.new_zeros(()),-k[2],k[1]]),torch.stack([k[2],v.new_zeros(()),-k[0]]),torch.stack([-k[1],k[0],v.new_zeros(())])]); return torch.eye(3,device=dev)+torch.sin(a)*Kx+(1-torch.cos(a))*Kx@Kx
    def view(i): r=rod(pose[i,:3]); V=torch.eye(4,device=dev); V[:3,:3]=r@R[i]; V[:3,3]=r@t[i]+pose[i,3:]*20; return V
    yy,xx=torch.meshgrid(torch.arange(h,device=dev)+.5,torch.arange(w,device=dev)+.5,indexing='ij'); ray=torch.stack([(xx-K[0,2])/K[0,0],(yy-K[1,2])/K[1,1],torch.ones_like(xx)],-1); ray=ray/ray.norm(dim=-1,keepdim=True)
    BW,BH,BF,BY_=SV; KB=torch.tensor([[BF,0,BW/2],[0,BF,BH*BY_],[0,0,1.]],device=dev); yb,xb=torch.meshgrid(torch.arange(BH,device=dev)+.5,torch.arange(BW,device=dev)+.5,indexing='ij'); rayb=F.normalize(torch.stack([(xb-KB[0,2])/BF,(yb-KB[1,2])/BF,torch.ones_like(xb)],-1),dim=-1)
    def skyof(sky,V,ray=ray): d=ray@V[:3,:3]; return F.grid_sample(sky,torch.stack([torch.atan2(d[...,0],d[...,1])/math.pi,-torch.asin(d[...,2].clamp(-1,1))/(math.pi/2)],-1)[None],align_corners=False,padding_mode='border')[0].permute(1,2,0)
    # road users of picture i, placed as in actors.py
    def qmul(a,b): w1,x1,y1,z1=a.unbind(-1); w2,x2,y2,z2=b.unbind(-1); return torch.stack([w1*w2-x1*x2-y1*y2-z1*z2,w1*x2+x1*w2+y1*z2-z1*y2,w1*y2-x1*z2+y1*w2+z1*x2,w1*z2+x1*y2-y1*x2+z1*w2],-1)
    if A is not None: a_=A['splats']; oid=a_['oid'].round().long()
    def users(i):
        q=torch.nonzero(A['seen'][oid,i])[:,0]; j=oid[q]; p=a_['means'][q]+(a_['bend1'][q]*A['swing'][j,i,:1]+a_['bend2'][q]*A['swing'][j,i,1:])*A['alive'][j][:,None]; a=A['yaw'][j,i]; pt=A['pitch'][j,i]; ca,sa,cp,sp=torch.cos(a),torch.sin(a),torch.cos(pt),torch.sin(pt); x=p[:,0]*cp-p[:,2]*sp; zz=p[:,0]*sp+p[:,2]*cp
        return torch.stack([x*ca-p[:,1]*sa,x*sa+p[:,1]*ca,zz],-1)+A['place'][j,i],qmul(qmul(torch.stack([torch.cos(a/2),a*0,a*0,torch.sin(a/2)],-1),torch.stack([torch.cos(pt/2),pt*0,-torch.sin(pt/2),pt*0],-1)),F.normalize(a_['quats'][q],dim=-1)),q
    base=(s['sh0']*.28209479+.5).clamp(0,1); ab=(a_['sh0']*.28209479+.5).clamp(0,1) if A is not None else None; geo=(s['means'],s['quats'],torch.exp(s['scales']),torch.sigmoid(s['opacities'])); hood=torch.tensor(cv2.resize(cv2.imread(D+'uhood.png',0)[BOX[1]:BOX[3],BOX[0]:BOX[2]],(w,h),interpolation=cv2.INTER_NEAREST)>0,device=dev); glass=cv2.imread(D+'glass-mask.png',0) if os.path.exists(D+'glass-mask.png') else None
    out={}; f=D+world+'/styles.pt'; out=torch.load(f) if os.path.exists(f) else {}; rep={}
    gnd=np.load(D+'ground.npz')
    for look in args[2:] or [q for q in LOOKS if os.path.isdir(D+'styles/'+q)]:
        ids=[i for i in chosen() if os.path.exists(file(look,i))]; held=ids[4::9] if not LIST or LIST.get('test',1) else []; seen_=ids[4::9]; tr=[i for i in ids if i not in held]; size_=lambda a,b: a if a.shape[1]==b[0] and a.shape[0]==b[1] else cv2.resize(a,tuple(b),interpolation=cv2.INTER_AREA); gt={i:torch.from_numpy(cv2.cvtColor(size_(cv2.imread(file(look,i)),(w,h)),cv2.COLOR_BGR2RGB)) for i in ids}
        # start: the colour change of the whole picture (3x4 matrix), then every point on its own; what no picture shows keeps the common change
        src=torch.cat([torch.from_numpy(cv2.cvtColor(cv2.resize(cv2.imread(f'{D}u/{keys[i]:05d}.jpg')[BOX[1]:BOX[3],BOX[0]:BOX[2]],(156,64),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2RGB)).reshape(-1,3) for i in tr]).to(dev).float()/255; dst=torch.cat([torch.from_numpy(cv2.resize(gt[i].numpy(),(156,64),interpolation=cv2.INTER_AREA)).reshape(-1,3) for i in tr]).to(dev).float()/255; X=torch.cat([src,torch.ones(len(src),1,device=dev)],1); M_=torch.linalg.lstsq(X,dst).solution
        by=[v for v in BEY if os.path.exists(f"{D}styles/{look}/{EX}-{v['name']}.jpg")]; gb=[torch.from_numpy(cv2.cvtColor(cv2.imread(f"{D}styles/{look}/{EX}-{v['name']}.jpg"),cv2.COLOR_BGR2RGB)) for v in by]; VB=[]
        if LIST: by=[v for v in LIST['streets'] if os.path.exists(f"{FROM}/{look}/{v['name']}.png")]; gb=[torch.from_numpy(cv2.cvtColor(size_(cv2.imread(f"{FROM}/{look}/{v['name']}.png"),(w,h)),cv2.COLOR_BGR2RGB)) for v in by]
        for v in by: M3,Xc=imagined(v,gnd) if not LIST else (np.array(v['M']),np.array(v['X'])); q=np.eye(4); q[:3,:3]=M3; q[:3,3]=-M3@Xc; VB.append(torch.tensor(q,dtype=torch.float32,device=dev))
        lb=torch.nn.Parameter(torch.zeros(max(len(by),1),6,device=dev))
        start=lambda b: (torch.cat([b,torch.ones(len(b),1,device=dev)],1)@M_).clamp(.01,.99)
        col=torch.nn.Parameter(torch.logit(start(base))); c0=col.detach().clone(); acol=torch.nn.Parameter(torch.logit(start(ab))) if A is not None else None; sk=torch.nn.Parameter((torch.cat([sky0[0].permute(1,2,0).clamp(0,1).reshape(-1,3),torch.ones(512*2048,1,device=dev)],1)@M_).clamp(.01,.99).reshape(512,2048,3).permute(2,0,1)[None].clone()); lk=torch.nn.Parameter(torch.zeros(n,6,device=dev))
        op=torch.optim.Adam([{'params':[col]+([acol] if A is not None else []),'lr':2.5e-2},{'params':[sk],'lr':6e-3},{'params':[lk,lb],'lr':2e-3}],eps=1e-15); order=[]; t0=time.time(); N=1500 if not by else 2400
        def render(i):
            V=view(i); G=list(geo); G[3]=G[3]*limit(G[0],V,lim); cc=torch.sigmoid(col)
            if A is not None: X,q,sel=users(i); G=[torch.cat([a,b]) for a,b in zip(G,(X,q,torch.exp(a_['scales'][sel]),torch.sigmoid(a_['opacities'][sel])))]; cc=torch.cat([cc,torch.sigmoid(acol)[sel]])
            G[3]=G[3]*front(G[0],V,K,w,h)
            r,a,_=rasterization(*G,cc,V[None],K[None],w,h,packed=False,near_plane=.2,far_plane=1e4,rasterize_mode='antialiased'); return (r[0]+(1-a[0])*skyof(sk,V).clamp(0,1))*torch.exp(lk[i,:3])+lk[i,3:]
        def beyond(k):
            V=VB[k]; G=list(geo); G[3]=G[3]*limit(G[0],V,lim)*front(G[0],V,KB,BW,BH); r,a,_=rasterization(*G,torch.sigmoid(col),V[None],KB[None],BW,BH,packed=False,near_plane=.2,far_plane=1e4,rasterize_mode='antialiased'); return (r[0]+(1-a[0])*skyof(sk,V,rayb).clamp(0,1))*torch.exp(lb[k,:3])+lb[k,3:]
        ins=[f"{FROM}/{look}/{v['name']}-inside.png" if LIST else '' for v in by]; clear=[torch.from_numpy(cv2.erode((cv2.resize(cv2.imread(q,0),(BW,BH),interpolation=cv2.INTER_NEAREST)>250).astype(np.uint8),np.ones((9,9)),borderValue=1)).to(dev).float()[...,None] if os.path.exists(q) else torch.ones(BH,BW,1,device=dev) for q in ins]  # parts that a moved picture does not show
        for it in range(1,N+1):
            if not order: order=tr+[('b',k) for k in range(len(by))]; random.shuffle(order)
            i=order.pop(); far=isinstance(i,tuple); im=beyond(i[1]) if far else render(i); g=(gb[i[1]] if far else gt[i]).to(dev).float()/255; m=clear[i[1]] if far else (~hood)[...,None].float(); l1=((im-g).abs()*m).mean(); y0=random.randint(0,im.shape[0]-384); x0=random.randint(0,w-512); lp=LP((im*m)[y0:y0+384,x0:x0+512].permute(2,0,1)[None]*2-1,(g*m)[y0:y0+384,x0:x0+512].permute(2,0,1)[None]*2-1).mean()
            loss=l1+.12*lp+.004*(col-c0).abs().mean()+.05*((lk**2).mean()+(lb**2).mean()); loss.backward(); op.step(); op.zero_grad(set_to_none=True)
            for q in op.param_groups: q['lr']*=.03**(1/N)
        with torch.no_grad():
            e=[]
            for i in held or seen_:
                im=render(i).clamp(0,1); g=gt[i].to(dev).float()/255; e.append((-10*math.log10((((im-g)**2)[~hood]).mean().item()),LP(im.permute(2,0,1)[None]*2-1,g.permute(2,0,1)[None]*2-1).item()))
                if i in (held or seen_)[:4]: cv2.imwrite(f'{D}{world}/look-{look}-{keys[i]:05d}.jpg',cv2.cvtColor((torch.cat([g,im],1)*255).byte().cpu().numpy(),cv2.COLOR_RGB2BGR),[1,92])
            for k in range(0,len(by),12): cv2.imwrite(f'{D}{world}/look-{look}-b{k:02d}.jpg',cv2.cvtColor((torch.cat([gb[k].to(dev).float()/255,beyond(k).clamp(0,1)],1)*255).byte().cpu().numpy(),cv2.COLOR_RGB2BGR),[1,92])
        rep[look]=dict(left_out=bool(held),pictures=len(tr),streets=len(by),psnr=round(float(np.mean([q[0] for q in e])),2),lpips=round(float(np.mean([q[1] for q in e])),3)); print(c,look,rep[look],round(time.time()-t0),'s',flush=True)
        out[look]=dict(world=torch.sigmoid(col.detach()).cpu(),users=torch.sigmoid(acol.detach()).cpu() if A is not None else None,sky=sk.detach().cpu()); torch.save(out,f)
    json.dump(rep,open(D+world+'/styles.json','w'),indent=1)
