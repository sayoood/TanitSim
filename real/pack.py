"""World, road users, looks and sky of a drive as files for the browser.
python pack.py <clip> <world> <actors or -> [key=value: cut, cap, road=<folder of yard.py>: one hue for the tar, chain=0.2: long points become chains of short ones, see chains.py, blots=16: degrees taken off the limit of big soft points in the air, bonnet=5: road points nearer than this many metres give way to the modelled road]  ->  public/real/<clip>/world.tsr, sky*.jpg, film.json
Object numbers: road users that move, then parked vehicles (cut.py), then the clean road below each parked vehicle; <work>/<clip>/numbers.json tells scene.py."""
import sys, os, json, math, numpy as np, torch, cv2
from scipy.ndimage import gaussian_filter
from common import *
from export import write, from_torch, quat_mul
c,world,actors=sys.argv[1:4]; o=dict(cut=.02,cap=1800000,road='',chain=0.,blots=0.,bonnet=0.); 
for a in sys.argv[4:]: k,v=a.split('=',1); o[k]=v if o[k]=='' else type(o[k])(float(v))
D=WORK+c+'/'; OUT=PUBLIC+c+'/'; W0=torch.load(D+world+'/world.pt',map_location='cpu',weights_only=False); g=np.load(groundfile(c)); z=np.load(D+'scene.npz')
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
CUT=torch.load(D+world+'/parked.pt',map_location='cpu',weights_only=False) if os.path.exists(D+world+'/parked.pt') else None; owner=CUT['owner'].numpy().copy() if CUT is not None else np.zeros(len(op),np.int32)
for n_,b_ in enumerate(CUT['boxes'] if CUT is not None else []):   # whatever is inside its box belongs to a parked car, also where another car hid it in the film (cut.py goes by outlines)
    if b_['id'] in REVIEW[c].get('place',{}): b_['x'],b_['y']=REVIEW[c]['place'][b_['id']]
    u_=REVIEW[c].get('box',{}).get(b_['id'],(.25,.2,.15) if b_['id'] in REVIEW[c].get('nose',{}) else (.15,.15,.15)); m_=s['means'].numpy(); e_=m_[:,:2]-[b_['x'],b_['y']]; f_=e_[:,0]*math.cos(b_['yaw'])+e_[:,1]*math.sin(b_['yaw']); l_=e_[:,1]*math.cos(b_['yaw'])-e_[:,0]*math.sin(b_['yaw']); i_=np.flatnonzero((owner==0)&(np.abs(f_)<b_['size'][0]/2+u_[0])&(np.abs(l_)<b_['size'][1]/2+u_[1])); h_=m_[i_,2]-g['height'][((m_[i_,1]-g['y0'])/g['step']).astype(int).clip(0,g['height'].shape[0]-1),((m_[i_,0]-g['x0'])/g['step']).astype(int).clip(0,g['height'].shape[1]-1)]-(b_['up'] if b_['id'] in REVIEW[c].get('stands',{}) else 0); owner[i_[(h_>.12)&(h_<b_['size'][2]+u_[2])]]=n_+1; j_=i_[np.abs(h_)<=.12]; b0=s['sh0'].numpy()[j_]@np.float32([.3,.59,.11])*.28209479+.5; bright=j_[b0>.36]; keep[bright]=False   # road under a parked car is in its shadow: what is bright there is the colour of its bumper, seen in line with the road
for id_,e_ in REVIEW[c].get('ends',{}).items():   # the road where this moving car comes to rest was only ever seen in its shadow, or through its bumper: such points go, the clean ground picture lies below
    _,x_,y_,a_=e_['way'][-1]; L_,W_=REVIEW[c]['size'][id_][:2]; m_=s['means'].numpy(); q_=m_[:,:2]-[x_,y_]; f_=q_[:,0]*math.sin(a_)+q_[:,1]*math.cos(a_); l_=q_[:,0]*math.cos(a_)-q_[:,1]*math.sin(a_); i_=np.flatnonzero(keep&(owner==0)&(np.abs(f_)<L_/2+5)&(np.abs(l_)<W_/2+.7))
    h_=m_[i_,2]-g['height'][((m_[i_,1]-g['y0'])/g['step']).astype(int).clip(0,g['height'].shape[0]-1),((m_[i_,0]-g['x0'])/g['step']).astype(int).clip(0,g['height'].shape[1]-1)]; i_=i_[np.abs(h_)<.3]; b0=s['sh0'].numpy()[i_]@np.float32([.3,.59,.11])*.28209479+.5; odd=np.abs(b0.ravel()-np.median(b0))>.14; keep[i_[odd]]=False; print('road where car',id_,'comes to rest:',int(odd.sum()),'of',len(i_),'points left out')
own=keep&(owner>0); keep&=owner==0; number={}
def calm(q):
    """One hue along the tar. The training hides a part of the windscreen's colours in the road: patches of violet and green, a few steps strong, which the film does not have. Every road point keeps
    its brightness; its hue comes from the clean ground picture, which was put together from many film pictures: there a red cycle path is red and a stain is not. The exact replay gets its own colours back through the fine structure."""
    from branches import Main
    m=Main(o['road']+'/'); y=np.load(o['road']+'/yard.npz'); road=y['road']; X=q['means']; St=float(g['step']); j=((X[:,1]-g['y0'])/St).astype(int).clip(0,g['height'].shape[0]-1); i=((X[:,0]-g['x0'])/St).astype(int).clip(0,g['height'].shape[1]-1); low=np.flatnonzero(np.abs(X[:,2]-g['height'][j,i])<.2)
    t,d,_=m.at(X[low,:2]); a=((t-m.s0)/m.CE).astype(int).clip(0,road.shape[0]-1); b=((d+m.WD)/m.CE).astype(int).clip(0,road.shape[1]-1); on=(road[a,b]>0)&(np.abs(d)<m.WD-1); k,t=low[on],t[on]
    # A colour that changes with the direction is only known for the directions of the film. Near the car the road is seen steeper than there, and grey tar turned blue. So the colour is fixed to the middle direction of the film
    if q['sh'] is not None: v=-q['limit'][k,:3]; f=q['sh'][k]; q['rgb'][k]=(q['rgb'][k]+.85*.4886025*(-v[:,1:2]*f[:,0]+v[:,2:3]*f[:,1]-v[:,0:1]*f[:,2])*(q['limit'][k,3:4]<3.1)).clip(0,1).astype(q['rgb'].dtype); q['sh'][k]=f*.15
    C_=q['rgb'][k].astype(np.float64); h=np.c_[C_[:,0]-C_[:,1],C_[:,2]-C_[:,1]]; Y_=C_@[.3,.59,.11]
    J_=json.load(open(o['road']+'/yard-pieces.json')); dot=float(y['dot']); P_=np.hstack([cv2.imread(f"{o['road']}/full/yard-{n_}.png")[:,:J_['step']+(0 if n_<J_['pieces']-1 else 9999)] for n_ in range(J_['pieces'])]).astype(np.float32)
    iy,ix=((m.WD-d[on])/dot).astype(int).clip(0,P_.shape[0]-1),((t-m.s0)/dot).astype(int).clip(0,P_.shape[1]-1); hue=np.stack([cv2.GaussianBlur(P_[:,:,u_]-P_[:,:,1],(0,0),.2/dot)[iy,ix]/255 for u_ in (2,0)],-1).astype(np.float64)
    at=np.arange(t.min(),t.max()+4,4.); mid=np.array([np.median((h-hue)[np.abs(t-v)<12],0) if (np.abs(t-v)<12).sum()>30 else [np.nan]*2 for v in at]); ok=~np.isnan(mid[:,0]); mid=hue+np.stack([np.interp(t,at[ok],mid[ok,u]) for u in (0,1)],-1); e=h-mid; r=np.linalg.norm(e,axis=1); w=np.full(len(e),.93)
    h2=h-e*w[:,None]; G=Y_-.3*h2[:,0]-.11*h2[:,1]; q['rgb'][k]=np.stack([G+h2[:,0],G,G+h2[:,1]],-1).clip(0,1).astype(q['rgb'].dtype)
    if q['sh'] is not None: v=q['sh'][k]; f=v.mean(2,keepdims=True); q['sh'][k]=f+(v-f)*(1-.8*w)[:,None,None]
    print('one hue on the road:',len(k),'points, before',np.quantile(r*255,[.5,.9]).round(1),'after',np.quantile(np.linalg.norm(h2-mid,axis=1)*255,[.5,.9]).round(1))
    # Long points in the road that are clearly brighter or darker than the clean ground picture (put together from many pictures) hold the sky's mirror image of one moment or the edge of the bonnet: they take its brightness
    P_=cv2.GaussianBlur(P_@np.float32([.11,.59,.3]),(0,0),2)/255
    lg=q['scales'][k].max(1)>.45; k3,t3,d3=k[lg],t[lg],d[on][lg]; e3=(q['rgb'][k3].astype(np.float64)@[.3,.59,.11])-P_[((m.WD-d3)/dot).astype(int).clip(0,P_.shape[0]-1),((t3-m.s0)/dot).astype(int).clip(0,P_.shape[1]-1)]
    off=np.array([np.median(e3[np.abs(t3-v)<12]) if (np.abs(t3-v)<12).sum()>30 else np.nan for v in at]); ok=~np.isnan(off); e3-=np.interp(t3,at[ok],off[ok]); u=np.clip((np.abs(e3)-10/255)/(14/255),0,1); w3=.9*u*u*(3-2*u); q['rgb'][k3]=(q['rgb'][k3]-(e3*w3)[:,None]).clip(0,1).astype(q['rgb'].dtype)
    if q['sh'] is not None: q['sh'][k3]=q['sh'][k3]*(1-.7*w3)[:,None,None].astype(q['sh'].dtype)
    print('bands in the road:',int((w3>.3).sum()),'of',len(k3),'long points'); return q
def driven(q):
    """The car itself and the other filmed cars drove through the space over their ways, so nothing stands there. The training still puts pale lines of many metres into it, which rise out of the tar towards the camera: the sky's mirror
    image in wet tar, reflections of the windscreen. From the filmed place they lie on the road, from beside it they are bands in the air."""
    from scipy.spatial import cKDTree
    V=[(np.load(D+'pose.npz')['C'][:,:2],1.4)]
    if os.path.exists(OUT+'scene.json'):
        S_=json.load(open(OUT+'scene.json')); O_=S_['origin']
        for a in S_['actors']:
            if not a['still'] and a['kind']!='person' and a.get('path'): p=a['path']; u=np.array(p['t'])<=a['seen'][1]; V.append((np.stack([np.array(p['x'])[u]-O_['x'],O_['z']-np.array(p['z'])[u]],1),a['size'][1]/2-.1))
    W=[]
    for C,half in V:
        if len(C)<3: continue
        F=np.gradient(C,axis=0); go=np.linalg.norm(F,axis=1)>.02; F=F[go]/np.linalg.norm(F[go],axis=1)[:,None]; W.append(np.c_[C[go],F,np.full(go.sum(),half)])
    W=np.concatenate(W); C,F,half=W[:,:2],W[:,2:4],W[:,4]; mine=np.arange(len(W))<np.count_nonzero(half==1.4); T_=cKDTree(C[:,:2]); X=q['means']; S_=q['scales']; Q_=q['quats']/np.linalg.norm(q['quats'],axis=1,keepdims=True); w,x,y,z_=Q_.T
    M=np.stack([1-2*(y*y+z_*z_),2*(x*y-w*z_),2*(x*z_+w*y),2*(x*y+w*z_),1-2*(x*x+z_*z_),2*(y*z_-w*x),2*(x*z_-w*y),2*(y*z_+w*x),1-2*(x*x+y*y)],1).reshape(-1,3,3); n_=np.arange(len(X)); ax=M[n_,:,S_.argmax(1)]*S_.max(1)[:,None]; hit=np.zeros(len(X),bool)
    from branches import Main
    m=Main(o['road']+'/'); road=np.load(o['road']+'/yard.npz')['road']; lying=np.flatnonzero((S_.max(1)>.6)&(np.abs(ax[:,2])<.6*S_.max(1)))
    for u in (-2,-1.5,-1,-.5,0,.5,1,1.5,2):
        P=X+ax*u; d,k=T_.query(P[:,:2],workers=8,distance_upper_bound=2.); ok=np.flatnonzero(np.isfinite(d)); r=P[ok,:2]-C[k[ok],:2]; f=F[k[ok]]; side=np.abs(f[:,0]*r[:,1]-f[:,1]*r[:,0]); al=np.abs((f*r).sum(1)); j=((P[ok,1]-g['y0'])/g['step']).astype(int).clip(0,g['height'].shape[0]-1); i=((P[ok,0]-g['x0'])/g['step']).astype(int).clip(0,g['height'].shape[1]-1); h=P[ok,2]-g['height'][j,i]; hit[ok[(side<half[k[ok]])&(al<1.5)&(h>.13)&(h<1.3)&(mine[k[ok]]|(S_[ok].max(1)>.6))]]=True   # the ways of others are less exact: only long points go there
        P=P[lying]; t_,d_,in_=m.at(P[:,:2]); a=((t_-m.s0)/m.CE).astype(int).clip(0,road.shape[0]-1); b=((d_+m.WD)/m.CE).astype(int).clip(0,road.shape[1]-1); h=P[:,2]-g['height'][((P[:,1]-g['y0'])/g['step']).astype(int).clip(0,g['height'].shape[0]-1),((P[:,0]-g['x0'])/g['step']).astype(int).clip(0,g['height'].shape[1]-1)]; hit[lying[in_&(road[a,b]>0)&(np.abs(d_)<m.WD-1)&(h>.13)&(h<1.3)]]=True   # over the rest of the road nothing metre-long lies in the air
    # what the wet tar mirrors stands upside down under the road; near the car, where the road's own points give way to the modelled road, it would shine through
    h=X[:,2]-g['height'][((X[:,1]-g['y0'])/g['step']).astype(int).clip(0,g['height'].shape[0]-1),((X[:,0]-g['x0'])/g['step']).astype(int).clip(0,g['height'].shape[1]-1)]; deep=np.flatnonzero((h<-.1)&(h>-30)); t_,d_,in_=m.at(X[deep,:2]); a=((t_-m.s0)/m.CE).astype(int).clip(0,road.shape[0]-1); b=((d_+m.WD)/m.CE).astype(int).clip(0,road.shape[1]-1); deep=deep[in_&(road[a,b]>0)&(np.abs(d_)<m.WD-1)]; q['opacities'][deep]=0; print('mirror images under the road:',len(deep))
    hit&=owner==0   # parked cars
    q['opacities'][hit]=0; print('points in the space that filmed cars drove through:',int(hit.sum()),'longest',np.quantile(S_.max(1)[hit],[.5,.9,1]).round(2) if hit.any() else ''); return q
part=from_torch(W0,g,-1.); zone=W0['limit'].get('zone') if W0.get('limit') else None; GT=W0['limit'].get('gates') if W0.get('limit') else None
if zone is not None: q=zone.numpy().astype(int); part['kind']=(part['kind'].astype(int)|(np.abs(q)<<1)|((q<0)<<6)).astype(np.uint8)
if o['road']: part=driven(calm(part)); keep&=part['opacities']>o['cut']
if o['blots']:
    # Big soft points away from every measured surface: haze between branches, bits of sky, things that the film saw only in passing. In the film's own view they belong to the picture, from the side they are blots.
    from scipy.spatial import cKDTree
    nf=int(W0.get('filmed',len(op))); s2=np.sort(part['scales'],1)[:,1]; ways=np.load(D+'pose.npz')['C']; e_=cKDTree(ways).query(part['means'],workers=8)[0]; big=np.flatnonzero((s2>.07)&(s2>.006*e_)&(e_<120)&(np.arange(len(s2))<nf)); air=cKDTree(np.load(D+'solid.npz')['v']).query(part['means'][big],workers=8,distance_upper_bound=.25)[0]; on=big[np.isfinite(air)]; on=on[s2[on]>.035*np.maximum(e_[on],3)]; big=big[~np.isfinite(air)]
    part['limit'][big,3]=np.maximum(part['limit'][big,3]-np.radians(o['blots']),np.radians(8)); part['limit'][on,3]=np.maximum(part['limit'][on,3]-np.radians(.35*o['blots']),np.radians(8)); print('big soft points in the air:',len(big),'very soft ones on surfaces',len(on),'of',nf)
if o['bonnet']:
    # The film sees the road only from the edge of the bonnet on. What the points show nearer than that is a guess with dark smears from the bonnet; the ground of yard.py was put together from pictures that saw it.
    m_=part['means']; j_=((m_[:,1]-g['y0'])/g['step']).astype(int).clip(0,g['height'].shape[0]-1); i_=((m_[:,0]-g['x0'])/g['step']).astype(int).clip(0,g['height'].shape[1]-1); low=np.flatnonzero(((part['kind']&1)>0)|(np.abs(m_[:,2]-g['height'][j_,i_])<.4)); part['limit'][low,4]=np.maximum(part['limit'][low,4],o['bonnet']); print('road points that keep away from the eye:',len(low))
whole=part; part={k:(v[keep] if v is not None else None) for k,v in part.items()}; at_=np.arange(len(part['means']))
if o['chain']:
    from chains import chains
    was=part['scales'].max(1); q=part['quats']/np.linalg.norm(part['quats'],axis=1,keepdims=True); w,x,y_,z_=q.T; lying=(was>.6)&(np.abs(np.stack([2*(x*z_-w*y_),2*(y_*z_+w*x),1-2*(x*x+y_*y_)],1)[np.arange(len(was)),part['scales'].argmax(1)])<.6); part,at_=chains(part,np.load(D+'pose.npz')['C'],o['chain'])
    if o['road']:   # the same rule for every piece: over the road lies nothing metre-long, and under it nothing is seen
        from branches import Main
        m=Main(o['road']+'/'); road=np.load(o['road']+'/yard.npz')['road']; X=part['means']; h=X[:,2]-g['height'][((X[:,1]-g['y0'])/g['step']).astype(int).clip(0,g['height'].shape[0]-1),((X[:,0]-g['x0'])/g['step']).astype(int).clip(0,g['height'].shape[1]-1)]; cut_=lying[at_]&(part['scales'].max(1)<was[at_]*.99); sheen=cut_&(np.abs(h)<=.13)&(part['rgb'][:,2]-part['rgb'][:,0]>.045)   # sheen: a long blue piece in the surface is the sky mirrored in it, not paint
        i=np.flatnonzero((h<-.07)&(h>-30)|(h>.13)&(h<1.3)&cut_|sheen)
        t_,d_,in_=m.at(X[i,:2]); a=((t_-m.s0)/m.CE).astype(int).clip(0,road.shape[0]-1); b=((d_+m.WD)/m.CE).astype(int).clip(0,road.shape[1]-1); i=i[in_&(road[a,b]>0)&(np.abs(d_)<m.WD-1)]; stay=np.ones(len(X),bool); stay[i]=False; part={k:(v[stay] if v is not None else None) for k,v in part.items()}; at_=at_[stay]; print('pieces over and under the road that went:',len(i))
parts=[part]; styles={}; S=torch.load(D+world+'/styles.pt') if os.path.exists(D+world+'/styles.pt') else {}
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
for k,v in S.items(): styles[k]=[v['world4'][keep][at_]]+([v['users4'][k2]] if actors!='-' else [])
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
