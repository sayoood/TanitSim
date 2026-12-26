"""World, road users, looks and sky of a drive as files for the browser.
python pack.py <clip> <world> <actors or -> [key=value: cut, cap]  ->  public/real/<clip>/world.tsr, sky*.jpg, film.json
Object numbers: road users that move, then parked vehicles (cut.py), then the clean road below each parked vehicle; <work>/<clip>/numbers.json tells scene.py."""
import sys, os, json, math, numpy as np, torch, cv2
from scipy.ndimage import gaussian_filter
from common import *
from export import write, from_torch, quat_mul
c,world,actors=sys.argv[1:4]; o=dict(cut=.02,cap=1800000); 
for a in sys.argv[4:]: k,v=a.split('='); o[k]=type(o[k])(float(v))
D=WORK+c+'/'; OUT='G:/Meine Ablage/SayBouBase/raw/Projects/TanitSimA/public/real/'+c+'/'; W0=torch.load(D+world+'/world.pt',map_location='cpu',weights_only=False); g=np.load(groundfile(c)); z=np.load(D+'scene.npz')
s=W0['splats']; op=torch.sigmoid(s['opacities']).numpy(); keep=op>o['cut']
if W0.get('limit'): keep&=W0['limit']['cone'].numpy()>.02  # no camera ever saw these
# camera places as measured again during the training, for the replay (scene.py)
from scipy.spatial.transform import Rotation as Turn
pw=W0['pose'].numpy().astype(np.float64); Rm_=Turn.from_rotvec(pw[:,:3]).as_matrix(); Rp=Rm_@z['R']; tp=np.einsum('nij,nj->ni',Rm_,z['t'])+pw[:,3:]*20; np.savez(D+'pose.npz',R=Rp,C=-np.einsum('nji,nj->ni',Rp,tp)); print('camera places moved by',round(float(np.median(np.linalg.norm(-np.einsum('nji,nj->ni',Rp,tp)-z['C'],axis=1)))*100,1),'cm')
# what hardly shows goes first when there are too many points
# (growgl.py rank: picture points that each point fills at best). Every filmed point stays: an older rule went by size alone and threw away 97 of 100 of them
if keep.sum()>o['cap']:
    nf=int(W0.get('filmed',len(op))); size=np.sort(np.exp(s['scales'].numpy()),1)[:,1:].prod(1)**.5; v=W0['share'].numpy().copy() if 'share' in W0 else op*size
    if nf<len(op): v[:nf]=np.inf
    keep&=v>=np.partition(v[keep],-int(o['cap']))[-int(o['cap'])]; print('filmed points kept',int(keep[:nf].sum()),'imagined',int(keep[nf:].sum()),'of',len(op)-nf)
CUT=torch.load(D+world+'/parked.pt',map_location='cpu',weights_only=False) if os.path.exists(D+world+'/parked.pt') else None; owner=CUT['owner'].numpy() if CUT is not None else np.zeros(len(op),np.int32); own=keep&(owner>0); keep&=owner==0; number={}
part=from_torch(W0,g,-1.); zone=W0['limit'].get('zone') if W0.get('limit') else None; GT=W0['limit'].get('gates') if W0.get('limit') else None
if zone is not None: q=zone.numpy().astype(int); part['kind']=(part['kind'].astype(int)|(np.abs(q)<<1)|((q<0)<<6)).astype(np.uint8)
whole=part; part={k:(v[keep] if v is not None else None) for k,v in part.items()}; parts=[part]; styles={}; S=torch.load(D+world+'/styles.pt') if os.path.exists(D+world+'/styles.pt') else {}
if actors!='-':
    A=torch.load(D+actors+'/actors.pt',map_location='cpu',weights_only=False); a=A['splats']; ao=torch.sigmoid(a['opacities']).numpy(); k2=ao>.03; m=a['means'].numpy()[k2]; q=a['quats'].numpy()[k2]; q=q/np.linalg.norm(q,axis=1,keepdims=True); n=len(m)
    # forward, left, up -> right, up, back
    QB=np.array([.5,-.5,.5,.5]); B=np.array([[0,-1,0],[0,0,1],[-1,0,0.]]); w,x,y,zz=QB; Rm=np.array([[1-2*(y*y+zz*zz),2*(x*y-w*zz),2*(x*zz+w*y)],[2*(x*y+w*zz),1-2*(x*x+zz*zz),2*(y*zz-w*x)],[2*(x*zz-w*y),2*(y*zz+w*x),1-2*(x*x+y*y)]])
    if not np.allclose(Rm,B): 
        from scipy.spatial.transform import Rotation; r=Rotation.from_matrix(B).as_quat(); QB=np.array([r[3],r[0],r[1],r[2]])
    sh=np.zeros((n,3,3),np.float32); sh[:,0]=a['glow'].numpy()[k2]*.28209479; sh[:,1]=a['bend1'].numpy()[k2]@B.T/.5; sh[:,2]=a['bend2'].numpy()[k2]@B.T/.5  # half a metre is the largest swing
    parts.append(dict(means=(m@B.T).astype(np.float32),quats=quat_mul(QB,q).astype(np.float32),scales=np.exp(a['scales'].numpy()[k2]),opacities=ao[k2],rgb=a['sh0'].numpy()[k2]*.28209479+.5,sh=sh,limit=np.tile(np.float32([0,0,0,4,0]),(n,1)),kind=np.zeros(n,np.uint8),object=(a['oid'].round().long().numpy()[k2]+1).astype(np.uint8)))
    number={int(i):dict(n=j+1) for j,i in enumerate(A['ids'])}
else:
    from scipy.spatial.transform import Rotation
    B=np.array([[0,-1,0],[0,0,1],[-1,0,0.]]); r=Rotation.from_matrix(B).as_quat(); QB=np.array([r[3],r[0],r[1],r[2]])
# what a sun must know (light.py): turn of the surface in two bytes (0,0: none), open sky, light under the cloud
def turned(n): n=n/np.maximum(np.abs(n).sum(1,keepdims=True),1e-6); a=n[:,:2]; b=(1-np.abs(n[:,[1,0]]))*np.where(a>=0,1,-1); return np.where(n[:,2:]>=0,a,b)
def lamp(n,op,cl): none=np.abs(n).sum(1)<.5; e=(1+np.round(254*(turned(n)*.5+.5)))/255; e[none]=0; return np.c_[e,np.clip(op,0,1),np.clip(cl/1.25,0,1)].astype(np.float32)
LL=S.pop('_light',None); UP=np.array([[1,0,0],[0,0,-1],[0,1,0.]])  # map (east, north, up) -> page (x, y up, z south), rows times this
if LL is not None: LN,LO,LC=[LL[k].numpy() for k in ('normal','open','cloud')]; S['_light']=dict(world4=lamp(LN@UP,LO,LC),users4=lamp(LL['users_normal'].numpy()@np.array([[0,-1,0],[0,0,1],[-1,0,0.]]).T,LL['users_open'].numpy(),LL['users_cloud'].numpy()) if actors!='-' else None)
# the number of the colour rule of every point (looks.py), as four bytes
four=lambda i: (i.numpy().astype('<u4').view(np.uint8).reshape(-1,4)/255).astype(np.float32)
RL=S.pop('_rule',None); skies={k:v['sky'] for k,v in S.items() if 'sky' in v}; READY={k for k,v in S.items() if v.get('full')}; S={k:v for k,v in S.items() if k=='_light'}  # the old way, one colour per point and look, was softer and spotted: only the skies are left of it
if RL is not None: S['_rule']=dict(world4=four(RL['world']),users4=four(RL['users']) if RL['users'] is not None else None)
for k,v in S.items(): styles[k]=[v['world4'][keep]]+([v['users4'][k2]] if actors!='-' else [])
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
            parts.append(dict(means=p,quats=q,scales=whole['scales'][i],opacities=whole['opacities'][i],rgb=rgb,sh=np.zeros((len(i),3,3),np.float32),limit=np.tile(np.float32([0,0,0,4,0]),(len(i),1)),kind=np.zeros(len(i),np.uint8),object=np.full(len(i),n0+j+1,np.uint8))); num['n']=n0+j+1
            for k,v in S.items(): styles[k].append(v['world4'][i] if k!='_light' else lamp(LN[i]@LB,LO[i],LC[i]))
        elif len(i): parts.append({k:(v[i] if v is not None else None) for k,v in whole.items()}); [styles[k].append(v['world4'][i]) for k,v in S.items()]
        t=CUT['patches'][j]
        if t is not None and 'n' in num:
            p,q=local(t['means'],np.tile([1.,0,0,0],(len(t['means']),1))); parts.append(dict(means=p,quats=q,scales=t['scales'],opacities=t['opacities'],rgb=t['rgb'],sh=np.zeros((len(p),3,3),np.float32),limit=np.tile(np.float32([0,0,0,4,0]),(len(p),1)),kind=np.ones(len(p),np.uint8),object=np.full(len(p),n0+m0+j+1,np.uint8))); num['patch']=n0+m0+j+1
            for k,v in S.items(): styles[k].append(v['world4'][t['near'][:,0]] if k!='_light' else lamp(np.tile([[0,1.,0]],(len(p),1)),(LO[t['near']]*t['weight']).sum(1),(LC[t['near']]*t['weight']).sum(1)))
        if num: number[int(b['id'])]=num
json.dump(number,open(D+'numbers.json','w')); styles={k:np.concatenate(v) for k,v in styles.items()}
os.makedirs(OUT,exist_ok=True); n=write(OUT+'world.tsr',parts,styles,dict(clip=c,filmed=int(W0.get('filmed',len(op))),gates=[dict(zip(('x','z','dx','dz','from','to'),[round(float(v),4) for v in (r[0],-r[1],r[2],-r[3],r[4],r[5])])) for r in (GT if GT is not None else [])])); print('points',n,'file',round(os.path.getsize(OUT+'world.tsr')/1e6,1),'MB, looks',list(styles))
from sky import fill, seen_sky
seen=seen_sky(c,z)
def save(sky,name,full=False): cv2.imwrite(OUT+name,cv2.cvtColor((np.clip(cv2.resize(sky[0].permute(1,2,0).numpy() if full else fill(sky,seen),(4096,1024),interpolation=cv2.INTER_CUBIC),0,1)*255).astype(np.uint8),cv2.COLOR_RGB2BGR),[1,93])
save(W0['sky'],'sky.jpg')
# small clouds for a sun that can move (skies.py): red = how dense, green = how bright; the page lights them
if os.path.exists(WORK+'skies/sun.png'):
    a=cv2.cvtColor(cv2.imread(WORK+'skies/sun.png'),cv2.COLOR_BGR2RGB).astype(np.float32)/255; h,w=a.shape[:2]; q=a[...,0]/np.maximum(a[...,2],.05); q=q-np.median(q,1,keepdims=True); dense=np.clip((q-.07)/.33,0,1); dense=dense*dense*(3-2*dense); e=90-(np.arange(1024)+.5)*180/1024; y=np.clip((1-e/55)*h-.5,0,h-1).astype(np.float32); X,Y=np.meshgrid(((np.arange(4096)+.5)*w/4096-.5).astype(np.float32),y); o=[cv2.remap(v,X,Y,cv2.INTER_LINEAR)*((e>1)&(e<54))[:,None] for v in (dense,a.mean(-1))]; cv2.imwrite(OUT+'clouds.jpg',(np.dstack([o[0]*0,o[1],o[0]])*255).astype(np.uint8),[1,92])
for k,v in skies.items(): save(v,f'sky-{k}.jpg',k in READY)
# ---- what the camera of the phone added: brightness over time and the reflection in the windscreen
from pattern import windscreen, moves
windscreen(D,W0,OUT)
t=z['time']; json.dump(dict(t=[round(float(v-t[0]),3) for v in t],look=[[round(float(q),4) for q in r] for r in W0['look']],**(dict(pane=[[int(r[0]),int(r[1]),round(float(r[2]),2)] for r in moves(D,len(t))]) if os.path.exists(D+'pattern-at.npz') else {})),open(OUT+'film.json','w'),separators=(',',':'))
