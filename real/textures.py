"""Straightened film pictures of the walls and roof slopes of the modelled houses. Every wall is looked up in all film pictures that saw it; for each place the picture counts that came closest at the best angle;
what a car, hedge or tree hid stays open (alpha) and is continued by dress.py. The pictures are cleaned first: tone of the phone, reflections of the windscreen.
python textures.py <clip> <folder with houses.json, tone.npz> [names]   -> tex/<house>-<near|street|roofnear|roofstreet>.png (BGRA; alpha 255 free, 90 behind something, 0 never seen), 2 cm per dot"""
import sys,os; import json,math,numpy as np,cv2; from common import *; from concurrent.futures import ThreadPoolExecutor
c,B,*r_=sys.argv[1:]; B+='/'; D=WORK+c+'/'; os.makedirs(B+'tex',exist_ok=True); z=np.load(D+'scene.npz'); ps=np.load(D+'pose.npz'); R,C,K,keys=ps['R'],ps['C'],z['K'],z['keys']; n=len(keys); HS=json.load(open(B+'houses.json')); names=r_[0].split(',') if r_ else [h['name'] for h in HS]; STEP=.02; from dots import undot; from pattern import moves
TN=np.load(B+'tone.npz'); look=TN['look']; glass=TN['glass'].astype(np.float32); dark=TN['dark'].astype(np.float32); dots=np.load(D+'dots.npy',mmap_mode='r'); PT=np.load(D+'pattern.npy').astype(np.float32)/255; MV=moves(D,n)
def clean(i):
    I=undot(cv2.imread(f'{D}u/{keys[i]:05d}.jpg')[...,::-1].astype(np.float32),dots[i])/255; return (((I-glass)/dark-cv2.warpAffine(PT,np.float32([[1,0,MV[i,0]],[0,1,MV[i,1]]]),(W,H),borderMode=cv2.BORDER_REPLICATE)*float(MV[i,2])-look[i,3:])/np.exp(look[i,:3]))[...,::-1].astype(np.float32)
hood=cv2.dilate((cv2.imread(D+'uhood.png',0)>0).astype(np.uint8),np.ones((15,15)))>0
def ridge0(h): return 0. if h.get('roof')=='flat' else h['tilt']
def parts(h):
    """name -> origin, step along u, step along v (down), size in metres, mask of the outline"""
    o,X,Y=[np.r_[h[k],0] for k in ('o','X','Y')]; Zu=np.array([0,0,1.]); L,Dp,e,g=h['Lx'],h['Ly'],h['eaves'],h['ground']; t=math.tan(math.radians(h['tilt'])); hip=h.get('roof')=='hip'; hy=e+L/2*t; hx=e+Dp/2*t; c=math.cos(math.radians(h['tilt'])); s=math.sin(math.radians(h['tilt'])); P={}
    # seen from outside: near wall u runs towards the street (left house) ...; here simply u=y for the near wall and u=x for the street wall
    flat=h.get('roof')=='flat'; nt=e if hip or flat or h['ridge']=='y' else hx; st=e if hip or flat or h['ridge']=='x' else hy; P['near']=(o+Zu*nt,Y,-Zu,Dp,nt-g); P['street']=(o+Zu*st,X,-Zu,L,st-g); ov=h.get('over',.5)
    if flat: return P
    if h['ridge']=='y' or hip: ln=(L/2)/c+ov; P['roofnear']=(o-Y*ov+Zu*hy+X*(L/2),Y,-X*c-Zu*s,Dp+2*ov,ln)
    if h['ridge']=='x' or hip: ln=(Dp/2)/c+ov; P['roofstreet']=(o-X*ov+Zu*hx+Y*(Dp/2),X,-Y*c-Zu*s,L+2*ov,ln)
    return P
def texture(h,part):
    o,U,V,w,hh=parts(h)[part]; nw,nh=int(w/STEP),int(hh/STEP); u,v=np.meshgrid((np.arange(nw)+.5)*STEP,(np.arange(nh)+.5)*STEP); X=(o+u[...,None]*U+v[...,None]*V).astype(np.float32); N=np.cross(U,V); N/=np.linalg.norm(N); mid=o+U*w/2+V*hh/2; cand=[i for i in range(n) if np.linalg.norm(C[i]-mid)<34+max(w,hh)/2 and (mid-C[i])@R[i][2]>-max(w,hh)/2]
    acc=[]
    def one(i):
        q=(X-C[i].astype(np.float32))@R[i].T.astype(np.float32); d=q[...,2]; a=np.where(d>1.5,q[...,0]/np.maximum(d,.1)*K[0,0]+K[0,2],-9e3); b=np.where(d>1.5,q[...,1]/np.maximum(d,.1)*K[1,1]+K[1,2],-9e3); ok=(a>4)&(a<W-5)&(b>4)&(b<H-5)
        if ok.mean()<.02: return None
        m=np.fromfile(f'{D}plates/{i:04d}.map',np.uint8).reshape(216,384,2); far=.5*np.exp((m[...,0].astype(np.float32)-1)/254*math.log(400)); far[m[...,0]==0]=0; fm=cv2.remap(cv2.resize(far,(W,H),interpolation=cv2.INTER_NEAREST),a.astype(np.float32),b.astype(np.float32),cv2.INTER_NEAREST); lab=cv2.dilate((label(c_,keys[i])>0).astype(np.uint8),np.ones((13,13)))|hood; ok&=cv2.remap(lab.astype(np.uint8),a.astype(np.float32),b.astype(np.float32),cv2.INTER_NEAREST)==0
        free=ok&(fm>d*.93-.3); view=X-C[i].astype(np.float32); dist=np.linalg.norm(view,axis=-1); inc=np.abs(view@N.astype(np.float32))/dist; res=inc/np.maximum(dist,2.)
        t=cv2.remap(clean(i),a.astype(np.float32),b.astype(np.float32),cv2.INTER_CUBIC if True else 1); return t,np.where(free,res,0).astype(np.float32),np.where(ok,res,0).astype(np.float32)
    with ThreadPoolExecutor(6) as p: S_=[r for r in p.map(one,cand) if r is not None]
    if not S_: return None
    def blend(j):
        wt=np.stack([s[j] for s in S_]); soft=np.stack([cv2.GaussianBlur(w_,(0,0),6)*(w_>0) for w_ in wt]); best=soft.max(0); q=(soft/np.maximum(best,1e-9))**24*(wt>0); return sum(q[k][...,None]*S_[k][0] for k in range(len(S_)))/np.maximum(q.sum(0),1e-9)[...,None],best
    a,fa=blend(1); b,fb=blend(2); seen=fa>.004; out=np.where(seen[...,None],a,b); al=np.where(seen,255,np.where(fb>.004,90,0)).astype(np.uint8)
    # outline of a gable
    L=h['Lx'] if part=='street' else h['Ly']; t=math.tan(math.radians(h['tilt']))
    if part in ('near','street') and h.get('roof') not in ('hip','flat') and ((part=='street')==(h['ridge']=='y')): al[v<(np.abs(u-L/2)*t)]=0
    return np.dstack([np.clip(out,0,1)*255,al]).astype(np.uint8)
c_='city'
if __name__=='__main__':
    for h in HS:
        if h['name'] not in names: continue
        for part in parts(h):
            t=texture(h,part)
            if t is None: print(h['name'],part,'not seen'); continue
            cv2.imwrite(f"{B}tex/{h['name']}-{part}.png",t); print(h['name'],part,t.shape[:2],'free',round(float((t[...,3]==255).mean()),2),'behind something',round(float((t[...,3]==90).mean()),2),flush=True)
