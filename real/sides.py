"""From which side did the film see every road user, and in which colour? The page draws a filmed road user from its points only within these angles; from other sides
(looking back, from above, after a turn) it draws a clean model of about the same size in the measured colour.
python sides.py <clip>  ->  <work>/<clip>/sides.json {id: {view: [from, to] (bearing of the camera seen from the vehicle, radians, 0 = ahead, positive = right), near, paint: linear RGB, tone: colour in the film, form}}, written into scene.json as well"""
import sys, os, json, math, numpy as np, cv2
from common import *
c=sys.argv[1]; D=WORK+c+'/'; F=PUBLIC+c+'/scene.json'; S=json.load(open(F)); z=np.load(D+'scene.npz'); K,R,t,keys,C=z['K'],z['R'],z['t'],z['keys'],z['C']; O=S['origin']; hood=cv2.imread(D+'uhood.png',0) if os.path.exists(D+'uhood.png') else None
T=np.interp(np.arange(len(keys)),np.arange(len(keys)),np.linspace(0,S['duration'],len(keys)))
e=S['ego']; T=np.array([e['t'][int(np.argmin(np.hypot(np.array(e['x'])-O['x']-q[0],O['z']-np.array(e['z'])-q[1])+abs(np.array(e['t'])-T[i])*.02))] for i,q in enumerate(C)])  # second of the recording of every picture
def at(a,s):
    if a.get('still'): return a['x']-O['x'],O['z']-a['z'],a['y'],a['h']
    p=a['path']; f=lambda k: float(np.interp(s,p['t'],p[k])); return f('x')-O['x'],O['z']-f('z'),f('y'),float(np.interp(s,p['t'],np.unwrap(p['h'])))
def corners(a,s,lo,hi):
    x,y,h0,h=at(a,s); f=np.array([math.sin(h),math.cos(h),0]); r=np.array([math.cos(h),-math.sin(h),0]); l,w,H=a['size']; return np.array([[x,y,h0]+f*u*l/2+r*v*w/2+np.array([0,0,k*H]) for u in (-1,1) for v in (-1,1) for k in (lo,hi)])
def form(a):
    l,w,h=a['size']
    if a['kind'] in ('truck','bus','bike','motorbike','person'): return None
    return 'van' if h>1.85 or a['kind']=='van' else 'wagon' if l>4.65 and h>1.42 else 'sedan' if l>4.5 else 'hatch' if l>3.95 or l<3 else 'small'
def paint(a,L):
    """median of the lower body (doors, bonnet, tail) in the five largest views; windows and tyres lie above and below, black joints and white lamps drop out"""
    col=[]
    for i,area in sorted(L,key=lambda q:-q[1])[:5]:
        im=cv2.imread(f"{D}u/{keys[i]:05d}.jpg"); p=(R[i]@corners(a,T[i],.38,.62).T).T+t[i]; q=(K@p.T).T; q=q[:,:2]/q[:,2:]; m=np.zeros(im.shape[:2],np.uint8); cv2.fillConvexPoly(m,cv2.convexHull(q.astype(np.float32)).astype(np.int32),1)
        if hood is not None: m[hood>0]=0
        v=im[m>0][:,::-1]/255.
        if len(v)>150: g=v.max(1); lo,hi=np.quantile(g,[.35,.85]); col.append(np.median(v[(g>=lo)&(g<=hi)],0))
    if not col: return None,None
    v=np.median(col,0); seen=[round(float(q),3) for q in v]; v=np.where(v<=.04045,v/12.92,((v+.055)/1.055)**2.4)
    # from the picture to the paint: a flank sees only half the sky and the windscreen lays a veil over it (white cars were 0.28 to 0.55, black ones 0.07 to 0.1); the veil also takes colour away
    m=v.mean(); return [round(float(q),3) for q in np.clip((m+(v-m)*1.7-.045)*1.7,.008,.82)],seen
g=np.load(groundfile(c)); GS=float(g['step']); gz=lambda x,y: float(cv2.remap(g['height'].astype(np.float32),np.float32([[(x-g['x0'])/GS]]),np.float32([[(y-g['y0'])/GS]]),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)[0,0])
def stand(a):
    """height, pitch and roll of a parked car whose four wheels touch the ground (the modelled one where the film measured none)"""
    if a['id'] in REVIEW.get(c,{}).get('stands',{}): return [a['y'],a['p'],0.]
    x,y,_,h=at(a,0); l,w=max(3.6,a['size'][0])*.31,a['size'][1]*.42; f=(math.sin(h),math.cos(h)); r=(math.cos(h),-math.sin(h)); q=[(u,v,gz(x+f[0]*u*l+r[0]*v*w,y+f[1]*u*l+r[1]*v*w)) for u in (1,-1) for v in (1,-1)]
    m=sum(k[2] for k in q)/4; p=(q[0][2]+q[1][2]-q[2][2]-q[3][2])/(4*l); o=(q[0][2]+q[2][2]-q[1][2]-q[3][2])/(4*w); low=max(k[2]-m-p*k[0]*l-o*k[1]*w for k in q); return [round(m+max(0,low)*.5,3),round(math.atan(p),4),round(math.atan(o),4)]
out={}
for a in S['actors']:
    B=[]; L=[]; near=1e9
    for i in range(len(keys)):
        now=a['seen'][0]-.15<=T[i]<=a['seen'][1]+.15   # a parked car also counts in pictures where the finder missed it
        if not now and not (a.get('still') and np.hypot(C[i][0]-a['x']+O['x'],C[i][1]+a['z']-O['z'])<70): continue
        p=(R[i]@corners(a,T[i],0,1).T).T+t[i]
        if p[:,2].min()<.5: continue
        q=(K@p.T).T; q=q[:,:2]/q[:,2:]; lo,hi=q.min(0),q.max(0); w=max(0,min(hi[0],1920)-max(lo[0],0))*max(0,min(hi[1],1080)-max(lo[1],0)); whole=w/max(1,np.prod(hi-lo))
        if whole<.35: continue
        x,y,_,h=at(a,T[i]); dx,dn=C[i][0]-x,C[i][1]-y; B.append(math.atan2(dx*math.cos(h)-dn*math.sin(h),dx*math.sin(h)+dn*math.cos(h))); near=min(near,math.hypot(dx,dn))
        if whole>.95 and now: L.append((i,w))
    if not B: print(a['id'],a['kind'],'never in a picture'); continue
    B=np.sort(np.mod(B,2*np.pi)); gap=np.diff(np.r_[B,B[0]+2*np.pi]); k=int(np.argmax(gap)); lo=B[(k+1)%len(B)]; hi=B[k]; hi+=2*np.pi*(hi<lo); v=dict(view=[round(float(lo),3),round(float(hi),3)],near=round(near,1)); f=form(a)
    if a['id'] in REVIEW.get(c,{}).get('nomodel',[]): v['none']=1   # shown from its filmed side only, nothing from elsewhere
    if a['id'] in REVIEW.get(c,{}).get('walled',[]): a['walled']=True
    v['near']=REVIEW.get(c,{}).get('hidden',{}).get(a['id'],v['near'])   # a part of it was hidden in the whole film: the model stands in outside the replay
    p,tone=paint(a,L or [(i,1) for i in range(0)])
    if f: v['form']=f
    if p: v['paint']=p; v['tone']=tone   # tone: the body as the film shows it, the measure for a new paint (src/real-splats.js)
    if a['id'] in REVIEW.get(c,{}).get('cars',{}): q=REVIEW[c]['cars'][a['id']]; v['paint']=list(q[1]); v.update({'scan':q[0]} if q[0] else {})   # read by eye
    if a['id'] in REVIEW.get(c,{}).get('soft',[]): v['soft']=60
    if a.get('still') and a['kind']!='person': v['stand']=stand(a)
    out[a['id']]=v; print(a['id'],a['kind'],a['size'],'seen from',np.degrees(v['view']).round(),'near',v['near'],f,p)
json.dump(out,open(D+'sides.json','w'))
for a in S['actors']:
    for k in ('view','near','form','paint','tone','stand','none','scan','soft'): a.pop(k,None)
    a.update(out.get(a['id'],{}))
json.dump(S,open(F,'w'),separators=(',',':'))
