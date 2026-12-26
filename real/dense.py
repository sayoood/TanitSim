"""Many consistent pictures of a new street from a few finished ones: every 2 metres one, sometimes a little left or right of the lane (photo.py: sources, between).
python dense.py <clip> <world of the film> <joined points> <folder with views.json and *-new.npz (distances)> <painted pictures> <out folder> [step=2] [h= cy=] [only=wf,nb] [test] [film]   film: only real film pixels (Photo.real), no finished pictures; then instead of the folder: way:<street>,f2,r6,b-2 (see along)"""
import sys, os, json, time, numpy as np, cv2
from photo import *
def turnfit(a,b,f): u,_,w=np.linalg.svd(np.asarray(a,float)*(1-f)+np.asarray(b,float)*f); return u@w
def load(folder,pics,v):
    q=np.load(f"{folder}/{v['name']}-new.npz"); im=cv2.cvtColor(cv2.imread(f"{pics}/{v['name']}.png"),cv2.COLOR_BGR2RGB); h,w=v['h'],v['w']; im=im if im.shape[:2]==(h,w) else cv2.resize(im,(w,h),interpolation=cv2.INTER_AREA); d=q['depth'].astype(np.float32); sky=q['sky']>0
    # pale rims between sky and things belong to the sky
    q=im.astype(np.float32); k=cv2.GaussianBlur(sky.astype(np.float32),(0,0),6); near=cv2.GaussianBlur(q*sky[...,None],(0,0),6)/np.maximum(k,1e-3)[...,None]; sky=sky|(cv2.dilate(sky.astype(np.uint8),np.ones((9,9)))>0)&(k>.02)&(np.abs(q-near).max(2)<38)
    # edges of distance: a pixel between near and far belongs to neither; the thin seam is not used
    i=1/np.maximum(d,.3); e=(cv2.dilate(i,np.ones((3,3)))-cv2.erode(i,np.ones((3,3))))*d>.16; e|=cv2.dilate(sky.astype(np.uint8),np.ones((3,3)))>cv2.erode(sky.astype(np.uint8),np.ones((3,3))); m=cv2.imread(f"{pics}/{v['name']}-inside.png",0) if os.path.exists(f"{pics}/{v['name']}-inside.png") else None  # a moved picture has an empty strip
    if m is not None: e|=cv2.erode((cv2.resize(m,(w,h),interpolation=cv2.INTER_NEAREST)>250).astype(np.uint8),np.ones((9,9)),borderValue=1)==0
    return dict(v,im=im,depth=d,sky=sky,bad=e)
def along(c,s):
    """camera places without finished pictures: 'ost,f2,r6,b-2' = street, then ways: letter and metres to the right of the middle of the road (less than 0: against the direction)"""
    from quilt import plan,view
    street,*ways=s.split(','); N=plan(c,street)[2]; r=[]; end=STREETS[c][street]['length']
    for a in ways:
        o=float(a[1:]); t=0 if o>0 else 180; at=np.arange(-2,end-14,5.) if o>0 else np.arange(end-8,6,-5.)
        for k,x in enumerate(at): M,X=view(N,x,o,t,-2.); r.append(dict(name=f'{street[0]}{a[0]}{k:02d}',street=street,M=np.asarray(M).tolist(),X=np.asarray(X).tolist(),f=850.,cy=.46,w=1344,h=576))
    return r
if __name__=='__main__':
    c,world,pts,folder,pics,out,*rest=sys.argv[1:]; o=dict(step=2.); [o.__setitem__(*(lambda k,x:(k,float(x)))(*a.split('='))) for a in rest if '=' in a and a[:5]!='only=']; ONLY=next((a[5:].split(',') for a in rest if a[:5]=='only='),None); D=WORK+c+'/'; Q=json.load(open(f'{D}{folder}/views.json')) if folder[:4]!='way:' else along(c,folder[4:]); P=Photo(c,world,D+pts,list(STREETS[c])); os.makedirs(f'{D}{out}',exist_ok=True); r=[]; t=time.time(); G={}
    for v in Q: G.setdefault((v['street'],v['name'][1]),[]).append(v)
    for (street,way),g in G.items():
        if ONLY and street[0]+way not in ONLY: continue  # only=wf,nb: parts for several programs side by side
        F=[load(D+folder,pics,v) for v in g] if 'film' not in rest else []
        if 'loo' in rest:  # every finished picture from the others
            for i in range(1,len(g)-1):
                v=g[i]; B=P.sources(street,F[:i]+F[i+1:]); im,z,w=P.between(B,np.array(v['M']),np.array(v['X']),v['w'],v['h'],v['f'],v['cy']); gt=F[i]['im'].astype(np.float32)/255; ok=(w>.9)&~F[i]['bad']; a,b=[cv2.cvtColor(np.float32(q),cv2.COLOR_RGB2GRAY)*255 for q in (im,gt)]; a,b=[q-cv2.GaussianBlur(q,(0,0),6) for q in (a,b)]; mv=[]; cc=[]
                for y in range(16,v['h']-80,48):
                    for x in range(16,v['w']-80,48):
                        s=(slice(y,y+64),slice(x,x+64))
                        if ok[s].mean()<.7 or b[s].std()<5: continue
                        r_=cv2.matchTemplate(a[y-16:y+80,x-16:x+80],b[s],cv2.TM_CCOEFF_NORMED); _,q,_,p=cv2.minMaxLoc(r_); cc.append(float(r_[16,16])); mv.append(np.hypot(p[0]-16,p[1]-16) if q>.35 else 23)
                e=float(-10*np.log10(((np.float32(im)-gt)[ok]**2).mean())); r.append((v['name'],round(e,1),round(float(np.median(cc)),3),round(float(np.median(mv)),1),round(float((np.array(mv)<=2).mean()),2),round(float(ok.mean()),2))); print(*r[-1],flush=True); cv2.imwrite(f"{D}{out}/{v['name']}-loo.jpg",cv2.cvtColor(np.vstack([np.uint8(np.clip(im,0,1)*255),F[i]['im']]),cv2.COLOR_RGB2BGR),[1,88])
            continue
        B=P.sources(street,F) if F else None; X=np.array([v['X'] for v in g]); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(X,axis=0),axis=1))]; at=(s[:-1]+s[1:])/2 if 'test' in rest else np.arange(0,s[-1]+.01,o['step'])
        for k,a in enumerate(at):
            i=min(int(np.searchsorted(s,a,side='right'))-1,len(g)-2); f=(a-s[i])/(s[i+1]-s[i]); M=turnfit(g[i]['M'],g[i+1]['M'],f); x=X[i]*(1-f)+X[i+1]*f; side=0 if 'test' in rest else (0,.7,0,-.7)[k%4]; x=x+M[0]*side; v=g[0]; H_=int(o.get('h',v['h'])); CY=float(o.get('cy',v['cy']))  # h=, cy=: taller pictures than the painted ones, they reach the road just in front of the car
            (im,z,w)=P.real(street,M,x,v['w'],H_,v['f'],CY) if 'film' in rest else P.between(B,M,x,v['w'],H_,v['f'],CY,street=None if 'plain' in rest else street); P.filmed=P.filmed if 'film' not in rest else np.full_like(w,.72); n=f"{g[i]['name'] if 'test' in rest else street[0]+way}{'' if 'test' in rest else f'-{k:03d}'}"; cv2.imwrite(f'{D}{out}/{n}.png',cv2.cvtColor(np.uint8(np.clip(im,0,1)*255+.5),cv2.COLOR_RGB2BGR)); np.savez_compressed(f'{D}{out}/{n}.npz',depth=z.astype(np.float16),real=w.astype(np.float16),film=P.filmed.astype(np.float16)); r.append(dict(name=n,street=street,M=M.tolist(),X=x.tolist(),f=v['f'],cy=CY,w=v['w'],h=H_,picture=f'{D}{out}/{n}.png')); print(n,round(float(a),1),'m, seen',round(float((w>.5).mean()),2),'sky',round(float((w<0).mean()),2),round(time.time()-t),'s',flush=True)
    if 'loo' in rest: q=np.array([x[1:] for x in r]); print('mean: dB',q[:,0].mean().round(2),'same detail',q[:,1].mean().round(3),'moved px',q[:,2].mean().round(2),'within 2 px',q[:,3].mean().round(3),'seen',q[:,4].mean().round(2)); sys.exit()
    json.dump(r,open(f"{D}{out}/views{'-'+'-'.join(ONLY) if ONLY else ''}.json",'w'))
