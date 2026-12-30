"""Quality of virtual camera data, measured (pictures and labels from real/data.mjs).
REF=<quality.json of an earlier run> python dataq.py <clip> <data folder> [scenario ...]
   KNOWN=<data folder measured before> is optional: a picture that is the same as there (fewer than 0.05 % of its pixels differ by more than 8 of 255) keeps the boxes of the detector.
   REF is optional. The values of the real film do not change when only our pictures change: they are taken from there, and the film pictures are not needed.
                                                      ->  <data folder>/quality.json, quality.md, and "ok" / "check" / "reject" for every picture (verdict.jsonl)

 support   share of the picture that the film really saw from a similar side (0 to 1). The rest is Gaussians seen from a new side, or invented.
 detector  a detector that had no part in finding the road users (Grounding DINO) looks for the labelled road users: found, and false alarms.
           The same detector on the real film with the same labels gives the reference. The difference is the gap that a perception system would feel.
 fit       overlap of its boxes with our labels (IoU): tests the labels, not the picture
 cameras   the same place in two cameras of the same moment: difference in colour (0 to 255) and share of places at the same distance
 steady    the same place in two pictures of one camera one second apart: difference in colour. The film has a value too (noise, exposure, reflections)
 sharp     energy of the fine structure against the film (1 = the same), the film brought to the resolution of that camera (pixels per degree)
Kinds of road users are asked for one after the other: with seven kinds in one question the detector gives an obvious car 0.36 instead of 0.79. This question was chosen on the real film alone (found / other boxes:
village .85 / .06 against .43 / .06, city .64 / .12 against .33 / .27)"""
import sys, os, json, zlib, struct, math, numpy as np, torch, cv2
from common import *
c,folder,*only=sys.argv[1:]; D=WORK+c+'/'; dev='cuda' if torch.cuda.is_available() else 'cpu'; OUT=PUBLIC+c+'/'
scen=[s for s in sorted(os.listdir(folder)) if os.path.exists(f'{folder}/{s}/frames.jsonl') and (not only or s in only)]
# ---- film: places and distance maps
raw=open(OUT+'detail.bin','rb').read(); _,l=struct.unpack('<II',raw[:8]); head=json.loads(raw[8:8+l]); base=8+l; items=[q for q in head['items'] if q.get('t') is not None][::3]; mw,mh=head['mw'],head['mh']
maps=np.stack([np.frombuffer(zlib.decompress(raw[base+q['map'][0]:base+sum(q['map'])],-15),np.uint8).reshape(mh,mw,2) for q in items]); Fd=torch.tensor(.5*np.exp((maps[...,0].astype(np.float32)-1)/254*math.log(400)),device=dev); Fok=torch.tensor((maps[...,0]>0)&(maps[...,1]!=253),device=dev); FM=torch.tensor(np.array([q['m'] for q in items],np.float32).reshape(-1,4,4).transpose(0,2,1),device=dev); FV=torch.linalg.inv(FM); f_,cx,cy=head['f'],head['cx'],head['cy']
def load(s,q): r=zlib.decompress(open(f'{folder}/{s}/{q["file"]}.bin','rb').read(),-15); n=q['W']*q['H']; return np.frombuffer(r,np.uint16,n).reshape(q['H'],q['W']).astype(np.float32)/100,np.frombuffer(r,np.uint8,n,2*n).reshape(q['H'],q['W']),np.frombuffer(r,np.uint8,n,3*n).reshape(q['H'],q['W'])
def points(q,d,step):
    """places in the street for every step-th cell"""
    y,x=np.mgrid[step//2:q['H']:step,step//2:q['W']:step]; k=q['w']/q['W']; z=d[y,x]; ok=z>.3; X=np.stack([((x+.5)*k-q['k'][2])/q['k'][0]*z,-((y+.5)*k-q['k'][3])/q['k'][1]*z,-z,np.ones_like(z)],-1)[ok]; M=np.array(q['pose']).reshape(4,4).T; return y[ok],x[ok],(X@M.T)[:,:3],ok
def support(q,d,user):
    y,x,P,ok=points(q,d,12); sky=(~ok).mean(); P=torch.tensor(P,dtype=torch.float32,device=dev); E=torch.tensor(q['pose'][12:15],dtype=torch.float32,device=dev); best=torch.zeros(len(P),device=dev); u0=(P-E); d0=u0.norm(dim=1)
    for a in range(0,len(items),16):
        V=FV[a:a+16]; Y=torch.einsum('nij,pj->npi',V[:,:3,:3],P)+V[:,None,:3,3]; z=-Y[...,2]; u=cx+f_*Y[...,0]/z.clamp(min=.1); v=cy-f_*Y[...,1]/z.clamp(min=.1); see=(z>.4)&(u>=0)&(u<head['w'])&(v>=0)&(v<mh*5); iu=(u/5).long().clamp(0,mw-1); iv=(v/5).long().clamp(0,mh-1); n=torch.arange(len(V),device=dev)[:,None]; dd=Fd[a:a+16][n,iv,iu]; see&=Fok[a:a+16][n,iv,iu]&((z-dd).abs()<.08*z+.1); C=FM[a:a+16][:,None,:3,3]; e=P[None]-C; de=e.norm(dim=-1); cs=(e*u0[None]).sum(-1)/(de*d0[None]).clamp(min=1e-3); s=see*((cs-.80)/.15).clamp(0,1)*(1-((de/d0[None]).clamp(min=1)-1)/2.2).clamp(0,1); best=torch.maximum(best,s.max(0).values)
    # moving road users come from their own points and are counted apart
    mv=torch.tensor(user[y,x]>0,device=dev); st=best[~mv]; return float(((st>.5).float().sum()+sky*ok.size)/(len(st)+sky*ok.size)),float((st<.05).float().mean()) if len(st) else 0.
# ---- detector
from transformers import AutoProcessor,AutoModelForZeroShotObjectDetection
DN='IDEA-Research/grounding-dino-base'; pr=AutoProcessor.from_pretrained(DN); net=AutoModelForZeroShotObjectDetection.from_pretrained(DN).to(dev).eval(); ASK=('a vehicle.','a person.')
# both questions look at the same picture: its features are computed once
eye=net.model.backbone; see_=eye.forward; memo=[]
def once(*a,**k):
    if not memo: memo.append(see_(*a,**k))
    return memo[0]
eye.forward=once
@torch.no_grad()
def find(im):
    h,w=im.shape[:2]; o=[]; keep=[]; memo.clear()
    for t in ASK:
        i=pr(images=im,text=t,return_tensors='pt').to(dev)
        with torch.autocast(dev,dtype=torch.float16,enabled=dev=='cuda'): r=net(**i)
        r=pr.post_process_grounded_object_detection(r,i.input_ids,threshold=.35,text_threshold=.25,target_sizes=[(h,w)])[0]; o+=[(b,s,'person' if 'person' in t else 'vehicle') for b,s in zip(r['boxes'].tolist(),r['scores'].tolist())]
    for q in sorted(o,key=lambda q:-q[1]):
        if (q[0][2]-q[0][0])*(q[0][3]-q[0][1])<.6*h*w and all(iou(q[0],k[0])<.7 for k in keep): keep.append(q)
    return keep
def iou(a,b): x=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1])); return x/((a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-x+1e-6)
def judge(im,labels,known=None):
    """labels: [box, type, large enough]; returns found, wanted, false alarms, alarms, overlaps"""
    F_=find(im) if known is None else known; judge.last=F_; used=set(); hit=0; want=0; ov=[]
    for b,t,big in labels:
        o=sorted(((iou(b,q[0]),i) for i,q in enumerate(F_) if i not in used),reverse=True)
        if o and o[0][0]>.5: used.add(o[0][1]); ov.append(o[0][0])
        if big: want+=1; hit+=bool(o and o[0][0]>.5)
    strong=[i for i,q in enumerate(F_) if q[0][3]-q[0][1]>40]; return hit,want,sum(i not in used for i in strong),len(strong),ov
OLD=os.environ.get('KNOWN'); seen_={(q['scenario'],q['file']):[(b[:4],b[4],b[5]) for b in q['boxes']] for q in map(json.loads,open(OLD+'/detected.jsonl'))} if OLD else {}; kept=[0,0]
def known(s,n,im):
    a=cv2.imread(f'{OLD}/{s}/{n}.jpg') if (s,n) in seen_ else None; same=a is not None and a.shape==im.shape and (cv2.absdiff(a,im).max(2)>8).mean()<.0005; kept[not same]+=1; return seen_[s,n] if same else None
fine=lambda im: float(np.abs(cv2.Laplacian(cv2.cvtColor(im,cv2.COLOR_BGR2GRAY).astype(np.float32),cv2.CV_32F)).mean())
res={}; verdict=open(folder+'/verdict.jsonl','w'); boxes_=open(folder+'/detected.jsonl','w')   # what the detector saw, so that another counting rule needs no second look

def alike(im,k): s=k/f_; return fine(im if abs(s-1)<.02 else cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA if s<1 else cv2.INTER_CUBIC))   # the film as a lens with k pixels focal length shows it
LENS=sorted({round(json.loads(q)['k'][0]) for s in scen for q in open(f'{folder}/{s}/frames.jsonl')})
# reference: the real film with outlines of the same road users
def measure_film():
  global FILM,film_sharp
  z=np.load(D+'scene.npz'); keys=z['keys']; ref=np.zeros(4); ov=[]; sh=[]; st=[]
  if os.environ.get('TRY'): # the short way gives the same boxes as the long one
      import time
      for i in range(20,len(keys),len(keys)//8):
          im=cv2.imread(f'{D}u/{keys[i]:05d}.jpg')[:760][...,::-1].copy(); eye.forward=see_; t0=time.time(); a_=find(im); t1=time.time(); eye.forward=once; b_=find(im); t2=time.time(); print(len(a_),len(b_),'largest difference',max([abs(x-y) for p,q in zip(a_,b_) for x,y in zip([*p[0],p[1]],[*q[0],q[1]])] or [0]),round(t1-t0,2),'s',round(t2-t1,2),'s',flush=True)
  park=set(REVIEW[c]['parked'])
  for i in range(0,len(keys),max(1,len(keys)//60)):
      im=cv2.imread(f'{D}u/{keys[i]:05d}.jpg')[:760]; lab=label(c,keys[i])[:760]; L=[]
      for q in np.unique(lab):
          if q: y,x=np.nonzero(lab==q); b=[x.min(),y.min(),x.max()+1,y.max()+1]; L.append((b,'',b[3]-b[1]>40 and len(y)>.35*(b[2]-b[0])*(b[3]-b[1])))
      h,w,a,n,o=judge(im[...,::-1].copy(),L); ref+=[h,w,a,n]; ov+=o; sh.append([alike(im,q) for q in LENS])
  FILM=dict(found=round(ref[0]/max(ref[1],1),3),false_alarms=round(ref[2]/max(ref[3],1),3),fit=round(float(np.mean(ov)),3),sharp=1.,road_users=int(ref[1])); film_sharp=dict(zip(LENS,np.mean(sh,0).tolist())); print('film',FILM,'fine structure per lens',film_sharp,flush=True)
def pair(A,B,a,b):
    """places of picture a looked up in picture b: (picture, distance, road users) of both, with their cameras"""
    (SA,da,ua),(SB,db,ub)=A,B; y,x,P,_=points(a,da,6 if a['W']>600 else 2); m=ua[y,x]==0; y,x,P=y[m],x[m],P[m]; V=np.linalg.inv(np.array(b['pose']).reshape(4,4).T); Y=P@V[:3,:3].T+V[:3,3]; zz=-Y[:,2]; g=zz>.4; y,x,Y,zz=y[g],x[g],Y[g],zz[g]; k=b['w']/b['W']; u=(b['k'][2]+b['k'][0]*Y[:,0]/zz)/k; v=(b['k'][3]-b['k'][1]*Y[:,1]/zz)/k; g=(u>=2)&(u<b['W']-3)&(v>=2)&(v<b['H']-3); y,x,u,v,zz=y[g],x[g],u[g],v[g],zz[g]
    if len(y)<300: return None
    iu,iv=u.astype(int),v.astype(int); same=np.abs(db[iv,iu]-zz)<.06*zz+.15; blur=lambda im,w: cv2.resize(im,w,interpolation=cv2.INTER_AREA).astype(np.float32); SA,SB=blur(SA,(a['W'],a['H'])),blur(SB,(b['W'],b['H'])); q=same&(ub[iv,iu]==0)
    if q.sum()<200: return None
    cb=cv2.remap(SB,u[q][None].astype(np.float32),v[q][None].astype(np.float32),cv2.INTER_LINEAR)[0]; return float(np.abs(SA[y[q],x[q]]-cb).mean()),float(same.mean())
# the film one second later, with the same test: what noise, exposure and the glass alone make
def film_steady():
  keys=np.load(D+'scene.npz')['keys']
  film_=[q for q in head['items'] if q.get('t') is not None]; assert len(film_)==len(keys)
  def shot(i): q=film_[i]; m=np.frombuffer(zlib.decompress(raw[base+q['map'][0]:base+sum(q['map'])],-15),np.uint8).reshape(mh,mw,2); d=.5*np.exp((m[...,0].astype(np.float32)-1)/254*math.log(400)); d[(m[...,0]==0)|(m[...,1]==253)]=0; return (cv2.imread(f'{D}u/{keys[i]:05d}.jpg')[:mh*5],d,m[...,1]),dict(pose=q['m'],k=[f_,f_,cx,cy],w=mw*5,W=mw,H=mh)
  v_=[]
  for i in range(0,len(keys)-10,max(1,len(keys)//40)): (A_,a_),(B_,b_)=shot(i),shot(i+10); r_=pair(A_,B_,a_,b_); v_+=[r_[0]] if r_ else []
  FILM['steady']=round(float(np.mean(v_)),3); print('film, one second apart',FILM['steady'],len(v_),flush=True)
if os.environ.get('REF'):
    old=json.load(open(os.environ['REF'])); FILM=old['film']; film_sharp={int(k):v for k,v in old['film_sharp'].items()}; assert all(q in film_sharp for q in LENS),('REF does not know the lenses',LENS,list(film_sharp)); print('film, from',os.environ['REF'],FILM,film_sharp,flush=True)
else: measure_film(); film_steady()
for s in scen:
    rows=[json.loads(q) for q in open(f'{folder}/{s}/frames.jsonl')]; by={}; T={}
    for q in rows: by.setdefault(q['camera'],[]).append(q); T.setdefault(q['t'],[]).append(q)
    acc={k:dict(support=[],new=[],det=np.zeros(4),fit=[],sharp=[],steady=[],cam=[],same=[]) for k in by}; cache={}
    def get(q):
        if q['file'] not in cache:
            if len(cache)>24: cache.pop(next(iter(cache)))
            cache[q['file']]=(cv2.imread(f'{folder}/{s}/{q["file"]}.jpg'),*load(s,q))
        return cache[q['file']]
    def compare(a,b,still=True):
        return pair(get(a)[:3],get(b)[:3],a,b)
    for t,qs in T.items():
        for q in qs:
            im,d,user,_=get(q); a=acc[q['camera']]; sp,nw=support(q,d,user); k=q['w']/q['W']; L=[]
            for u in q['users']:
                g=q['seen'].get(str(u['n']))
                if not g: continue   # no visible pixel: hidden, nobody can find it
                b=[g[0]*k,g[1]*k,(g[2]+1)*k,(g[3]+1)*k]; full=max(1,(u['box'][2]-u['box'][0])*(u['box'][3]-u['box'][1])); part=(b[2]-b[0])*(b[3]-b[1])/full; L.append((b,u['type'],b[3]-b[1]>40 and b[2]-b[0]>12 and part>.6 and g[4]*k*k>.3*(b[2]-b[0])*(b[3]-b[1])))
            h,w,fa,n,o=judge(im[...,::-1].copy(),L,known(s,q['file'],im)); boxes_.write(json.dumps(dict(scenario=s,file=q['file'],boxes=[[round(v) for v in b]+[round(p,3),t_] for b,p,t_ in judge.last]))+'\n'); a['det']+=[h,w,fa,n]; a['fit']+=o; a['support'].append(sp); a['new'].append(nw); fs=fine(im)/film_sharp[round(q['k'][0])]; a['sharp'].append(fs); why=[r for r,bad in (('little film',sp<.35),('soft',fs<.45),('labels not found',w>=2 and h<w/2)) if bad]; verdict.write(json.dumps(dict(scenario=s,file=q['file'],support=round(sp,3),unseen=round(nw,3),sharp=round(fs,2),found=[h,w],verdict='ok' if not why else 'reject' if sp<.2 or len(why)>1 else 'check',why=why))+'\n')
        for i,a in enumerate(qs):
            for b in qs[i+1:]:
                r=compare(a,b)
                if r: acc[a['camera']]['cam'].append(r[0]); acc[a['camera']]['same'].append(r[1]); acc[b['camera']]['cam'].append(r[0]); acc[b['camera']]['same'].append(r[1])
    for k,qs in by.items():
        for a,b in zip(qs,qs[1:]):
            if b['t']-a['t']<=1.1: r=compare(a,b); acc[k]['steady'].append(r[0]) if r else None
    m=lambda v: round(float(np.mean(v)),3) if len(v) else None
    res[s]={k:dict(pictures=len(by[k]),support=m(a['support']),unseen=m(a['new']),found=round(a['det'][0]/a['det'][1],3) if a['det'][1]>=5 else None,road_users=int(a['det'][1]),false_alarms=round(a['det'][2]/a['det'][3],3) if a['det'][3]>=5 else None,fit=m(a['fit']),cameras=m(a['cam']),same_distance=m(a['same']),steady=m(a['steady']),sharp=m(a['sharp'])) for k,a in acc.items()}; print(s,json.dumps(res[s]),flush=True)
print('boxes kept',kept[0],'new',kept[1]) if OLD else None; verdict.close(); V=[json.loads(q) for q in open(folder+'/verdict.jsonl')]; json.dump(dict(film=FILM,film_sharp=film_sharp,scenarios=res,verdicts={k:sum(v['verdict']==k for v in V) for k in ('ok','check','reject')}),open(folder+'/quality.json','w'),indent=1)
md='| Scenario | Camera | Film support | Detector finds | False alarms | Box fit | Cameras agree (0-255) | Steady (0-255) | Sharpness |\n|---|---|---|---|---|---|---|---|---|\n| Real film | phone | 1 | '+f"{FILM['found']} | {FILM['false_alarms']} | {FILM['fit']} | – | {FILM['steady']} | 1 |\n"
for s,a in res.items():
    for k,v in a.items(): md+=f"| {s} | {k} | "+' | '.join('–' if v[x] is None else str(v[x]) for x in ('support','found','false_alarms','fit','cameras','steady','sharp'))+' |\n'
open(folder+'/quality.md','w',encoding='utf8').write(md); print(md)
