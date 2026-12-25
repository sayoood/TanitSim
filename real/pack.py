"""World, road users, looks and sky of a drive as files for the browser.
python pack.py <clip> <world> <actors or -> [key=value: cut, cap]  ->  public/real/<clip>/world.tsr, sky*.jpg, film.json
Object numbers: road users that move, then parked vehicles (cut.py), then the clean road below each parked vehicle; <work>/<clip>/numbers.json tells scene.py."""
import sys, os, json, math, numpy as np, torch, cv2
from scipy.ndimage import gaussian_filter
from common import *
from export import write, from_torch, quat_mul
c,world,actors=sys.argv[1:4]; o=dict(cut=.02,cap=1800000); 
for a in sys.argv[4:]: k,v=a.split('='); o[k]=type(o[k])(float(v))
D=WORK+c+'/'; OUT='G:/Meine Ablage/SayBouBase/raw/Projects/TanitSimA/public/real/'+c+'/'; W0=torch.load(D+world+'/world.pt',map_location='cpu',weights_only=False); g=np.load(D+'ground.npz'); z=np.load(D+'scene.npz')
s=W0['splats']; op=torch.sigmoid(s['opacities']).numpy(); keep=op>o['cut']
# camera places as measured again during the training, for the replay (scene.py)
from scipy.spatial.transform import Rotation as Turn
pw=W0['pose'].numpy().astype(np.float64); Rm_=Turn.from_rotvec(pw[:,:3]).as_matrix(); Rp=Rm_@z['R']; tp=np.einsum('nij,nj->ni',Rm_,z['t'])+pw[:,3:]*20; np.savez(D+'pose.npz',R=Rp,C=-np.einsum('nji,nj->ni',Rp,tp)); print('camera places moved by',round(float(np.median(np.linalg.norm(-np.einsum('nji,nj->ni',Rp,tp)-z['C'],axis=1)))*100,1),'cm')
# what hardly shows goes first when there are too many points
if keep.sum()>o['cap']: size=np.sort(np.exp(s['scales'].numpy()),1)[:,1:].prod(1)**.5; v=op*np.minimum(size/.02,1); keep&=v>=np.sort(v[keep])[-int(o['cap'])]
CUT=torch.load(D+world+'/parked.pt',map_location='cpu',weights_only=False) if os.path.exists(D+world+'/parked.pt') else None; owner=CUT['owner'].numpy() if CUT is not None else np.zeros(len(op),np.int32); own=keep&(owner>0); keep&=owner==0; number={}
part=from_torch(W0,g,-1.); whole=part; part={k:(v[keep] if v is not None else None) for k,v in part.items()}; parts=[part]; styles={}; S=torch.load(D+world+'/styles.pt') if os.path.exists(D+world+'/styles.pt') else {}
if actors!='-':
    A=torch.load(D+actors+'/actors.pt',map_location='cpu',weights_only=False); a=A['splats']; ao=torch.sigmoid(a['opacities']).numpy(); k2=ao>.03; m=a['means'].numpy()[k2]; q=a['quats'].numpy()[k2]; q=q/np.linalg.norm(q,axis=1,keepdims=True); n=len(m)
    # forward, left, up -> right, up, back
    QB=np.array([.5,-.5,.5,.5]); B=np.array([[0,-1,0],[0,0,1],[-1,0,0.]]); w,x,y,zz=QB; Rm=np.array([[1-2*(y*y+zz*zz),2*(x*y-w*zz),2*(x*zz+w*y)],[2*(x*y+w*zz),1-2*(x*x+zz*zz),2*(y*zz-w*x)],[2*(x*zz-w*y),2*(y*zz+w*x),1-2*(x*x+y*y)]])
    if not np.allclose(Rm,B): 
        from scipy.spatial.transform import Rotation; r=Rotation.from_matrix(B).as_quat(); QB=np.array([r[3],r[0],r[1],r[2]])
    sh=np.zeros((n,3,3),np.float32); sh[:,0]=a['glow'].numpy()[k2]*.28209479; sh[:,1]=a['bend1'].numpy()[k2]@B.T/.5; sh[:,2]=a['bend2'].numpy()[k2]@B.T/.5  # half a metre is the largest swing
    parts.append(dict(means=(m@B.T).astype(np.float32),quats=quat_mul(QB,q).astype(np.float32),scales=np.exp(a['scales'].numpy()[k2]),opacities=ao[k2],rgb=a['sh0'].numpy()[k2]*.28209479+.5,sh=sh,kind=np.zeros(n,np.uint8),object=(a['oid'].round().long().numpy()[k2]+1).astype(np.uint8)))
    number={int(i):dict(n=j+1) for j,i in enumerate(A['ids'])}
else:
    from scipy.spatial.transform import Rotation
    B=np.array([[0,-1,0],[0,0,1],[-1,0,0.]]); r=Rotation.from_matrix(B).as_quat(); QB=np.array([r[3],r[0],r[1],r[2]])
for k,v in S.items(): styles[k]=[v['world'].numpy()[keep]]+([v['users'].numpy()[k2]] if actors!='-' else [])
if CUT is not None:
    St=float(g['step']); Hg=g['height']
    def gz(x,y): i=np.clip((np.asarray(x)-g['x0'])/St,0,Hg.shape[1]-1.001); j=np.clip((np.asarray(y)-g['y0'])/St,0,Hg.shape[0]-1.001); a,b=np.floor(i).astype(int),np.floor(j).astype(int); u,v=i-a,j-b; return Hg[b,a]*(1-u)*(1-v)+Hg[b,a+1]*u*(1-v)+Hg[b+1,a]*(1-u)*v+Hg[b+1,a+1]*u*v
    from scipy.spatial import cKDTree
    n0=max([q['n'] for q in number.values()],default=0); m0=len(CUT['ids']); assert n0+2*m0<256; way=cKDTree(z['C'])
    for j,b in enumerate(CUT['boxes']):
        a=b['yaw']; L=b['size'][0]*.4; o=np.array([b['x'],b['y'],float(gz(b['x'],b['y']))+b.get('up',0)]); pt=float(np.arctan2(gz(o[0]+L*math.cos(a),o[1]+L*math.sin(a))-gz(o[0]-L*math.cos(a),o[1]-L*math.sin(a)),2*L)); ca,sa,cp,sp=math.cos(a),math.sin(a),math.cos(pt),math.sin(pt); M=np.array([[ca*cp,-sa,-ca*sp],[sa*cp,ca,-sa*sp],[sp,0,cp]]); LB=M@B.T; qr=np.array([math.cos(a/2)*math.cos(pt/2),math.sin(a/2)*math.sin(pt/2),-math.cos(a/2)*math.sin(pt/2),math.sin(a/2)*math.cos(pt/2)])*np.array([1,-1,-1,-1])
        def local(p,q): return ((p-o)@LB).astype(np.float32),quat_mul(QB,quat_mul(qr,q)).astype(np.float32)
        i=np.flatnonzero(own&(owner==j+1)); num={}
        if len(i)>300:
            p,q=local(whole['means'][i],whole['quats'][i]/np.linalg.norm(whole['quats'][i],axis=1,keepdims=True)); rgb=whole['rgb'][i].copy(); e=z['C'][way.query(whole['means'][i])[1]]; d=whole['means'][i]-e; e=np.array([z['C'][k] for k in way.query_ball_point(o+[0,0,1.2],16)] or [z['C'][way.query(o)[1]]]); d=whole['means'][i]-e.mean(0); d/=np.linalg.norm(d,axis=1,keepdims=True)
            # shine depends on the side; the vehicle keeps the shine it had from the driven lane
            if whole['sh'] is not None: h=whole['sh'][i]; rgb=rgb+.4886025*(-d[:,1:2]*h[:,0]+d[:,2:3]*h[:,1]-d[:,0:1]*h[:,2])
            parts.append(dict(means=p,quats=q,scales=whole['scales'][i],opacities=whole['opacities'][i],rgb=rgb,sh=np.zeros((len(i),3,3),np.float32),kind=np.zeros(len(i),np.uint8),object=np.full(len(i),n0+j+1,np.uint8))); num['n']=n0+j+1
            for k,v in S.items(): styles[k].append(v['world'].numpy()[i])
        elif len(i): parts.append({k:(v[i] if v is not None else None) for k,v in whole.items()}); [styles[k].append(v['world'].numpy()[i]) for k,v in S.items()]
        t=CUT['patches'][j]
        if t is not None and 'n' in num:
            p,q=local(t['means'],np.tile([1.,0,0,0],(len(t['means']),1))); parts.append(dict(means=p,quats=q,scales=t['scales'],opacities=t['opacities'],rgb=t['rgb'],sh=np.zeros((len(p),3,3),np.float32),kind=np.ones(len(p),np.uint8),object=np.full(len(p),n0+m0+j+1,np.uint8))); num['patch']=n0+m0+j+1
            for k,v in S.items(): styles[k].append((v['world'].numpy()[t['near']]*t['weight'][...,None]).sum(1).astype(np.float32))
        if num: number[int(b['id'])]=num
json.dump(number,open(D+'numbers.json','w')); styles={k:np.concatenate(v) for k,v in styles.items()}
os.makedirs(OUT,exist_ok=True); n=write(OUT+'world.tsr',parts,styles,dict(clip=c,filmed=int(W0.get('filmed',len(op))))); print('points',n,'file',round(os.path.getsize(OUT+'world.tsr')/1e6,1),'MB, looks',list(styles))
# ---- sky: only what was filmed is real; the rest continues it (mirrored to the sides, softer towards the top)
seen=np.zeros((512,2048),np.float32); f=z['K'][0,0]
for i in range(0,len(z['keys']),4):
    d=np.load(f"{D}depth/{z['keys'][i]:05d}.npz")['sky']; h,w=d.shape; v,u=np.mgrid[0:h:3,0:w:3]; ok=d[v,u]>.98; r=np.c_[(u[ok]+.5)*W/w-W/2,(v[ok]+.5)*H/h-H/2,np.full(ok.sum(),f)]@z['R'][i]; r/=np.linalg.norm(r,axis=1,keepdims=True); a=((np.arctan2(r[:,0],r[:,1])/math.pi+1)/2*2048).astype(int)%2048; b=np.clip((1-np.arcsin(np.clip(r[:,2],-1,1))/(math.pi/2))/2*512,0,511).astype(int); seen[b,a]=1
seen=cv2.morphologyEx(seen,cv2.MORPH_CLOSE,np.ones((9,9)))
def fill(sky):
    im=sky[0].permute(1,2,0).clamp(0,1).numpy().astype(np.float32); cols=np.flatnonzero(seen[150:256].sum(0)>20); full=np.ones(2048,bool); full[cols]=False; t=np.roll(np.concatenate([im,im],1),0,1)
    # the widest gap in the ring: continue mirrored from both ends
    c2=np.sort(cols); gap=np.diff(np.r_[c2,c2[0]+2048]); e=int(np.argmax(gap)); lo,hi=c2[e]+1,c2[e]+gap[e]; L=hi-lo; src=im.copy(); sn=seen.copy()
    for k in range(L):
        x=(lo+k)%2048; l=(lo-1-k)%2048 if k<len(cols) else None; r=(hi+(L-1-k)) %2048; t=k/max(1,L-1); a=im[:,(lo-1-k%max(1,len(cols)-1))%2048]; b=im[:,(hi+(L-1-k)%max(1,len(cols)-1))%2048]; wa=seen[:,(lo-1-k%max(1,len(cols)-1))%2048]; wb=seen[:,(hi+(L-1-k)%max(1,len(cols)-1))%2048]; mx=1/(1+math.exp((t-.5)*14)); src[:,x]=a*mx+b*(1-mx); sn[:,x]=np.minimum(1,wa*mx+wb*(1-mx))
    out=src*(sn>.6)[...,None]; ww=(sn>.6).astype(np.float32); acc=out.copy(); wt=ww.copy()
    for sg in (3,8,20,50,120): a=np.stack([gaussian_filter(out[...,q],(sg,sg*2),mode=('nearest','wrap')) for q in range(3)],-1); b=gaussian_filter(ww,(sg,sg*2),mode=('nearest','wrap')); new=(wt<.5)&(b>.03); acc[new]=(a/np.maximum(b,1e-4)[...,None])[new]; wt[new]=1
    acc[wt<.5]=(out.sum((0,1))/max(1,ww.sum())); soft=np.stack([gaussian_filter(acc[...,q],(2,4),mode=('nearest','wrap')) for q in range(3)],-1); mask=gaussian_filter((sn>.6).astype(np.float32),2)[...,None]; return acc*mask+soft*(1-mask)
def save(sky,name): cv2.imwrite(OUT+name,cv2.cvtColor((np.clip(cv2.resize(fill(sky),(4096,1024),interpolation=cv2.INTER_CUBIC),0,1)*255).astype(np.uint8),cv2.COLOR_RGB2BGR),[1,93])
save(W0['sky'],'sky.jpg')
for k,v in S.items(): save(v['sky'],f'sky-{k}.jpg')
# ---- what the camera of the phone added: brightness over time and the reflection in the windscreen
T=torch.sigmoid(W0['glassT']-4)[0,0].numpy(); V=torch.sigmoid(W0['glassV'])[0].permute(1,2,0).numpy(); G=np.dstack([V,cv2.resize(T,(V.shape[1],V.shape[0]))]); cv2.imwrite(OUT+'glass.jpg',cv2.cvtColor((np.clip(V,0,1)*255).astype(np.uint8),cv2.COLOR_RGB2BGR),[1,96]); cv2.imwrite(OUT+'glass-dark.jpg',(np.clip(T,0,1)*255*4).clip(0,255).astype(np.uint8),[1,96])
t=z['time']; json.dump(dict(t=[round(float(v-t[0]),3) for v in t],look=[[round(float(q),4) for q in r] for r in W0['look']]),open(OUT+'film.json','w'),separators=(',',':'))
