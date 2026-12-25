"""The road surface: one height for every 20 cm, grown from the driven lane outwards while it stays flat.
python ground.py <clip>  ->  <work>/<clip>/ground.npz (height, mask, x0, y0, step, camera height) and ground.jpg"""
import sys, os, numpy as np, cv2
from scipy.ndimage import gaussian_filter, binary_dilation, map_coordinates, median_filter
from common import *
c=sys.argv[1]; D=WORK+c+'/'; z=np.load(D+'scene.npz'); K,R,t,C,k=z['keys'],z['R'],z['t'],z['C'],z['K']; hood=cv2.imread(D+'uhood.png',0)>0; S=.2; pad=45
x0,y0=C[:,0].min()-pad,C[:,1].min()-pad; nx,ny=int((C[:,0].max()+pad-x0)/S)+1,int((C[:,1].max()+pad-y0)/S)+1
A=[]; 
for i in range(len(K)):
    g=np.load(f'{D}depth/{K[i]:05d}.npz'); d=g['depth'].astype(np.float32); h,w=d.shape; lab=cv2.resize(cv2.dilate((label(c,K[i])>0).astype(np.uint8),np.ones((25,25))),(w,h),interpolation=cv2.INTER_NEAREST); ho=cv2.resize(hood.astype(np.uint8),(w,h),interpolation=cv2.INTER_NEAREST)
    v,u=np.mgrid[0:h,0:w]; ok=(d>3.5)&(d<32)&(lab==0)&(ho==0)&(g['sky']<.5)&(g['differ']<.1)
    # only surfaces that lie: direction of the surface from the neighbouring depths
    px=np.stack([((u+.5)*W/w-W/2)/k[0,0]*d,((v+.5)*H/h-H/2)/k[1,1]*d,d],-1)@R[i]; a=np.zeros_like(px); b=np.zeros_like(px); a[:,1:-1]=px[:,2:]-px[:,:-2]; b[2:-2]=px[4:]-px[:-4]; nn=np.cross(a,b); nn/=np.linalg.norm(nn,axis=-1,keepdims=True)+1e-9; ok&=np.abs(nn[...,2])>.93
    X=px[ok]+C[i]; e=d[ok]; keep=X[:,2]<C[i,2]-.5; A.append(np.c_[X[keep],e[keep]].astype(np.float32))
A=np.concatenate(A); ix=((A[:,0]-x0)/S).astype(int); iy=((A[:,1]-y0)/S).astype(int); ok=(ix>=0)&(iy>=0)&(ix<nx)&(iy<ny); A,ix,iy=A[ok],ix[ok],iy[ok]; cell=iy*nx+ix
# weighted median height per cell
o=np.lexsort((A[:,2],cell)); cs,hs,ws=cell[o],A[o,2],1/A[o,3]**2; st=np.flatnonzero(np.r_[True,cs[1:]!=cs[:-1]]); cw=np.cumsum(ws); end=np.r_[st[1:],len(cs)]; tot=cw[end-1]-np.r_[0,cw[st[1:]-1]]; half=np.r_[0,cw[st[1:]-1]]+tot/2; pos=np.minimum(np.searchsorted(cw,half),len(hs)-1)
Z=np.full(nx*ny,np.nan,np.float32); Z[cs[st]]=hs[pos]; N=np.zeros(nx*ny); N[cs[st]]=end-st; Z=Z.reshape(ny,nx); N=N.reshape(ny,nx)
# camera height: ground right under the path (the car drives there a moment later)
s=np.array([Z[int((y-y0)/S),int((x-x0)/S)] for x,y in C[:,:2]]); hc=C[:,2]-s; cam=float(np.nanmedian(hc)); print('camera over the road',round(cam,3),'m, spread',round(float(np.nanpercentile(hc,75)-np.nanpercentile(hc,25)),3))
# the camera is fixed to the car, so it rides at nearly the same height all the time: where the depth pictures say something else (dark road under a bridge), they
# are wrong. The height itself, with its slow changes, comes from the triangulated points on the own lane, which never saw the depth network.
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
pt=z['points'][(z['track']>=4)&(z['error']<1.)]; way=np.r_[0,np.cumsum(np.linalg.norm(np.diff(C[:,:2],axis=0),axis=1))]; dp,kp=cKDTree(C[:,:2]).query(pt[:,:2]); hp=C[kp,2]-pt[:,2]; on=(dp<1.4)&(np.abs(hp-1.25)<.35); hp,wp=hp[on],way[kp[on]]; cam=float(np.median(hp)) if on.sum()>60 else cam
cam=min(max(cam,1.2),1.3); hs=np.zeros(len(C))
for q in range(len(C)): w8=np.exp(-((wp-way[q])/14)**2/2); w8/=1+(w8.sum()/200); hs[q]=(np.sum(w8*np.clip(hp,cam-.15,cam+.15))+12*cam)/(w8.sum()+12)
print('camera height from points on the own lane',round(cam,3),'m, along the drive',hs[::len(hs)//8].round(2))
bad=C[:,2]-hs-s; j=np.arange(len(bad)); ok=np.isfinite(bad); bad=np.interp(j,j[ok],median_filter(bad[ok],5)); bad=gaussian_filter1d(bad,1.5); yy,xx=np.mgrid[0:ny,0:nx]; dist,near=cKDTree(C[:,:2]).query(np.c_[x0+(xx.ravel()+.5)*S,y0+(yy.ravel()+.5)*S]); fall=np.clip((16-dist)/11,0,1); fall=fall*fall*(3-2*fall); Z=Z+(bad[near]*fall).reshape(ny,nx).astype(np.float32); print('road moved to the camera: typical',round(float(np.median(np.abs(bad)))*100,1),'cm, most',round(float(np.abs(bad).max())*100,1),'cm')
seed=np.zeros((ny,nx),bool)
for x,y in C[:,:2]: seed[int((y-y0)/S)-3:int((y-y0)/S)+4,int((x-x0)/S)-3:int((x-x0)/S)+4]=True
med=np.where(np.isnan(Z),0,Z); wgt=(~np.isnan(Z)).astype(np.float32); sm=gaussian_filter(med*wgt,2)/np.maximum(gaussian_filter(wgt,2),1e-3)
gx=np.abs(np.gradient(sm,S,axis=1)); gy=np.abs(np.gradient(sm,S,axis=0)); flat=(np.hypot(gx,gy)<.11)&(gaussian_filter(wgt,2)>.15)&(np.abs(med-sm)<.12)
grown=seed&(gaussian_filter(wgt,2)>.05)
for _ in range(int(26/S)):
    q=binary_dilation(grown)&(flat|seed)
    if (q==grown).all(): break
    grown=q
grown=cv2.morphologyEx(grown.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((9,9)))>0
# smooth inside, continue outside (fill from the nearest known height, slowly smoothed)
val=np.where(grown&~np.isnan(Z),Z,0); we=(grown&~np.isnan(Z))*np.sqrt(np.minimum(N,60)); f=gaussian_filter(val*we,1.6)/np.maximum(gaussian_filter(we,1.6),1e-6); have=gaussian_filter(we,1.6)>.05; H2=np.where(have,f,0); ww=have.astype(np.float32); full=H2.copy()
for sg in (3,6,12,25,50,100,200):
    a=gaussian_filter(H2*ww,sg); b=gaussian_filter(ww,sg); fill=(~have)&(b>1e-4); full[fill]=np.where(b[fill]>1e-4,a[fill]/b[fill],full[fill]); H2=np.where(fill,full,H2); ww=np.where(fill,.0+b/ b.max()*.3,ww); have=have|fill
# ---- bumps that no road has: in metres along the way and across it, the height over the smooth way of the camera changes slowly along the road (kerbs run along it)
st=.25; aw=np.arange(0,way[-1],st); lx=np.arange(-9,9.01,.2); base=gaussian_filter1d(np.interp(aw,way,C[:,2]-hs),3/st,mode='nearest'); cx,cy=[gaussian_filter1d(np.interp(aw,way,C[:,q]),1.5/st,mode='nearest') for q in (0,1)]; tx,ty=np.gradient(cx),np.gradient(cy); tn=np.hypot(tx,ty)+1e-9; tx,ty=tx/tn,ty/tn; XX=cx[:,None]-ty[:,None]*lx; YY=cy[:,None]+tx[:,None]*lx
fi=((XX-x0)/S).astype(np.float32); fj=((YY-y0)/S).astype(np.float32); rel=cv2.remap(full.astype(np.float32),fi,fj,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)-base[:,None]; knownz=cv2.remap(grown.astype(np.float32),fi,fj,cv2.INTER_LINEAR)>.5
calm=median_filter(rel,size=(int(16/st)|1,3),mode='nearest'); calm=gaussian_filter1d(calm,2/st,axis=0,mode='nearest'); inner=np.abs(lx)<1.2; side=np.array([np.polyfit(lx[inner],r[inner],1) for r in calm]); side=gaussian_filter1d(median_filter(side,size=(int(20/st)|1,1),mode='nearest'),4/st,axis=0,mode='nearest'); side[:,0]=np.clip(side[:,0],-.09,.09)
mid=side[:,:1]*lx[None]; k1=np.clip((np.abs(lx)-1.2)/.8,0,1)[None]; k1=k1*k1*(3-2*k1); calm=mid*(1-k1)+calm*k1; far=np.abs(rel-calm); take=np.where(np.abs(lx)[None]<2,1.,np.clip((far-.05)/.07,0,1)*np.clip((9-np.abs(lx)[None])/2.5,0,1)); new=base[:,None]+rel*(1-take)+calm*take
yy,xx=np.mgrid[0:ny,0:nx]; px=np.c_[x0+xx.ravel()*S,y0+yy.ravel()*S]; dn,kn=cKDTree(np.c_[cx,cy]).query(px); la=-(px[:,0]-cx[kn])*ty[kn]+(px[:,1]-cy[kn])*tx[kn]; al=(px[:,0]-cx[kn])*tx[kn]+(px[:,1]-cy[kn])*ty[kn]; ok=(np.abs(la)<8.9)&(np.abs(al)<.4); smooth=map_coordinates(new.astype(np.float32),[kn[ok],(la[ok]+9)/.2],order=1,mode='nearest'); before=full.ravel()[ok].copy(); flat_=full.ravel().astype(np.float32); flat_[ok]=smooth; full=flat_.reshape(ny,nx); e=np.abs(before-smooth)[np.abs(la[ok])<2]; print('bumps on the own lane removed: typical',round(float(np.median(e))*100,1),'cm, most',round(float(e.max())*100,1),'cm')
np.savez(D+'ground.npz',height=full.astype(np.float32),mask=grown,x0=x0,y0=y0,step=S,camera=cam,heights=hs,count=N.astype(np.float32)); print('map',nx,ny,'flat area',round(grown.sum()*S*S),'m2, height from',round(float(full[grown].min()),2),'to',round(float(full[grown].max()),2))
q=np.clip((full-full[grown].min())/(np.ptp(full[grown])+1e-6)*255,0,255).astype(np.uint8); im=cv2.applyColorMap(q,cv2.COLORMAP_VIRIDIS); im[~grown]//=4
for x,y in C[:,:2]: cv2.circle(im,(int((x-x0)/S),int((y-y0)/S)),2,(255,255,255),-1)
cv2.imwrite(D+'ground.jpg',im[::-1])
