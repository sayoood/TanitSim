"""Everything TaniWorld needs to know about a drive except the pictures: way of the car, camera, road users, road surface, walls, map.
python scene.py <clip>  ->  public/real/<clip>/scene.json, ground.bin (then: node net.mjs <clip> for the lanes)"""
import sys, os, json, math, numpy as np, cv2
from scipy.ndimage import gaussian_filter1d, gaussian_filter
from common import *
c=sys.argv[1]; D=WORK+c+'/'; OUT=PUBLIC+c+'/'; os.makedirs(OUT,exist_ok=True)
z=np.load(D+'scene.npz'); g=np.load(pageground(c)); O=json.load(open(D+'objects.json')); M=json.load(open(os.path.dirname(os.path.abspath(__file__))+'/streets.json',encoding='utf8'))[c]; ox,oz=M.get('origin',[0,0]); t=z['time']; T0=t[0]; t=t-T0; R,C=z['R'],z['C']; h=float(g['camera']); S=float(g['step'])
g_=np.load(groundfile(c))
def gs(x,y): return gz(x,y,g_)
def gz(x,y,g=g): S=float(g['step']); i=np.clip((np.asarray(x)-g['x0'])/S,0,g['height'].shape[1]-1.001); j=np.clip((np.asarray(y)-g['y0'])/S,0,g['height'].shape[0]-1.001); a,b=np.floor(i).astype(int),np.floor(j).astype(int); u,v=i-a,j-b; H=g['height']; return H[b,a]*(1-u)*(1-v)+H[b,a+1]*u*(1-v)+H[b+1,a]*(1-u)*v+H[b+1,a+1]*u*v
# ---- the car: the camera sits FWD in front of its middle; direction of travel gives the turn of the phone in the car
FWD=.52; f=R[:,2]; yaw=np.unwrap(np.arctan2(f[:,1],f[:,0])); P=np.c_[[gaussian_filter1d(C[:,a],1.2) for a in range(3)]].T; vel=np.gradient(P,t,axis=0); sp=np.linalg.norm(vel[:,:2],axis=1); trav=np.unwrap(np.arctan2(vel[:,1],vel[:,0])); rate=np.gradient(gaussian_filter1d(yaw,2),t)
# at the camera the car slides sideways by yaw rate times its distance from the rear axle (1.475 + FWD)
slip=np.arctan2(rate*(1.475+FWD),np.maximum(sp,1)); ok=(sp>6)&(np.abs(rate)<.12); d=(yaw-trav+slip+np.pi)%(2*np.pi)-np.pi; mount=float(np.median(d[ok])); print('phone turned in the car by',round(math.degrees(mount),2),'degrees, scatter',round(math.degrees(float(np.std(d[ok]))),2))
head=gaussian_filter1d(yaw-mount,1.); X=P[:,0]-FWD*np.cos(head); Y=P[:,1]-FWD*np.sin(head); L=1.45; W2=.8
q=lambda a,b: gz(X+a*np.cos(head)-b*np.sin(head),Y+a*np.sin(head)+b*np.cos(head)); fr=(q(L,W2)+q(L,-W2))/2; re=(q(-L,W2)+q(-L,-W2))/2; le=(q(L,W2)+q(-L,W2))/2; ri=(q(L,-W2)+q(-L,-W2))/2; gx=gaussian_filter1d((fr+re)/2,1.5); pitch=gaussian_filter1d(np.arctan2(fr-re,2*L),1.5); roll=gaussian_filter1d(np.arctan2(ri-le,2*W2),1.5)
r=lambda a,n=3: [round(float(v),n) for v in a]
hdg=lambda a: (math.pi/2-np.asarray(a)+np.pi)%(2*np.pi)-np.pi
ego=dict(t=r(t),x=r(ox+X),y=r(gx),z=r(oz-Y),h=r(hdg(head),4),pitch=r(pitch,4),roll=r(roll,4))
# camera to world for three.js, column by column
A=np.array([[1.,0,0],[0,0,1],[0,-1,0]]); cam=[]; Rc,Cc=(lambda q: (q['R'],q['C']))(np.load(D+'pose.npz')) if os.path.exists(D+'pose.npz') else (R,C)  # places measured again during the training (pack.py)
for i in range(len(t)): m=np.eye(4); m[:3,0]=A@Rc[i][0]; m[:3,1]=-A@Rc[i][1]; m[:3,2]=-A@Rc[i][2]; m[:3,3]=A@Cc[i]+[ox,0,oz]; cam.append(r(m.T.ravel(),5))
pc=float(np.median(-np.degrees(np.arcsin(f[:,2]))+np.degrees(pitch))); camera=dict(f=round(float(z['K'][0,0]),1),w=W,h=H,up=round(h,3),forward=FWD,yaw=round(-math.degrees(mount),2),pitch=round(-pc,2),path=dict(t=r(t),m=cam))
# ---- road users: their way continues before and after it was seen, beside the way of the car
E=np.c_[X,Y]; ES=np.r_[0,np.cumsum(np.linalg.norm(np.diff(E,axis=0),axis=1))]
def beyond(p,v,back,dist=60):
    """points that go on from p: parallel to the driven way, or straight on where there is none"""
    k=int(np.argmin(np.linalg.norm(E-p,axis=1))); n=np.array([-math.sin(head[k]),math.cos(head[k])]); off=float((p-E[k])@n); along=math.cos(head[k])*v[0]+math.sin(head[k])*v[1]; near=np.linalg.norm(p-E[k])
    out=[]; u=np.asarray(v)/max(1e-6,np.linalg.norm(v)); s=ES[k]; sg=1 if along>0 else -1
    for m in np.arange(2,dist,2.):
        w=s+sg*m
        if near<14 and 0<w<ES[-1] and abs(along)>.75*np.linalg.norm(v): x=np.interp(w,ES,X); y=np.interp(w,ES,Y); a=np.interp(w,ES,head); out.append([x-off*math.sin(a),y+off*math.cos(a)])
        else: last=np.array(out[-1]) if out else p; out.append(list(last+u*2))
    return np.array(out)
def soft(a,s):
    """smooth, with the way going on in its own direction at both ends. The plain filter mirrors it there, and every car braked for a moment where the film first and last saw it"""
    n=int(4*s+.5); return gaussian_filter1d(np.pad(a,n,mode='reflect',reflect_type='odd'),s)[n:-n] if len(a)>1 else a
SIDES=json.load(open(D+'sides.json')) if os.path.exists(D+'sides.json') else {}  # from which side it was filmed, colour (sides.py)
act=[]; AP=None; NUM=json.load(open(D+'numbers.json')) if os.path.exists(D+'numbers.json') else {}
if len(sys.argv)>2:
    import torch; AP=torch.load(D+sys.argv[2]+'/actors.pt',map_location='cpu',weights_only=False)
for o in O:
    if o.get('drop') or o['id'] in REVIEW.get(c,{}).get('ghosts',[]): continue
    a=dict(id=o['id'],**{'n':0,**NUM.get(str(o['id']),{})},kind=o['kind'],size=o['size'],still=o['still'],seen=[round(float(np.interp(o['first'],z['keys'],t)),2),round(float(np.interp(o['last'],z['keys'],t)),2)]); xy=np.array(o['xy']); ya=np.unwrap(np.array(o['yaw'])); tk=np.interp(o['keys'],z['keys'],t); up=np.array(o.get('up',[0.]*len(tk)))
    if AP is not None and o['id'] in AP['ids']:
        # places as refined in the training of the road users
        j=AP['ids'].index(o['id']); sn=np.flatnonzero(AP['seen'][j].numpy()); a['n']=j+1; o['xy']=AP['place'][j,sn,:2].numpy().tolist(); o['yaw']=AP['yaw'][j,sn].numpy().tolist(); o['keys']=[int(AP['keys'][q]) for q in sn]; up=AP['place'][j,sn,2].numpy()-gz(*np.array(o['xy']).T); xy=np.array(o['xy']); ya=np.unwrap(np.array(o['yaw'])); tk=np.interp(o['keys'],z['keys'],t); lv=AP['lit'][j,sn].numpy(); a['lit']=dict(t=r(tk,2),v=r(lv,2))
        if bool(AP['alive'][j]): sw=AP['swing'][j,sn].numpy(); a['swing']=dict(t=r(tk,2),a=r(sw[:,0],3),b=r(sw[:,1],3))
    # the points of a parked car were cut out over the measured ground (pack.py), so they must also be placed over it, not over the modelled one
    if o['still']: a.update(p=round(float(np.arctan2(gs(xy[0,0]+o['size'][0]*.4*np.cos(ya[0]),xy[0,1]+o['size'][0]*.4*np.sin(ya[0]))-gs(xy[0,0]-o['size'][0]*.4*np.cos(ya[0]),xy[0,1]-o['size'][0]*.4*np.sin(ya[0])),o['size'][0]*.8)),4) if o['kind']!='person' else 0,x=round(ox+float(xy[0,0]),3),y=round(float(gs(*xy[0])+up[0]),3),z=round(oz-float(xy[0,1]),3),h=round(float(hdg(ya[0])),4))
    else:
        # ten places per second, smooth
        tt=np.arange(tk[0],tk[-1]+1e-6,.1); x=soft(np.interp(tt,tk,xy[:,0]),2.); y=soft(np.interp(tt,tk,xy[:,1]),2.); yy=np.interp(tt,tk,ya); lift=gaussian_filter1d(np.interp(tt,tk,up),3.); v0=np.array([x[min(5,len(x)-1)]-x[0],y[min(5,len(y)-1)]-y[0]])/max(.1,tt[min(5,len(tt)-1)]-tt[0]); v1=np.array([x[-1]-x[max(0,len(x)-6)],y[-1]-y[max(0,len(y)-6)]])/max(.1,tt[-1]-tt[max(0,len(tt)-6)])
        if o['kind']!='person' and np.linalg.norm(v1)>1.5:
            q=beyond(np.array([x[-1],y[-1]]),v1,False); n=len(q); s=np.linalg.norm(v1); x=np.r_[x,q[:,0]]; y=np.r_[y,q[:,1]]; tt=np.r_[tt,tt[-1]+np.arange(1,n+1)*2/s]; e=np.arctan2(np.gradient(y),np.gradient(x)); yy=np.r_[yy,np.unwrap(np.r_[yy[-1],e[-n:]])[1:]]; lift=np.r_[lift,lift[-1]*np.exp(-np.arange(1,n+1)/8)]
            # the same ten places per second, and no kink where the filmed way ends
            u=np.arange(tt[0],tt[-1],.1); x,y,yy,lift=[np.interp(u,tt,q) for q in (x,y,yy,lift)]; tt=u; w=np.clip((u-tk[-1]+.7)/.7,0,1); w=w*w*(3-2*w); x,y,yy=[q*(1-w)+soft(q,4.)*w for q in (x,y,yy)]
        Lh=o['size'][0]*.4; pt=np.arctan2(gz(x+Lh*np.cos(yy),y+Lh*np.sin(yy))-gz(x-Lh*np.cos(yy),y-Lh*np.sin(yy)),2*Lh) if o['kind']!='person' else x*0; a['path']=dict(t=r(tt),x=r(ox+x),y=r(gz(x,y)+lift),z=r(oz-y),h=r(hdg(yy),4),p=r(gaussian_filter1d(pt,2),4))
    a.update(SIDES.get(str(o['id']),{})); act.append(a)
# ---- road surface on a 40 cm grid: height in 2 mm steps, kind of surface
st=2; H2=g['height'][::st,::st]; mask=(g['mask']|g['mask2'] if 'mask2' in g else g['mask'])[::st,::st]; ny,nx=H2.shape; kind=np.zeros((ny,nx),np.uint8); yy,xx=np.mgrid[0:ny,0:nx]; px=np.c_[(g['x0']+xx.ravel()*S*st),(g['y0']+yy.ravel()*S*st)]; kind[mask]=2
for name,code in (('paving',2),('grass',3),('asphalt',1)):
    for poly in M['areas'].get(name,[]):
        q=np.array([[(x-g['x0'])/(S*st),(y-g['y0'])/(S*st)] for x,y in poly],np.float32); m=np.zeros((ny,nx),np.uint8); cv2.fillPoly(m,[np.round(q).astype(np.int32)],1); kind[m>0]=code
with open(OUT+'ground.bin','wb') as fo: fo.write(np.clip(np.round(H2*500),-32000,32000).astype(np.int16).tobytes()); fo.write(kind.tobytes())
def lamps():
    """lamps found in the painted night (lamps.py), and those on the modelled posts (street3d.py) where none was found within 7 m"""
    a=json.load(open(D+'lamps.json')) if os.path.exists(D+'lamps.json') else []
    for q in json.load(open(D+'lamps-posts.json')) if os.path.exists(D+'lamps-posts.json') else []:
        if all(math.hypot(q['x']-p['x'],q['y']-p['y'])>7 for p in a): a.append(q)
    return a
scene=dict(schema='tani.real/1',id=c,name=M['name'],duration=round(float(t[-1]),3),origin=dict(x=ox,z=oz),ego=ego,camera=camera,actors=act,ground=dict(x0=float(g['x0']),y0=float(g['y0']),step=S*st,nx=nx,ny=ny),solids=M.get('solids',[])+(json.load(open(D+'solids.json')) if os.path.exists(D+'solids.json') else []),signals=M.get('signals',[]),lamps=M.get('lamps',[])+([dict(x=q['x'],y=q['z'],z=-q['y']) for q in lamps()]),net=None)
json.dump(scene,open(OUT+'scene.json','w'),separators=(',',':')); print('written',OUT,round(os.path.getsize(OUT+'scene.json')/1e6,2),'MB,',len(act),'road users,',sum(a['still'] for a in act),'still')
