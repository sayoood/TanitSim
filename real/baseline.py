"""Comparison methods for the paper, trained on exactly the same pictures, camera places and masks as our worlds: standard 3D Gaussian Splatting
(gsplat, default densification) and 3DGS-MCMC, both with the published standard settings (30,000 steps, colour harmonics of degree 3) and with the
same brightness per picture as our worlds (tones.py). Every 16th picture is left out, as in the evaluation worlds (train.py ... test=16).
python baseline.py <clip> <default|mcmc> <name> [steps=30000] [cap=1600000] [pose=<our world>]  ->  <work>/<clip>/<name>/world.pt, report.json (same format as train.py)"""
import sys, os, json, time, math, random, numpy as np, torch, cv2, torch.nn.functional as F
from concurrent.futures import ThreadPoolExecutor
from gsplat import rasterization, DefaultStrategy, MCMCStrategy
from scipy.spatial import cKDTree
from tones import fit, smooth
from common import *
c,kind,name=sys.argv[1:4]; o=dict(steps=30000,cap=1600000,test=16,most=3500000,pen=.01,stop=0)   # pen: strength of the two penalties of MCMC (published: .01)
places=''
for a in sys.argv[4:]:
    k,v=a.split('=')
    if k=='pose': places=v
    else: o[k]=float(v) if k=='pen' else int(float(v))
random.seed(1); np.random.seed(1); torch.manual_seed(1); dev='cuda'; D=WORK+c+'/'; out=D+name+'/'; os.makedirs(out,exist_ok=True); z=np.load(D+'scene.npz'); keys=z['keys']; n=len(keys); N=o['steps']; hood=cv2.imread(D+'uhood.png',0)>0
K=torch.tensor(z['K'],dtype=torch.float32,device=dev); V=torch.eye(4,device=dev).repeat(n,1,1); V[:,:3,:3]=torch.tensor(z['R'],dtype=torch.float32,device=dev); V[:,:3,3]=torch.tensor(z['t'],dtype=torch.float32,device=dev)
# the camera places that our training refined (without the pictures left out) are given to the comparison methods as well, so that only the drawing differs
pose=torch.zeros(n,6)
if places:
    pose=torch.load(D+places+'/world.pt',map_location='cpu',weights_only=False)['pose'].clone(); th=pose[:,:3]; a=th.norm(dim=1).clamp(min=1e-12); q=th/a[:,None]; O=torch.zeros(n); Kx=torch.stack([O,-q[:,2],q[:,1],q[:,2],O,-q[:,0],-q[:,1],q[:,0],O],1).view(n,3,3); Q=(torch.eye(3)+torch.sin(a)[:,None,None]*Kx+(1-torch.cos(a))[:,None,None]*Kx@Kx).to(dev)
    V[:,:3,3]=(Q@V[:,:3,3:])[...,0]+pose[:,3:].to(dev)*20; V[:,:3,:3]=Q@V[:,:3,:3]
PARK=[q['id'] for q in json.load(open(D+'objects.json')) if q['still'] and q['kind']!='person']+REVIEW[c]['parked']
def load(i):
    # the same mask as in train.py: moving road users with their soft shadow, and the bonnet
    im=cv2.cvtColor(cv2.imread(f'{D}u/{keys[i]:05d}.jpg'),cv2.COLOR_BGR2RGB); lab=label(c,keys[i]); lab[np.isin(lab,PARK)]=0; mv=cv2.dilate((lab>0).astype(np.uint8),np.ones((9,9),np.uint8))
    for q in np.unique(lab):
        if q:
            y,x=np.nonzero(lab==q)
            if len(y)<40: continue
            y1,hh=y.max(),y.max()-y.min(); a=int(max(3,.16*hh)); mv[max(0,y1-int(.12*hh)):min(H,y1+a),max(0,x.min()-a//2):min(W,x.max()+a//2)]=1
    return im,(mv==0)&~hood
with ThreadPoolExecutor(8) as ex: data=list(ex.map(load,range(n)))
I=torch.from_numpy(np.stack([d[0] for d in data])); M=torch.from_numpy(np.stack([d[1] for d in data])); del data
test=[i for i in range(n) if i%o['test']==4]; train=[i for i in range(n) if i not in test]
C=z['C'][train]; scale=float(np.linalg.norm(C-C.mean(0),axis=1).max())*1.1
# 3DGS-MCMC is not free of the unit of length (its noise grows with the square of the size of a point, its penalty with the size). Its published settings belong to scenes
# whose cameras lie at a middle distance of 1 from their centre (as gsplat's own trainer scales them), so it is trained in that unit and written back in metres.
UN=float(np.median(np.linalg.norm(C-C.mean(0),axis=1))) if kind=='mcmc' else 1.; scale/=UN; V[:,:3,3]/=UN; NEAR,FAR=.2/UN,1e4/UN
def exam():
    with torch.no_grad():
        e=[]
        for i in test[::4]:
            r,a,_=rasterization(S['means'],S['quats'],torch.exp(S['scales']),torch.sigmoid(S['opacities']),torch.cat([S['sh0'][:,None],S['shN']],1),V[i][None],K[None],W,H,sh_degree=3,packed=False,near_plane=NEAR,far_plane=FAR); lk=(look[i-1]+look[i+1])/2; q=(r[0]*torch.exp(lk[:3])+lk[3:]).clamp(0,1); m=M[i].to(dev)[...,None]; e.append(-10*math.log10((((q-I[i].to(dev)/255.)**2*m).sum()/m.sum()/3).item()))
    return round(float(np.mean(e)),2)
P=torch.tensor(z['points']/UN,dtype=torch.float32); col=torch.tensor(z['color'],dtype=torch.float32)/255; near=cKDTree(P.numpy()).query(P.numpy(),k=4)[0][:,1:]; dist=torch.tensor(np.sqrt((near**2).mean(1)).clip(1e-3/UN),dtype=torch.float32); mc=kind=='mcmc'; m=len(P)
S={'means':P,'scales':torch.log(dist*(.1 if mc else 1.))[:,None].repeat(1,3),'quats':torch.rand(m,4),'opacities':torch.logit(torch.full((m,),.5 if mc else .1)),'sh0':(col-.5)/.28209479,'shN':torch.zeros(m,15,3)}; look=torch.zeros(n,6,device=dev); start=0; part=out+'part.pt'
old=torch.load(part,map_location=dev,weights_only=False) if os.path.exists(part) else None
if old: S=old['S']; start=old['step']
S=torch.nn.ParameterDict({k:torch.nn.Parameter(v.to(dev).float()) for k,v in S.items()}); LR=dict(means=1.6e-4*scale,scales=5e-3,quats=1e-3,opacities=5e-2,sh0=2.5e-3,shN=2.5e-3/20); op={k:torch.optim.Adam([{'params':S[k],'lr':LR[k],'name':k}],eps=1e-15) for k in S}
st=MCMCStrategy(cap_max=o['cap'],verbose=False) if mc else DefaultStrategy(verbose=False); state=st.initialize_state() if mc else st.initialize_state(scene_scale=scale)
if old:
    for k in op: op[k].load_state_dict(old['op'][k])
    look.data.copy_(old['look']); state=old['state']; print('goes on from step',start,flush=True)
g1=torch.exp(-(torch.arange(11,device=dev)-5.)**2/4.5); g1=g1/g1.sum(); win=(g1[:,None]*g1[None]).expand(3,1,11,11)
def ssim(a,b): mu=lambda x: F.conv2d(x,win,padding=5,groups=3); p,q=mu(a),mu(b); s1,s2,s3=mu(a*a)-p*p,mu(b*b)-q*q,mu(a*b)-p*q; return ((2*p*q+1e-4)*(2*s3+9e-4)/((p*p+q*q+1e-4)*(s1+s2+9e-4)))
if o['stop']: N_=o['stop']
else: N_=N
order=[]; t0=time.time(); before=old['seconds'] if old else 0
for s in range(start+1,N_+1):
    if not order: order=train[:]; random.shuffle(order)
    i=order.pop(); gt=I[i].to(dev,non_blocking=True).float()/255; mk=M[i].to(dev)[...,None].float(); op['means'].param_groups[0]['lr']=LR['means']*.01**(s/N)
    r,a,info=rasterization(S['means'],S['quats'],torch.exp(S['scales']),torch.sigmoid(S['opacities']),torch.cat([S['sh0'][:,None],S['shN']],1),V[i][None],K[None],W,H,sh_degree=min(s//1000,3),packed=False,near_plane=NEAR,far_plane=FAR); st.step_pre_backward(S,op,state,s,info) if not mc else None
    if s>500:
        with torch.no_grad(): q=fit(r[0].detach(),gt,mk[...,0]); look.data[i]=look.data[i] if q is None else look.data[i]*.6+.4*q   # the same tones as in train.py
    im=r[0]*torch.exp(look[i,:3])+look[i,3:]; x,y=(im*mk).permute(2,0,1)[None],(gt*mk).permute(2,0,1)[None]; loss=.8*(x-y).abs().mean()+.2*(1-ssim(x,y).mean())
    if mc: loss=loss+o['pen']*torch.sigmoid(S['opacities']).mean()+o['pen']*torch.exp(S['scales']).mean()
    loss.backward()
    for q in op.values(): q.step(); q.zero_grad(set_to_none=True)
    if mc: st.step_post_backward(S,op,state,s,info,lr=op['means'].param_groups[0]['lr'])
    else:
        if len(S['means'])>o['most']: st.refine_stop_iter=min(st.refine_stop_iter,s) # memory of the card
        st.step_post_backward(S,op,state,s,info,packed=False)
    if s==N: look.data.copy_(smooth(look.data,train))
    if s%2500==0 or s==N: print(s,'loss',round(loss.item(),4),'points',len(S['means']),'left out',exam(),'dB',round(before+time.time()-t0),'s',round(torch.cuda.max_memory_allocated()/2**30,2),'GB',flush=True); torch.save(dict(S={k:v.detach() for k,v in S.items()},op={k:v.state_dict() for k,v in op.items()},look=look.detach(),state=state,step=s,seconds=before+time.time()-t0),part)
if o['stop']: sys.exit()   # only a trial
with torch.no_grad(): S['means'].mul_(UN); S['scales'].add_(math.log(UN))   # back to metres
torch.save(dict(splats={k:v.detach().cpu() for k,v in S.items()},sky=torch.zeros(1,3,8,16),look=look.detach().cpu(),pose=pose,glassT=torch.full((1,1,4,4),-30.),glassV=torch.full((1,3,4,4),-30.)),out+'world.pt'); json.dump(dict(options=o,unit=UN,places=places,kind=kind,clip=c,points=len(S['means']),seconds=round(before+time.time()-t0),left_out=len(test)),open(out+'report.json','w')); os.remove(part)
