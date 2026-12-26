"""Picture models like to change the section of a picture a little: everything gets smaller or moves. python fit2d.py <painted folder> <out folder> <report.json> <pattern folder> [pattern folder ...]
Finds the same places in the painted picture and in the pattern it was made from, estimates one transformation for the whole picture (homography, without outliers) and draws the painted picture back to where the 3D shapes are."""
import sys, os, glob, json, cv2, numpy as np
a,o,rep,*pats=sys.argv[1:]; os.makedirs(o,exist_ok=True); S=cv2.SIFT_create(9000,contrastThreshold=.008); C=cv2.createCLAHE(3.,(8,8)); res={}
for f in sorted(f for f in glob.glob(a+'/*.png') if os.path.basename(f)[0].isdigit()==os.path.basename((glob.glob(pats[0]+'/*.png') or ['x'])[0])[0].isdigit()):
    n=os.path.basename(f)[:-4]; N=cv2.imread(f); src,dst=[],[]
    for p in pats:
        q=next((x for x in (f'{p}/{n}.png',) if os.path.exists(x)),None)
        if not q: continue
        R=cv2.imread(q); h,w=R.shape[:2]; s=N.shape[1]/w; M=cv2.resize(N,(w,h),interpolation=cv2.INTER_AREA); g=lambda x: C.apply(cv2.cvtColor(x,cv2.COLOR_BGR2GRAY)); k1,d1=S.detectAndCompute(g(M),None); k2,d2=S.detectAndCompute(g(R),None); m=cv2.BFMatcher().knnMatch(d1,d2,k=2)
        for x in m:
            if len(x)>1 and x[0].distance<.82*x[1].distance: src.append(k1[x[0].queryIdx].pt); dst.append(k2[x[0].trainIdx].pt)
    src,dst=np.float32(src),np.float32(dst); best=None
    for name,fn in (('similar',lambda: cv2.estimateAffinePartial2D(src,dst,ransacReprojThreshold=2.5,maxIters=20000,confidence=.9999)),('homography',lambda: cv2.findHomography(src,dst,cv2.USAC_MAGSAC,2.5,maxIters=20000,confidence=.9999))):
        T,i=fn(); T=np.vstack([T,[0,0,1]]) if T is not None and T.shape[0]==2 else T
        if T is not None and (best is None or i.sum()>1.35*best[1]): best=(T,int(i.sum()),name)
    T,i,name=best; c=np.float32([[[0,0]],[[w,0]],[[w,h]],[[0,h]]]); mv=(cv2.perspectiveTransform(c,T)-c)[:,0]; off=float(np.abs(mv).max()); grid=np.stack(np.meshgrid(np.linspace(0,w,9),np.linspace(0,h,5)),-1).reshape(-1,1,2).astype(np.float32); mean=float(np.linalg.norm((cv2.perspectiveTransform(grid,T)-grid)[:,0],axis=1).mean()); use=i>=40 and mean>.4 and off<.2*w
    Z=np.diag([s,s,1.]); out=cv2.warpPerspective(N,Z@T@np.linalg.inv(Z),(N.shape[1],N.shape[0]),flags=cv2.INTER_LANCZOS4,borderMode=cv2.BORDER_REPLICATE) if use else N
    ok=cv2.warpPerspective(np.full((h,w),255,np.uint8),T,(w,h)) if use else np.full((h,w),255,np.uint8); cv2.imwrite(f'{o}/{n}.png',out); cv2.imwrite(f'{o}/{n}-inside.png',ok); res[n]=dict(kind=name,same=i,of=len(src),mean=round(mean,1),corner=round(off,1),scale=round(float(np.sqrt(abs(np.linalg.det(T[:2,:2])))),4),moved=bool(use),inside=round(float((ok>0).mean()),3)); print(n,res[n],flush=True)
json.dump(res,open(rep,'w'),indent=1)
