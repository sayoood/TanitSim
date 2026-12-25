"""Bring the camera path to metres, level it and put it on the map: GPS for scale and direction, barometer for the slope, the road for the cross tilt.
python place.py <clip>  ->  <work>/<clip>/scene.npz (undistorted pinhole cameras, points) and pictures u/<number>.jpg"""
import sys, os, csv, json, numpy as np, cv2, pycolmap
from pathlib import Path
from scipy.interpolate import interp1d
from scipy.optimize import least_squares
from common import *
c=sys.argv[1]; D=Path(WORK+c); best=max((D/'sfm/out').iterdir(),key=lambda d:(d/'images.bin').stat().st_size); m=pycolmap.Reconstruction(str(best)); print(m.summary())
cam=list(m.cameras.values())[0]; p=cam.params; print('camera',np.round(p,4)); T=times(c)
im={int(i.name[:5]):i for i in m.images.values() if i.has_pose}; K=sorted(im); C=np.array([im[k].projection_center() for k in K]); R=np.array([im[k].cam_from_world().rotation.matrix() for k in K]); tk=T[np.array(K)-1]
# seconds between the start of the sensor log and the start of the video: end of the file minus its length
import subprocess
j=json.loads(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration:format_tags=creation_time','-of','json',str(D/'video.mp4')],capture_output=True,text=True).stdout)['format']
from datetime import datetime
rows=list(csv.reader(open(D/'Metadata.csv',encoding='utf8'))); ep=float(dict(zip(rows[0],rows[1]))['recording epoch time'])/1000
end=datetime.fromisoformat(j['tags']['creation_time'].replace('Z','+00:00')).timestamp(); shift=end-float(j['duration'])-ep; print('video starts',round(shift,2),'s after the sensors (whole seconds only)')
def table(n): r=list(csv.DictReader(open(D/(n+'.csv'),encoding='utf8'))); return {k:np.array([float(x[k] or 'nan') for x in r]) for k in r[0] if k not in('utc_time',)}
G=table('Location'); g=table('Gyroscope')
# exact time offset: turning speed of the pictures against the gyroscope
w=np.array([cv2.Rodrigues(R[i+1]@R[i].T)[0][:,0]/(tk[i+1]-tk[i]) for i in range(len(K)-1)]); tm=(tk[1:]+tk[:-1])/2; mag=np.linalg.norm(w,axis=1); gm=np.linalg.norm(np.c_[g['x'],g['y'],g['z']],axis=1); ker=np.ones(10)/10; gs=np.convolve(gm,ker,'same')
S=np.arange(shift-1.2,shift+1.2,.01); score=[np.corrcoef(mag,np.interp(tm+s,g['seconds_elapsed'],gs))[0,1] for s in S]; off=S[int(np.argmax(score))]; print('time offset',round(off,2),'agreement',round(max(score),3))
# GPS in metres around the middle of the clip
la,lo=G['latitude'],G['longitude']; tg=G['seconds_elapsed']-off; use=(tg>tk[0]-2)&(tg<tk[-1]+2); la0,lo0=la[use].mean(),lo[use].mean()
E=np.radians(lo-lo0)*6378137*np.cos(np.radians(la0)); N=np.radians(la-la0)*6378137*(1-.00335); fe=interp1d(tk,C,axis=0,fill_value='extrapolate'); inn=(tg>=tk[0])&(tg<=tk[-1]); Cg=fe(tg[inn]); Pg=np.c_[E[inn],N[inn]]
# up: the gravity sensor of the phone. How the phone sits against the camera follows from the turning speeds that both have measured.
wc=np.array([-cv2.Rodrigues(R[i+1]@R[i].T)[0][:,0]/(tk[i+1]-tk[i]) for i in range(len(K)-1)]); gp=np.c_[[np.interp(tm+off,g['seconds_elapsed'],np.convolve(g[a],ker,'same')) for a in 'xyz']].T
U,_,Vt=np.linalg.svd(wc.T@gp); Q=U@np.diag([1,1,np.sign(np.linalg.det(U@Vt))])@Vt; left=np.linalg.norm(wc-gp@Q.T,axis=1); print('phone against camera: turning speeds agree to',round(float(np.degrees(np.median(left))),2),'degrees/s')
gr=table('Gravity'); gv=np.c_[[np.interp(tk+off,gr['seconds_elapsed'],gr[a]) for a in 'xyz']].T; gc=gv@Q.T; upw=np.einsum('nji,nj->ni',R,gc); upw/=np.linalg.norm(upw,axis=1,keepdims=True); upw*=np.sign(-(R[:,1]@np.median(upw,0)).mean()); up=np.median(upw,0); up/=np.linalg.norm(up); print('up: scatter over the drive',round(float(np.degrees(np.median(np.arccos(np.clip(np.abs(upw@up),-1,1))))),2),'degrees; angle to the mean camera',round(float(np.degrees(np.arccos((-R[:,1]@up).mean()))),2))
if (D/'sfm/bent').exists():
    # after level.py: raw acceleration minus the movement of the camera (the path is in metres already)
    from scipy.signal import savgol_filter as sg; from scipy.ndimage import gaussian_filter1d as gf
    ta=table('TotalAcceleration'); q=np.c_[[sg(C[:,a],31,2,deriv=2,delta=float(np.median(np.diff(tk)))) for a in range(3)]].T; f=np.einsum('nji,nj->ni',R,np.c_[[np.interp(tk+off,ta['seconds_elapsed'],gf(ta[a],25)) for a in 'xyz']].T@Q.T); f=f*np.sign((f@up).mean())-q; w8=1/(1+(np.linalg.norm(q,axis=1)/.8)**2); up=(f*w8[:,None]).sum(0); up/=np.linalg.norm(up); print('up from the acceleration sensor, against the gravity sensor (degrees)',round(float(np.degrees(np.arccos(up@(np.median(upw,0)/np.linalg.norm(np.median(upw,0)))))),2))
ax=np.cross(up,[0,0,1]); A0=cv2.Rodrigues(ax/np.linalg.norm(ax)*np.arccos(np.clip(up[2],-1,1)))[0] if np.linalg.norm(ax)>1e-9 else np.eye(3)
Cl=Cg@A0.T
def res(q): s,a,x,y=np.exp(q[0]),q[1],q[2],q[3]; r=np.array([[np.cos(a),-np.sin(a)],[np.sin(a),np.cos(a)]]); return ((s*Cl[:,:2]@r.T+[x,y]-Pg)/3).ravel()
fits=[least_squares(res,[np.log(np.linalg.norm(Pg[-1]-Pg[0])/np.linalg.norm(Cl[-1]-Cl[0])),a,0,0],loss='soft_l1') for a in np.linspace(-np.pi,np.pi,9)[:-1]]; f=min(fits,key=lambda f:f.cost); s,a=np.exp(f.x[0]),f.x[1]
Rz=np.array([[np.cos(a),-np.sin(a),0],[np.sin(a),np.cos(a),0],[0,0,1]]); A=Rz@A0
# the barometer and the GPS height only check the result
b=table('Barometer'); pk=[k for k in b if 'press' in k.lower()][0]; h=44330*(1-(b[pk]/1013.25)**.1903); hb=np.interp(tk+off,b['seconds_elapsed'],np.convolve(h,np.ones(25)/25,'same')); hg=np.interp(tk+off,G['seconds_elapsed'],G['altitude'])
X=s*C@A.T; print('scale',round(s,4),'GPS distance after the fit (m), median/90%:',np.round(np.percentile(np.linalg.norm((s*Cl[:,:2]@Rz[:2,:2].T+f.x[2:4])-Pg,axis=1),[50,90]),2))
rel=lambda a: np.round(a[::len(a)//8]-a[0],1); print('height along the drive (m): cameras',rel(X[:,2]),'barometer',rel(hb),'GPS',rel(hg))
t0=np.r_[f.x[2:4],0]; X=X+t0; z0=X[0,2]; X[:,2]-=z0; t0[2]-=z0
# straight pictures without lens errors
p=p if len(p)==8 else np.r_[p[0],p[0],p[1:3],p[3:5],0,0]; Km=np.array([[p[0],0,p[2]],[0,p[1],p[3]],[0,0,1]]); dist=np.r_[p[4:8]]; f1=round(float(p[0]+p[1])/2,1); Kn=np.array([[f1,0,W/2],[0,f1,H/2],[0,0,1]]); m1,m2=cv2.initUndistortRectifyMap(Km,dist,None,Kn,(W,H),cv2.CV_32FC1)
(D/'u').mkdir(exist_ok=True); (D/'um').mkdir(exist_ok=True); hood=cv2.remap(cv2.imread(str(D/'hood.png'),0),m1,m2,cv2.INTER_NEAREST,borderValue=255); cv2.imwrite(str(D/'uhood.png'),hood)
for k in K:
    cv2.imwrite(str(D/'u'/f'{k:05d}.jpg'),cv2.remap(cv2.imread(frame(c,k)),m1,m2,cv2.INTER_LANCZOS4),[1,97]); lab=cv2.imread(f'{D}/masks/{k:05d}.png',-1); lab[np.isin(lab,FIXED[c])]=0; cv2.imwrite(str(D/'um'/f'{k:05d}.png'),cv2.remap(lab,m1,m2,cv2.INTER_NEAREST))
Rn=np.array([r@A.T for r in R]); tn=np.array([-r@x for r,x in zip(Rn,X)]); pts=[(q.xyz,q.color,q.track.length(),q.error) for q in m.points3D.values()]; P=np.array([q[0] for q in pts])@A.T*s+t0
np.savez(D/'scene.npz',keys=K,time=tk,R=Rn,t=tn,C=X,K=Kn,points=P,color=np.array([q[1] for q in pts]),track=np.array([q[2] for q in pts]),error=np.array([q[3] for q in pts]),origin=np.array([la0,lo0]),offset=off,scale=s,gps=np.c_[tg[use],E[use],N[use],G['speed'][use],G['bearing'][use]],maps=np.array([Km.ravel(),Kn.ravel()]),dist=dist)
v=np.linalg.norm(np.diff(X,axis=0),axis=1)/np.diff(tk); print('pictures',len(K),'of',len(keys(c)),'way (m)',round(np.linalg.norm(np.diff(X,axis=0),axis=1).sum(),1),'speed against GPS (m/s, typical difference)',round(float(np.median(np.abs(np.interp(tg[inn],tk[1:]-.05,v)-G['speed'][inn]))),2),'points',len(P),'focal',f1)
