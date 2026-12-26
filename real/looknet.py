"""Light and weather of one filmed street carried over to another, without a picture model and without sending anything away.
A small network sees pairs of one street (film picture and the same picture in another look) and learns how the colour of a place changes, given its colour, distance,
height above the road and sky. It answers with a colour matrix for every pixel (3 x 4 numbers): it can darken, tint, wet, whiten and light up, but it cannot move an edge or add a thing.
python looknet.py train <clip> <folder with looks and list.json> <distances of the street pictures, folder> <net.pt> [steps=7000] [hold=1]    hold=1: test on pictures left out, against one colour matrix per look
python looknet.py paint <clip> <net.pt> <out folder> [film=80] [streets=<dense folder>:36]    -> <out>/<look>/<picture>.png and <out>/list.json for styles.py learn from=<out>"""
import sys, os, json, math, random, time, numpy as np, cv2, torch, torch.nn as nn, torch.nn.functional as F
from common import *
cmd,c=sys.argv[1:3]; D=WORK+c+'/'; dev='cuda'; LOOKS=['sun','evening','night','rain','snow','autumn']; WW,HH=1344,576; random.seed(1); torch.manual_seed(1); z=np.load(D+'scene.npz'); keys=z['keys']; UP=float(np.load(D+'ground.npz')['camera'])
def rgb(f,size=None): im=cv2.cvtColor(cv2.imread(f),cv2.COLOR_BGR2RGB); return im if size is None or im.shape[1::-1]==size else cv2.resize(im,size,interpolation=cv2.INTER_AREA)
def pack(im,d,sky,rise,cam):
    """8 planes: colour, distance, height above the road, sky, line of sight up or down, 1 where a picture is"""
    d=np.where(sky>.5,300,np.clip(d,.5,300)).astype(np.float32); h=np.clip(cam+d*rise,-1,12); return np.concatenate([im.astype(np.float32)/255,np.stack([np.log(d)/5,np.where(sky>.5,1.2,h/10),sky,rise,np.ones_like(d)],-1).astype(np.float32)],-1).astype(np.float16)
def film(k,box):
    i=int(np.flatnonzero(keys==k)[0]); x0,y0,x1,y1=box; q=np.load(f'{D}depth/{k:05d}.npz'); up=z['R'][i][:,2]; f=float(z['K'][0,0]); y,x=np.mgrid[0:HH,0:WW]; u=x0+(x+.5)*(x1-x0)/WW; v=y0+(y+.5)*(y1-y0)/HH; rise=((u-z['K'][0,2])/f*up[0]+(v-z['K'][1,2])/f*up[1]+up[2]).astype(np.float32)
    g=lambda a: cv2.resize(a.astype(np.float32),(W,H),interpolation=cv2.INTER_LINEAR)[y0:y1,x0:x1]; s=lambda a: cv2.resize(a,(WW,HH),interpolation=cv2.INTER_AREA); return pack(s(rgb(f'{D}u/{k:05d}.jpg')[y0:y1,x0:x1]),s(g(q['depth'])),(s(g(q['sky']))>.5).astype(np.float32),rise,UP)
def street(v,npz,picture):
    q=np.load(npz); d=q['depth'].astype(np.float32); sky=(q['sky']>0).astype(np.float32) if 'sky' in q else (q['real'].astype(np.float32)<-.5).astype(np.float32); h,w=d.shape; M=np.array(v['M']); cy=v['cy']*v.get('h',HH); y,x=np.mgrid[0:h,0:w]; rise=((x+.5-w/2)/v['f']*M[0,2]+(y+.5-cy)/v['f']*M[1,2]+M[2,2]).astype(np.float32); return pack(rgb(picture,(w,h)),d,sky,rise,1.32)
class Block(nn.Module):
    def __init__(s,a,b): super().__init__(); s.n=nn.GroupNorm(8,a); s.a=nn.Conv2d(a,b,3,padding=1); s.b=nn.Conv2d(b,b,3,padding=1); s.m=nn.GroupNorm(8,b); s.e=nn.Linear(32,2*b); s.r=nn.Conv2d(a,b,1) if a!=b else nn.Identity(); nn.init.zeros_(s.e.weight); nn.init.zeros_(s.e.bias)
    def forward(s,x,e): y=s.m(s.a(F.silu(s.n(x)))); g,t=s.e(e)[...,None,None].chunk(2,1); return s.r(x)+s.b(F.silu(y*(1+g)+t))
class Net(nn.Module):
    def __init__(s,ch=(32,64,96,160,224)):
        super().__init__(); s.look=nn.Embedding(len(LOOKS),32); s.first=nn.Conv2d(8,ch[0],3,padding=1); s.down=nn.ModuleList([Block(a,b) for a,b in zip((ch[0],)+ch[:-1],ch)]); s.mid=Block(ch[-1],ch[-1]); s.up=nn.ModuleList([Block(a+b,b) for a,b in zip(ch[:0:-1],ch[-2::-1])]); s.last=nn.Conv2d(ch[0],12,3,padding=1); nn.init.zeros_(s.last.weight); nn.init.zeros_(s.last.bias); s.common=nn.Parameter(torch.cat([torch.eye(3),torch.zeros(3,1)],1).repeat(len(LOOKS),1,1))
    def forward(s,x,k):
        e=s.look(k); h=s.first(x); S=[]
        for i,b in enumerate(s.down): h=b(F.avg_pool2d(h,2) if i else h,e); S.append(h)
        h=s.mid(h,e); S.pop()
        for b in s.up: q=S.pop(); h=b(torch.cat([F.interpolate(h,q.shape[2:],mode='bilinear'),q],1),e)
        A=s.last(h).view(len(x),3,4,*x.shape[2:])*.5+s.common[k][...,None,None]; return (A[:,:,:3]*x[:,None,:3]).sum(2)+A[:,:,3]
def whole(net,x,k):
    h,w=x.shape[:2]; t=torch.from_numpy(x.astype(np.float32)).to(dev).permute(2,0,1)[None]; p=(-h%16,-w%16); t=F.pad(t,(0,p[1],0,p[0]),mode='replicate')
    with torch.no_grad(),torch.autocast('cuda',dtype=torch.float16): return net(t,torch.tensor([k],device=dev))[0,:,:h,:w].float().clamp(0,1)
if cmd=='train':
    import lpips
    src,dist,out,*rest=sys.argv[3:]; o=dict(steps=7000,hold=1); [o.__setitem__(a.split('=')[0],int(a.split('=')[1])) for a in rest]; L=json.load(open(src+'/list.json')); X={f'{k:05d}':film(k,L['box']) for k in L['film']}
    for v in L['streets']: q=dict(v,f=L['f'],cy=L['cy'],h=HH); X[v['name']]=street(q,f"{dist}/{v['name']}-new.npz",next(p for p in (f"{src}/../src2/{v['name']}.png",f"{src}/../src/{v['name']}.png") if os.path.exists(p)))
    Y={(n,l):(rgb(f'{src}/{l}/{n}.png',(WW,HH)),(cv2.resize(cv2.imread(f'{src}/{l}/{n}-inside.png',0),(WW,HH),interpolation=cv2.INTER_NEAREST)>250) if os.path.exists(f'{src}/{l}/{n}-inside.png') else None) for n in X for l in LOOKS if os.path.exists(f'{src}/{l}/{n}.png')}
    names=list(X); held=[n for i,n in enumerate(names) if i%7==3] if o['hold'] else []; hood=cv2.resize(cv2.imread(D+'uhood.png',0)[L['box'][1]:L['box'][3],L['box'][0]:L['box'][2]],(WW,HH),interpolation=cv2.INTER_NEAREST)>0; print('pictures',len(X),'pairs',len(Y),'left out',held,flush=True)
    ok={(n,l):(np.ones((HH,WW),bool) if m is None else m)&(~hood if n[0].isdigit() else True) for (n,l),(_,m) in Y.items()}; tr=[q for q in Y if q[0] not in held]; net=Net().to(dev); print('weights',sum(p.numel() for p in net.parameters())); LP=lpips.LPIPS(net='vgg',verbose=False).to(dev).eval().requires_grad_(False)
    # start: one colour matrix per look
    with torch.no_grad():
        for k,l in enumerate(LOOKS): a=np.concatenate([X[n][::8,::8,:3][ok[n,l][::8,::8]] for n,q in tr if q==l]).astype(np.float64); b=np.concatenate([Y[n,l][0][::8,::8][ok[n,l][::8,::8]] for n,q in tr if q==l])/255; net.common[k]=torch.tensor(np.linalg.lstsq(np.c_[a,np.ones(len(a))],b,rcond=None)[0].T,dtype=torch.float32)
    base=net.common.detach().clone(); op=torch.optim.AdamW(net.parameters(),lr=1e-3,weight_decay=1e-4); sch=torch.optim.lr_scheduler.OneCycleLR(op,1e-3,total_steps=o['steps'],pct_start=.1); sc=torch.amp.GradScaler('cuda'); t0=time.time(); log=[]; CH,CW=384,512
    for it in range(1,o['steps']+1):
        xs,ys,ms,ks=[],[],[],[]
        for n,l in random.sample(tr,4):
            s_=random.uniform(.55,1.25); h,w=min(HH,int(CH/s_)),min(WW,int(CW/s_)); y0,x0=random.randint(0,HH-h),random.randint(0,WW-w); cut=lambda a,m=cv2.INTER_LINEAR: cv2.resize(a[y0:y0+h,x0:x0+w],(CW,CH),interpolation=m); q=cut(X[n].astype(np.float32)); y_=cut(Y[n,l][0]).astype(np.float32)/255; m=cut(ok[n,l].astype(np.uint8),cv2.INTER_NEAREST)
            if random.random()<.5: q,y_,m=q[:,::-1],y_[:,::-1],m[:,::-1]
            q=q.copy(); q[...,:3]=np.clip(q[...,:3]*random.uniform(.88,1.12)*(1+np.random.uniform(-.03,.03,3)),0,1); q[...,4:5]+=random.uniform(-.02,.02); xs.append(q.transpose(2,0,1)); ys.append(y_.transpose(2,0,1).copy()); ms.append(m.copy()); ks.append(LOOKS.index(l))
        x,y,m=[torch.from_numpy(np.stack(a).astype(np.float32)).to(dev) for a in (xs,ys,ms)]; m=m[:,None]; k=torch.tensor(ks,device=dev)
        with torch.autocast('cuda',dtype=torch.float16): p=net(x,k)
        p=p.float(); l1=((p-y).abs()*m).mean(); lp=LP((p*m)*2-1,(y*m)*2-1).mean(); loss=l1+.25*lp; op.zero_grad(set_to_none=True); sc.scale(loss).backward(); sc.unscale_(op); nn.utils.clip_grad_norm_(net.parameters(),1.); sc.step(op); sc.update(); sch.step(); log.append((l1.item(),lp.item()))
        if it%500==0: a=np.mean(log[-500:],0); print(it,'difference',round(a[0]*255,1),'of 255, LPIPS',round(a[1],3),round(time.time()-t0),'s',flush=True)
    rep=dict(weights=sum(p.numel() for p in net.parameters()),pairs=len(tr),seconds=round(time.time()-t0),test={}); net.eval(); os.makedirs(os.path.dirname(out) or '.',exist_ok=True); sheet=[]
    for l in LOOKS:
        r=[]
        for n in held:
            if (n,l) not in Y: continue
            y=torch.from_numpy(Y[n,l][0]).to(dev).permute(2,0,1).float()/255; m=torch.from_numpy(ok[n,l]).to(dev)[None].float(); a=torch.from_numpy(X[n][...,:3].astype(np.float32)).to(dev); k=LOOKS.index(l); b=(a@base[k][:,:3].T+base[k][:,3]).permute(2,0,1).clamp(0,1); p=whole(net,X[n],k); r.append([float(((q-y).abs()*m).sum()/m.sum()/3*255) for q in (b,p)]+[float(LP((q*m)[None]*2-1,(y*m)[None]*2-1)) for q in (b,p)])
            if n==held[len(held)//2]: sheet.append(np.hstack([cv2.resize((q.permute(1,2,0).cpu().numpy()*255).astype(np.uint8)[...,::-1],(672,288),interpolation=cv2.INTER_AREA) for q in (b,p,y)]))
        if r: r=np.mean(r,0); rep['test'][l]=dict(matrix=round(r[0],1),net=round(r[1],1),matrix_lpips=round(r[2],3),net_lpips=round(r[3],3)); print(l,rep['test'][l],flush=True)
    if sheet: cv2.imwrite(out[:-3]+'.jpg',np.vstack(sheet),[1,90])
    torch.save(dict(net=net.state_dict(),report=rep,tone=float(np.median([np.median(q[...,:3][q[...,5]>.5]) for q in X.values() if (q[...,5]>.5).any()]))),out); json.dump(rep,open(out[:-3]+'.json','w'),indent=1)
if cmd=='paint':
    pt,out,*rest=sys.argv[3:]; o=dict(film='80',streets=''); [o.__setitem__(*a.split('=',1)) for a in rest]; q=torch.load(pt,map_location=dev,weights_only=False); net=Net().to(dev).eval(); net.load_state_dict(q['net']); C=z['C']; s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(C,axis=0),axis=1))]; cut=(np.flatnonzero((cv2.imread(D+'uhood.png',0)>0).mean(1)<.03).max()+1) if os.path.exists(D+'uhood.png') else 790; bh=min(int(cut),790); bw=int(round(bh*WW/HH)); bw=min(bw,1880); bh=int(round(bw*HH/WW)); box=[(W-bw)//2,2,(W-bw)//2+bw,2+bh]; pick=[int(np.argmin(np.abs(s-a))) for a in np.linspace(0,s[-1],int(o['film']))]; X={f'{keys[i]:05d}':film(int(keys[i]),box) for i in dict.fromkeys(pick)}; S=[]
    tone=float(np.median([np.median(a[...,:3][a[...,5]>.5]) for a in X.values() if (a[...,5]>.5).mean()>.02])); gain=q['tone']/tone; print('brightness of the sky',round(tone,3),'there',round(q['tone'],3),'gain',round(gain,3))
    if o['streets']:
        f,m=o['streets'].split(':'); V=json.load(open(f'{D}{f}/views.json')); V=[V[int(i)] for i in np.linspace(2,len(V)-3,max(int(m),min(24,len(V)-4)))]
        os.makedirs(out+'/base',exist_ok=True)
        for v in V:
            a=street(v,v['picture'][:-4]+'.npz',v['picture']); y0=int(round(v['cy']*v['h']-.46*HH)); X[v['name']]=a[y0:y0+HH]; S.append({k:v[k] for k in ('name','M','X')}); b=X[v['name']].astype(np.float32)
            cv2.imwrite(f"{out}/base/{v['name']}.png",cv2.cvtColor((b[...,:3]*255+.5).astype(np.uint8),cv2.COLOR_RGB2BGR)); np.savez_compressed(f"{out}/base/{v['name']}.npz",depth=np.exp(b[...,3]*5).astype(np.float16),sky=b[...,5]>.5)
    for k,l in enumerate(LOOKS):
        os.makedirs(f'{out}/{l}',exist_ok=True)
        for n,a in X.items(): a=a.copy(); a[...,:3]=np.clip(a[...,:3].astype(np.float32)*gain,0,1); cv2.imwrite(f'{out}/{l}/{n}.png',cv2.cvtColor((whole(net,a,k).permute(1,2,0).cpu().numpy()*255+.5).astype(np.uint8),cv2.COLOR_RGB2BGR))
        print(c,l,len(X),'pictures',flush=True)
    json.dump(dict(size=[WW,HH],box=box,f=850.,cy=.46,film=[int(n) for n in X if n.isdigit()],streets=S,test=0),open(out+'/list.json','w'))
