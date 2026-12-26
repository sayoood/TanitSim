"""Raw distances (viewdepth.py) brought to metres with the known road: python fitdepth.py <clip> <folder> <raw.npz> <out folder> [soft=70]   writes <out folder>/<name>-new.npz like build.py
One correction for the whole picture (scale and offset of the inverse distance), taken from the road and its kerbs, checked with the 3D points; no local bending: walls stay flat."""
import sys, os, json, numpy as np, cv2
from scipy.spatial import cKDTree
from quilt import *
def ground(c,v,road,half,reach=.6):
    """distance at which every line of sight meets the new road, and where it does"""
    n=road['nodes']; h,w=v['h'],v['w']; y,x=np.mgrid[0:h,0:w].astype(np.float32); f=v['f']; ray=np.stack([(x+.5-w/2)/f,(y+.5-h*v['cy'])/f,np.ones_like(x)],-1)@np.array(v['M'],np.float32); X=np.array(v['X']); t=cKDTree(n[:,:2]); low=ray[...,2]<-.012; z=np.where(low,1.4/np.maximum(-ray[...,2],.012),200.)
    for _ in range(5): p=X+ray*z[...,None]; e,j=t.query(p[::4,::4,:2].reshape(-1,2),workers=8); q=cv2.resize(n[j,2].reshape(p[::4,::4,0].shape).astype(np.float32),(w,h),interpolation=cv2.INTER_LINEAR); z=np.where(low,np.clip(.5*z+.5*(X[2]-q)/np.maximum(-ray[...,2],.012),.5,200),z)
    p=X+ray*z[...,None]; e,_=t.query(p[::2,::2,:2].reshape(-1,2),workers=8); e=cv2.resize(e.reshape(p[::2,::2,0].shape).astype(np.float32),(w,h),interpolation=cv2.INTER_LINEAR); return z.astype(np.float32),low&(z<80)&(e<half-reach)
def fit(d,t,ok,w=None,more=None):
    s=np.flatnonzero(ok.ravel()); s=s[::max(1,len(s)//60000)]; di,ti=d.ravel()[s],t.ravel()[s]; k0=np.ones(len(s)) if w is None else w.ravel()[s]
    if more is not None and len(more[0])>12: k0=k0/k0.sum(); w2=more[2]/more[2].sum()*2.; di,ti,k0=np.r_[di,more[0]],np.r_[ti,more[1]],np.r_[k0,w2]
    else: k0=k0/k0.sum()
    o_=np.argsort(di/ti); f,b=float((di/ti)[o_][np.searchsorted(np.cumsum(k0[o_]),k0.sum()/2)]),0.
    for q in np.geomspace(.5,.03,24): e=ti*(f/di+b)-1; k=k0/(1+(e/q)**2); u,v=ti/di,ti; f,b=np.linalg.solve([[np.sum(k*u*u),np.sum(k*u*v)],[np.sum(k*u*v),np.sum(k*v*v)+.01*k.sum()]],[np.sum(k*u),np.sum(k*v)])
    return f,b,float(np.median(np.abs(ti*(f/di+b)-1)))
def shared(g,I,sift=None):
    """the same details in neighbouring pictures, whose cameras are known: {name: list of (x, y, distance, weight)}. A match counts only on its epipolar line and in front of both cameras"""
    S=cv2.SIFT_create(12000,contrastThreshold=.004,edgeThreshold=16); C=cv2.createCLAHE(3.,(8,8)); F=[S.detectAndCompute(C.apply(cv2.cvtColor(im,cv2.COLOR_BGR2GRAY)),None) for im in I]; out={v['name']:[] for v in g}
    ray=lambda v,p: (np.c_[(p[:,0]+.5-v['w']/2)/v['f'],(p[:,1]+.5-v['h']*v['cy'])/v['f'],np.ones(len(p))])@np.array(v['M'])
    for i in range(len(g)):
        for j in range(i+1,min(i+4,len(g))):
            a,b=g[i],g[j]; Xa,Xb=np.array(a['X']),np.array(b['X']); base=np.linalg.norm(Xb-Xa)
            if base<2 or base>34: continue
            m=[x[0] for x in cv2.BFMatcher().knnMatch(F[i][1],F[j][1],k=2) if len(x)>1 and x[0].distance<.85*x[1].distance]
            if len(m)<8: continue
            p=np.float64([F[i][0][x.queryIdx].pt for x in m])-.0; q=np.float64([F[j][0][x.trainIdx].pt for x in m]); ra,rb=ray(a,p),ray(b,q); d=Xb-Xa
            # nearest points of two lines of sight; along the camera axis the distance is the z of the picture because the rays have z=1
            aa,bb,ab=(ra*ra).sum(1),(rb*rb).sum(1),(ra*rb).sum(1); da,db=ra@d,rb@d; k=aa*bb-ab*ab; za=(da*bb-db*ab)/np.maximum(k,1e-12); zb=(da*ab-db*aa)/np.maximum(k,1e-12); mid=(Xa+ra*za[:,None]+Xb+rb*zb[:,None])/2
            def px(v,X): c=(X-np.array(v['X']))@np.array(v['M']).T; return np.c_[c[:,0]/c[:,2]*v['f']+v['w']/2-.5,c[:,1]/c[:,2]*v['f']+v['h']*v['cy']-.5]
            ang=np.sqrt(np.maximum(k,0)/(aa*bb)); ok=(za>1.5)&(zb>1.5)&(za<70)&(zb<70)&(ang>np.sin(np.radians(1.2))); ok&=(np.linalg.norm(px(a,mid)-p,axis=1)<1.6)&(np.linalg.norm(px(b,mid)-q,axis=1)<1.6)
            for u,z in ((0,za),(1,zb)): out[(a,b)[u]['name']]+=[(*((p,q)[u][n]),z[n],min(1.,ang[n]/.08)) for n in np.flatnonzero(ok)]
    return out
def sky_of(im,d,hor):
    """sky: calm, pale, far, above the horizon and connected to the upper edge"""
    q=cv2.GaussianBlur(im,(0,0),1.5).astype(np.float32); h,w=d.shape; e=np.maximum(np.abs(cv2.Sobel(q,cv2.CV_32F,1,0,ksize=3)).max(2),np.abs(cv2.Sobel(q,cv2.CV_32F,0,1,ksize=3)).max(2))/4; y=np.mgrid[0:h,0:w][0]; t=q[:6].reshape(-1,3); pale=t[t.min(1)>150]; top=np.median(pale,0) if len(pale)>200 else np.array([205,208,214.]); calm=(e<5)&(np.abs(q-top).max(2)<40)&(y<hor+4)&(d>np.quantile(d,.45)); n,lab=cv2.connectedComponents(calm.astype(np.uint8),connectivity=4); hit=np.bincount(lab[:3].ravel(),minlength=n)>25; hit[0]=False; s=hit[lab]&calm; return cv2.morphologyEx(s.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((3,3)))>0
if __name__=='__main__':
    c,folder,raw,out,*rest=sys.argv[1:]; o=dict(points='',field=0.,only='')
    for a in rest: k,x=a.split('='); o[k]=type(o[k])(x)
    D=WORK+c+'/'; Q=[v for v in json.load(open(f'{D}{folder}/views.json')) if o['only']!='first' or not v['name'].endswith('m')]; R=np.load(raw); os.makedirs(D+out,exist_ok=True); N={}; G={}; T={}; E=[]
    PT=np.ascontiguousarray(read(D+o['points']),np.float32) if o['points'] else None; bl=lambda q,s: cv2.GaussianBlur(q.astype(np.float32),(0,0),s)
    I={v['name']:cv2.resize(cv2.imread(v['picture']),(v['w'],v['h']),interpolation=cv2.INTER_AREA) for v in Q}
    for v in Q: G.setdefault((v['street'],v['name'][1]),[]).append(v)
    for g in G.values(): T.update(shared(g,[I[v['name']] for v in g]))
    for v in Q:
        n,st,w,h=v['name'],v['street'],v['w'],v['h']; N.setdefault(st,plan(c,st)[2]); im=I[n]; zg,rd=ground(c,v,N[st],HALF[STREETS[c][st]['half']]); d=cv2.resize(R[n],(w,h),interpolation=cv2.INTER_LINEAR); hor=h*v['cy']+v['f']*np.tan(np.arcsin(np.array(v['M'])[2,2])); sky=sky_of(im,d,hor)
        f=v['picture'][:-4]+'-inside.png'
        if os.path.exists(f): rd&=cv2.erode((cv2.resize(cv2.imread(f,0),(w,h),interpolation=cv2.INTER_NEAREST)>250).astype(np.uint8),np.ones((15,15)),borderValue=1)>0
        # rulers: the road, details seen in two pictures, and the 3D points where picture and points show the same (the painter kept their shapes)
        m=np.array(T[n]).reshape(-1,4); x,y=np.clip(m[:,0].round().astype(int),0,w-1),np.clip(m[:,1].round().astype(int),0,h-1); up=~rd[y,x]; m,x,y=m[up],x[up],y[up]; same=np.zeros_like(rd); zp=zg
        if PT is not None:
            r=draw(PT,camera(v['M'],np.array(v['X']),w,h,v['f'],v['cy'])[None])[0]; a=r[...,4]; zp=r[...,3]/np.maximum(a,1e-3); A,B=bl(r[...,:3]*255/np.maximum(a,.5)[...,None],2.5),bl(im[...,::-1],2.5); g=np.median((A/np.maximum(B,8))[a>.95],0); same=(a>.95)&(np.abs(A-B*g).max(2)<18)&(zp>2)&(zp<60)&~rd&~sky; same=cv2.erode(same.astype(np.uint8),np.ones((5,5)))>0
        far=np.where(rd,np.clip(zg,4,60),1.); more=(d[y,x],m[:,2],m[:,3]/max(1e-9,m[:,3].sum()))
        if same.sum()>3000: s=np.flatnonzero(same.ravel()); s=s[::max(1,len(s)//30000)]; more=(np.r_[more[0],d.ravel()[s]],np.r_[more[1],zp.ravel()[s]],np.r_[more[2]*.5,np.full(len(s),1./len(s))])
        f,b,_=fit(d,zg,rd,far,more); d2=1/np.clip(f/d+b,1/300,2.)
        if o['field'] and same.sum()>3000:
            # what is left is slow: a smooth correction from road and points
            k=(same|(rd&(zg<40))).astype(np.float32); q=np.log(np.where(rd,zg,np.maximum(zp,.1))/d2); k*=np.abs(q)<.3; q=np.where(k>0,q,0); d2=d2*np.exp(bl(q*k,o['field'])/np.maximum(bl(k,o['field']),.06))
        e=lambda a,b: round(float(np.median(np.abs(np.log(a/b))))*100,1) if len(a) else None
        res=(e(d2[rd],zg[rd]),e(d2[y,x],m[:,2]),e(d2[same],zp[same])); E.append(res); near=np.abs(np.log(d2/zg))<.12; d2=np.where(rd&near,zg,d2); np.savez(f"{D}{out}/{n}-new.npz",depth=d2.astype(np.float16),sky=sky.astype(np.uint8))
        print(n,'scale',round(1/f,3),'offset',round(b,4),'error % of road, matches, points',*res,'| matches',len(m),'points',round(float(same.mean()),2),'sky',round(float(sky.mean()),2),flush=True)
    json.dump(Q,open(f'{D}{out}/views.json','w')); print('median error % of road, matches, points',*[round(float(np.median([e[i] for e in E if e[i] is not None])),1) for i in range(3)])
