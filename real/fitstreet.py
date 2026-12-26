"""New streets learned from many pictures that agree with each other (dense.py): pieces of quilt.py that a picture contradicts or replaces go, points grow from the pictures, then all is fitted together.
python fitstreet.py <clip> <filmed world> <world out> <start state (build.py start)> <dense folder> [steps=5000] [cap=6e6] [thick=6]   <dense folder>/views.json, <name>.png, <name>.npz (depth, real, film)"""
import sys, os, json, time, subprocess, numpy as np, torch, cv2
from common import *
from quilt import STREETS, HALF, plan
from fitdepth import sky_of, ground
from sky import filled
c,base,out,start,folder,*rest=sys.argv[1:]; o=dict(steps=5000,cap=6e6,thick=6.,rounds=3)
for a in rest: k,v=a.split('='); o[k]=type(o[k])(float(v))
D=WORK+c+'/'; Q=D+folder+'/'; V=json.load(open(Q+'views.json')); ZONE={q:i+1 for i,q in enumerate(STREETS[c])}; tmp=Q+'state.pt'; t0=time.time(); dev='cuda'
class Server:
    def __init__(s): s.p=subprocess.Popen(['F:/tmp/tanitsim/gsenv/Scripts/python.exe','-W','ignore','growgl.py',c,base],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,encoding='utf8',errors='replace'); print('drawing',s.read(),flush=True)
    def read(s):
        for l in s.p.stdout:
            if l.startswith('@'):
                a=json.loads(l[1:])
                if 'error' in a: raise RuntimeError(a['error'])
                return a
            print('  ',l.rstrip()[:300],flush=True)
        raise RuntimeError('the drawing program ended')
    def ask(s,**q): s.p.stdin.write(json.dumps(q)+'\n'); s.p.stdin.flush(); r=s.read(); print(round((time.time()-t0)/60,1),'min',q.get('do'),r,flush=True); return r
SK=torch.load(D+base+'/world.pt',map_location='cpu',weights_only=False)['sky']; SK=torch.tensor(filled(SK,c,np.load(D+'scene.npz'))[0]).permute(2,0,1)[None].float()
def heaven(v):
    """the sky of the world in this view: one sky for all pictures"""
    w,h=v['w'],v['h']; y,x=np.mgrid[0:h,0:w].astype(np.float32); d=np.stack([(x+.5-w/2)/v['f'],(y+.5-h*v['cy'])/v['f'],np.ones_like(x)],-1)@np.array(v['M'],np.float32); d/=np.linalg.norm(d,axis=-1,keepdims=True); g=np.stack([np.arctan2(d[...,0],d[...,1])/np.pi,-np.arcsin(d[...,2].clip(-1,1))/(np.pi/2)],-1).astype(np.float32); return (torch.nn.functional.grid_sample(SK,torch.tensor(g)[None],align_corners=False,padding_mode='border')[0].permute(1,2,0).clamp(0,1).numpy()*255)
def open_sky(im,z,own,v):
    """sky of a finished view: what the painter called sky, calm pale areas that belong to it, pale rims and small loose scraps in it"""
    h,w=own.shape; m=np.array(v['M']); hor=h*v['cy']+v['f']*np.tan(np.arcsin(m[2,2])); s=(own<-.5)|sky_of(np.ascontiguousarray(im[...,::-1]),np.where(own<-.5,300,z),hor); y=np.mgrid[0:h,0:w][0]; f=im.astype(np.float32); pale=(f.min(2)>150)&(f.max(2)-f.min(2)<26)&(y<hor+2)
    for _ in range(3): s|=(cv2.dilate(s.astype(np.uint8),np.ones((3,3)))>0)&pale
    # pale bluish or very far patches that touch the sky: pieces of another picture's sky
    e=cv2.GaussianBlur(cv2.morphologyEx(f.mean(2),cv2.MORPH_GRADIENT,np.ones((3,3))),(0,0),2); q=cv2.GaussianBlur(f,(0,0),2); cand=(q.min(2)>140)&(e<9)&(y<hor+2)&((z>50)|(q[...,2]-q[...,0]>7))&~s; n,lab=cv2.connectedComponents(cand.astype(np.uint8)); near=np.bincount(lab[(cv2.dilate(s.astype(np.uint8),np.ones((9,9)))>0)],minlength=n)>12; near[0]=False; g=near[lab]; s|=g|((cv2.dilate(g.astype(np.uint8),np.ones((7,7)))>0)&(q.min(2)>140)&(y<hor+2)&(q[...,2]-q[...,0]>-2))
    n,lab,st,_=cv2.connectedComponentsWithStats((~s).astype(np.uint8),connectivity=8); small=st[:,4]<260; small[0]=False; s|=small[lab]&(y<hor); return s
ROAD={q:plan(c,q)[2] for q in STREETS[c]}
def prepare(v):
    q=np.load(f"{Q}{v['name']}.npz"); own=np.clip(q['real'].astype(np.float32),-1,1); film=q['film'].astype(np.float32) if 'film' in q else np.zeros_like(own); im=cv2.imread(f"{Q}{v['name']}.png")[...,::-1]; sky=open_sky(im,q['depth'].astype(np.float32),own,v); k=cv2.GaussianBlur(sky.astype(np.float32),(0,0),.8)[...,None]; im=np.uint8(np.clip(im*(1-k)+heaven(v)*k,0,255)); w=np.where(sky,.6,np.clip(np.maximum(own,0)+.7*np.clip(film,0,1),.04,1))
    # the road is known everywhere: its surface gives the distance, and also places that only the points could colour count
    d=q['depth'].astype(np.float32); zg,rd=ground(c,v,ROAD[v['street']],HALF[STREETS[c][v['street']]['half']],.25); rd&=~sky&((np.abs(np.log(np.maximum(d,.1)/zg))<.3)|(w<.3)); d=np.where(rd,zg,d); w=np.where(rd,np.maximum(w,.6),w)
    # road that no picture and no film ever showed: the colour of the road around it, with little weight
    blind=rd&(own<.3)&(film<.3)
    if blind.any():
        ok=(rd&~cv2.dilate(blind.astype(np.uint8),np.ones((9,9))).astype(bool)).astype(np.float32); f=im.astype(np.float32); hh,ww=ok.shape; small=lambda q: cv2.resize(q,(ww//8,hh//8),interpolation=cv2.INTER_AREA); fk,ok=small(f*ok[...,None]),small(ok); fill=np.broadcast_to(fk.sum((0,1))/max(ok.sum(),1),fk.shape).copy()
        for sg in (20,10,5,2.5,1.25): k=cv2.GaussianBlur(ok,(0,0),sg); a=np.clip(k/.3,0,1)[...,None]; fill=fill*(1-a)+cv2.GaussianBlur(fk,(0,0),sg)/np.maximum(k,1e-3)[...,None]*a
        fill=cv2.resize(np.float32(fill),(ww,hh),interpolation=cv2.INTER_CUBIC)
        k=cv2.GaussianBlur(cv2.dilate(blind.astype(np.float32),np.ones((5,5))),(0,0),3)[...,None]; im=np.where(rd[...,None],np.uint8(np.clip(f*(1-k)+fill*k,0,255)),im); w=np.where(blind,.3,w)
    np.savez(f"{Q}{v['name']}-new.npz",im=im,depth=d.astype(np.float16),hole=(w>.5).astype(np.uint8),sky=sky.astype(np.uint8),w=(w*255).astype(np.uint8)); v['V']=np.eye(4); v['V'][:3,:3]=v['M']; v['V'][:3,3]=-v['V'][:3,:3]@np.array(v['X']); v['K']=[[v['f'],0,v['w']/2],[0,v['f'],v['h']*v['cy']],[0,0,1.]]; v['z']=np.where(sky,300,d)*(w>.3)
from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(6) as ex: list(ex.map(prepare,V))
print('pictures prepared',round((time.time()-t0)/60,1),'min',flush=True)
# carving: a piece of the quilt stays only where no picture can say anything about it
s=torch.load(D+start,map_location='cpu',weights_only=False); M=s['P']['means'].to(dev); zone=s['L']['zone'].to(dev); gone=torch.zeros(len(M),dtype=torch.bool,device=dev)
for v in V:
    j=(zone==ZONE[v['street']]).nonzero()[:,0]; x=M[j]@torch.tensor(v['V'][:3,:3].T,dtype=torch.float32,device=dev)+torch.tensor(v['V'][:3,3],dtype=torch.float32,device=dev); z=x[:,2]; a=(x[:,0]/z.clamp(min=.1)*v['f']+v['w']/2).long(); b=(x[:,1]/z.clamp(min=.1)*v['f']+v['h']*v['cy']).long(); ok=(z>.5)&(a>=0)&(a<v['w'])&(b>=0)&(b<v['h']); d=torch.tensor(v['z'],device=dev)[b.clamp(0,v['h']-1),a.clamp(0,v['w']-1)]; gone[j[ok&(d>.1)&(z<d*1.06+.25)]]=True
k=~gone.cpu(); print('pieces of the quilt',int((zone>0).sum()),'stay',int(((zone>0).cpu()&k).sum()),flush=True); n0=len(s['loose']); assert bool(k[:n0].all()); torch.save(dict(P={a:b[k] for a,b in s['P'].items()},L={a:b[k] for a,b in s['L'].items()},low={a:b[k] for a,b in s['low'].items()},loose=s['loose'],views=0),tmp); del s,M,zone,gone; torch.cuda.empty_cache()
gl=Server(); gl.ask(do='state',file=tmp,put=False); os.remove(tmp); cam=lambda v: dict(V=v['V'].tolist(),K=v['K'],w=v['w'],h=v['h'],zone=ZONE[v['street']])
for v in V: gl.p.stdin.write(json.dumps(dict(do='again',cam=cam(v),file=f"{Q}{v['name']}-new.npz"))+'\n'); gl.p.stdin.flush(); gl.read()
ids=list(range(len(V))); gl.ask(do='mend',ids=ids[1::4]+ids[3::4],hide=False)
for r in range(o['rounds']):
    gl.ask(do='fit',steps=o['steps']//(o['rounds']+1),film=.12,thick=o['thick'])
    if r<o['rounds']-1: gl.ask(do='mend',ids=ids[r%2::2],hide=False)
gl.ask(do='clear'); gl.ask(do='thin',cap=o['cap'],zones=True); gl.ask(do='fit',steps=o['steps']//(o['rounds']+1),film=.12,thick=o['thick'],rate=.4); gl.ask(do='clear'); gl.ask(do='film'); gl.ask(do='save',out=out)
for v in V: os.remove(f"{Q}{v['name']}-new.npz")
gl.p.stdin.write('{"do":"end"}\n'); gl.p.stdin.flush(); print('ready',round((time.time()-t0)/60,1),'min')
