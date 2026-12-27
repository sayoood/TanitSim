"""From where a filmed point may be shown. A point that the film saw only from the front is no wall from behind, only a smear. Every point gets the mean direction to the cameras that saw it,
the widest angle to one of them and the smallest distance; outside of that the clean bodies of the street (houses.py) stand alone. For a world without imagined points; growgl.py does the same while it adds some.
python limits.py <clip> <world> [more=26] [far=10] [posts=<folder of the bodies>]      more: degrees beyond the widest film view; far: a point that no camera came nearer than this stays away from close eyes
needs <work>/<clip>/plates (plates.mjs: distances of every film picture), pose.npz (pack.py); then light.py, pack.py"""
import sys, os, math, time, numpy as np, cv2, torch
from common import *
c,world,*r=sys.argv[1:]; o=dict(more=26.,far=10.,posts=''); [o.__setitem__(k,type(o[k])(v)) for k,v in (a.split('=',1) for a in r)]; D=WORK+c+'/'; f=D+world+'/world.pt'; t0=time.time(); Q=torch.load(f,map_location='cpu',weights_only=False); s=Q['splats']; n=int(Q.get('filmed',len(s['means'])))
X=s['means'][:n].float(); big=torch.exp(s['scales'][:n].float()).max(1)[0]; op=torch.sigmoid(s['opacities'][:n].float()); z=np.load(D+'scene.npz'); ps=np.load(D+'pose.npz'); K=z['K']; hood=torch.tensor(cv2.imread(D+'uhood.png',0)>0)
def sees(i):
    """which points camera i has in its picture and not far behind something (a road point a hand below the surface still shines through): numbers, directions to the camera, distances, weights"""
    e=torch.tensor(ps['C'][i],dtype=torch.float32)-X; p=-e@torch.tensor(ps['R'][i],dtype=torch.float32).T; zc=p[:,2]; k=torch.nonzero(zc>.3)[:,0]; p,zc,e=p[k],zc[k],e[k]; u=p[:,0]/zc*float(K[0,0])+float(K[0,2]); v=p[:,1]/zc*float(K[1,1])+float(K[1,2]); m=(2.6*big[k]*float(K[0,0])/zc).clamp(max=900); ok=(u>-m)&(u<W+m)&(v>-m)&(v<H+m); iu,iv=u.long().clamp(0,W-1),v.long().clamp(0,H-1); ok&=~hood[iv,iu]
    q=np.fromfile(f'{D}plates/{i:04d}.map',np.uint8).reshape(216,384,2)[...,0].astype(np.float32); d=.5*np.exp((q-1)/254*math.log(400)); d[(q==0)|(q>=254)]=1e6; d=torch.tensor(cv2.dilate(d,np.ones((3,3)))); ok&=zc-2*big[k]<d[(iv//5).clamp(max=215),(iu//5).clamp(max=383)]*1.35+2.
    k,e,zc=k[ok],e[ok],zc[ok]; l=e.norm(dim=1); return k,e/l[:,None],l,op[k]*((big[k]/zc).clamp(max=.2)**2)
S=torch.zeros(n,3); near=torch.full((n,),1e3); wide=torch.ones(n)
with torch.no_grad():
    N=len(ps['C'])
    for i in range(N): k,e,l,w=sees(i); S.index_add_(0,k,e*w[:,None]); near[k]=torch.minimum(near[k],l)
    A=S/S.norm(dim=1,keepdim=True).clamp(min=1e-12)
    for i in range(N): k,e,l,w=sees(i); wide[k]=torch.minimum(wide[k],(e*A[k]).sum(1))
idle=near>=1e3; wide=torch.acos(wide.clamp(-1,1)); cone=(wide+math.radians(o['more'])).clamp(max=math.radians(150)); g=np.load(groundfile(c)); xy=X.numpy(); iy=((xy[:,1]-float(g['y0']))/float(g['step'])).astype(int).clip(0,g['height'].shape[0]-1); ix=((xy[:,0]-float(g['x0']))/float(g['step'])).astype(int).clip(0,g['height'].shape[1]-1); flat=torch.tensor(np.abs(xy[:,2]-g['height'][iy,ix])<.3)
cone=torch.where(flat,torch.maximum(cone.clamp(max=math.radians(52)),wide+math.radians(6)),cone)   # the clean ground takes over there (houses.py: 43 to 53 degrees)
if o['posts']:  # around a modelled post (street3d.py) only 12 degrees more: a mast has hundreds of loose points that nobody misses once the post stands there
    import json; from branches import Main
    ma=Main(o['posts']+'/'); post=np.array([ma.place([q['s']],[q['d']])[0] for q in json.load(open(o['posts']+'/posts.json'))]); hit=torch.tensor((np.linalg.norm(xy[:,None,:2]-post[None],axis=2).min(1)<1.7))&~flat; cone=torch.where(hit,wide+math.radians(12),cone); print('beside posts',int(hit.sum()))
cone[idle]=0; least=torch.where((near>o['far'])&~idle,near*.9,torch.zeros_like(near))
SC='G:/Meine Ablage/SayBouBase/raw/Projects/TanitSimA/public/real/'+c+'/scene.json'
if o['posts'] and os.path.exists(SC):  # what the cut (cut.py) left of a parked car goes together with its filmed side (sides.py)
    import json; up=xy[:,2]-g['height'][iy,ix]; free=(torch.load(D+world+'/parked.pt',map_location='cpu',weights_only=False)['owner'].numpy()[:n]==0)&(up>.25)&(up<2.4); q0=json.load(open(SC)); k0=0
    for a in q0['actors']:
        if a.get('still') and a['kind']!='person' and 'near' in a: hit=torch.tensor(free&(np.hypot(xy[:,0]-a['x']+q0['origin']['x'],xy[:,1]+a['z']-q0['origin']['z'])<3.5)); cone=torch.where(hit,torch.minimum(cone,wide+math.radians(14)),cone); least=torch.where(hit,least.clamp(min=.8*a['near']),least); k0+=int(hit.sum())
    print('left of parked cars',k0)
q=[.02,.1,.25,.5,.75,.9,.98]; print('points',n,'never in a picture',int(idle.sum()),'widest film view',np.degrees(np.quantile(wide[~idle].numpy()[::7],q)).round(1),'smallest distance',np.quantile(near[~idle].numpy()[::7],q).round(1),round(time.time()-t0),'s')
L=Q.get('limit')
if L: L['dir'][:n],L['cone'][:n],L['near'][:n]=A,cone,least
else: Q['limit']=dict(dir=A,cone=cone,near=least); Q['filmed']=n
torch.save(Q,f+'.new'); os.replace(f+'.new',f)
