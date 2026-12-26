"""A repaired picture was painted on an older in-between picture; meanwhile the distances are better and things stand a little elsewhere. It is bent onto the new in-between picture:
the same details are found in both, and their shifts are spread smoothly. python bend.py <views.json of the pictures> <pictures> <raw distances.npz> <new in-between folder> <out pictures> <out distances.npz> <suffix>"""
import sys, os, json, shutil, cv2, numpy as np
vj,pics,raw,ref,out,outd,suf=sys.argv[1:]; os.makedirs(out,exist_ok=True); R=dict(np.load(raw)); S=cv2.SIFT_create(12000,contrastThreshold=.005); C=cv2.createCLAHE(3.,(8,8)); g=lambda x: C.apply(cv2.cvtColor(x,cv2.COLOR_BGR2GRAY))
for v in json.load(open(vj)):
    n=v['name']; f=f'{pics}/{n}.png'; ins=f'{pics}/{n}-inside.png'
    if not n.endswith(suf):
        shutil.copy(f,f'{out}/{n}.png'); continue
    w,h=v['w'],v['h']; A=cv2.imread(f); s=A.shape[1]/w; a=cv2.resize(A,(w,h),interpolation=cv2.INTER_AREA); b=cv2.imread(f'{ref}/{n[:-len(suf)]}.png'); k1,d1=S.detectAndCompute(g(a),None); k2,d2=S.detectAndCompute(g(b),None); m=[x[0] for x in cv2.BFMatcher().knnMatch(d1,d2,k=2) if len(x)>1 and x[0].distance<.8*x[1].distance]; p=np.float32([k1[x.queryIdx].pt for x in m]); q=np.float32([k2[x.trainIdx].pt for x in m]); mv=p-q; ok=np.abs(mv).max(1)<60; p,q,mv=p[ok],q[ok],mv[ok]
    # a shift counts when its neighbours moved alike
    from scipy.spatial import cKDTree
    d,i=cKDTree(q).query(q,k=min(9,len(q))); med=np.median(mv[i],1); ok=np.linalg.norm(mv-med,axis=1)<3; p,q,mv=p[ok],q[ok],mv[ok]; W=np.zeros((h,w),np.float32); F=np.zeros((h,w,2),np.float32); x,y=np.clip(q[:,0].round().astype(int),0,w-1),np.clip(q[:,1].round().astype(int),0,h-1); np.add.at(W,(y,x),1.); np.add.at(F,(y,x),mv); fl=np.zeros((h,w,2),np.float32); have=np.zeros((h,w),np.float32)
    for sg in (18,45,110): k=cv2.GaussianBlur(W,(0,0),sg)*sg*sg*6.28; u=cv2.GaussianBlur(F,(0,0),sg)*sg*sg*6.28/np.maximum(k,1e-6)[...,None]; k=np.clip(k/3,0,1)*(1-have); fl+=u*k[...,None]; have+=k
    fl+=np.median(mv,0)*(1-have)[...,None]; yy,xx=np.mgrid[0:h,0:w].astype(np.float32); mx,my=xx+fl[...,0],yy+fl[...,1]; big=lambda z: cv2.resize(z,(A.shape[1],A.shape[0]),interpolation=cv2.INTER_LINEAR)
    cv2.imwrite(f'{out}/{n}.png',cv2.remap(A,(big(mx)+.5)*s-.5,(big(my)+.5)*s-.5,cv2.INTER_LANCZOS4,borderMode=cv2.BORDER_REPLICATE)); r=R[n]; z=r.shape[1]/w; R[n]=cv2.resize(cv2.remap(cv2.resize(r,(w,h)),mx,my,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE),(r.shape[1],r.shape[0]))
    if os.path.exists(ins): i_=cv2.resize(cv2.imread(ins,0),(w,h),interpolation=cv2.INTER_NEAREST); cv2.imwrite(f'{out}/{n}-inside.png',cv2.remap(i_,mx,my,cv2.INTER_NEAREST,borderValue=0))
    print(n,'details',len(p),'moved by px',round(float(np.median(np.linalg.norm(mv,axis=1))),1),'most',round(float(np.linalg.norm(fl,axis=2).max()),1),flush=True)
np.savez(outd,**R)
