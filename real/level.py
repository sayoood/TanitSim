"""Takes the slow bend out of a camera path. Small lens errors add up over hundreds of metres, so the path rises or falls although the road does not.
The acceleration sensor, minus the movement of the camera, gives the vertical at every moment; the path is bent back until the vertical stands still, then
pictures and heights are refined together.  python level.py <clip> [focal length that is already known]  (after place.py; run place.py again afterwards)"""
import sys, csv, time, shutil, numpy as np, cv2, pycolmap
from pathlib import Path
from scipy.ndimage import gaussian_filter1d as gf
from scipy.signal import savgol_filter as sg
from common import *
c=sys.argv[1]; D=Path(WORK+c); z=np.load(D/'scene.npz'); off=float(z['offset']); src=D/'sfm/out/0'; keep=D/'sfm/bent'
if not keep.exists(): shutil.copytree(src,keep)
m=pycolmap.Reconstruction(keep); im={int(i.name[:5]):i for i in m.images.values()}; K=sorted(im); tk=times(c)[np.array(K)-1]
def tab(n): g=list(csv.DictReader(open(D/(n+'.csv'),encoding='utf8'))); return np.array([float(r['seconds_elapsed']) for r in g]),np.array([[float(r[a]) for a in 'xyz'] for r in g])
gt,G=tab('Gyroscope'); at,Ac=tab('TotalAcceleration')
def frames(): R=np.array([im[k].cam_from_world().rotation.matrix() for k in K]); return R,np.array([im[k].projection_center() for k in K])
def phone(R):
    wc=np.array([-cv2.Rodrigues(R[i+1]@R[i].T)[0][:,0]/(tk[i+1]-tk[i]) for i in range(len(K)-1)]); ker=np.ones(9)/9; tm=(tk[1:]+tk[:-1])/2; gp=np.c_[[np.interp(tm+off,gt,np.convolve(G[:,a],ker,'same')) for a in range(3)]].T; U,_,V=np.linalg.svd(wc.T@gp); return U@np.diag([1,1,np.sign(np.linalg.det(U@V))])@V
def vertical(R,C,smooth):
    Q=phone(R); dt=np.median(np.diff(tk)); ac=np.c_[[sg(C[:,a],31,2,deriv=2,delta=dt) for a in range(3)]].T; sm=np.c_[[np.interp(tk+off,at,gf(Ac[:,a],25)) for a in range(3)]].T; f=np.einsum('nji,nj->ni',R,sm@Q.T); f=(f if (f@np.median(-R[:,1],0)).mean()>0 else -f)-ac
    # a smooth curve through all moments; moments of strong braking count less
    w=1/(1+(np.linalg.norm(ac,axis=1)/.8)**2); f=f*w[:,None]; f=np.c_[[gf(f[:,a],smooth,mode='nearest') for a in range(3)]].T; return f/np.linalg.norm(f,axis=1,keepdims=True)
def turn(a,b): v=np.cross(a,b); s=np.linalg.norm(v); return np.eye(3) if s<1e-9 else cv2.Rodrigues(v/s*np.arctan2(s,a@b))[0]
# a phone has square pixels: one focal length for both directions
for cam in m.cameras.values(): p=cam.params; cam.model=pycolmap.CameraModelId.RADIAL; cam.params=[float(sys.argv[2]) if len(sys.argv)>2 else 1290.,960.,540.,float(p[4]),float(p[5])]
# metres, first direction up
R,C=frames(); s=float(z['scale']); m.transform(pycolmap.Sim3d(s,pycolmap.Rotation3d(np.eye(3)),np.zeros(3))); im={int(i.name[:5]):i for i in m.images.values()}; R,C=frames(); up0=np.median(vertical(R,C,30),0); A=turn(up0/np.linalg.norm(up0),np.array([0,0,1.])); m.transform(pycolmap.Sim3d(1.,pycolmap.Rotation3d(A),np.zeros(3))); im={int(i.name[:5]):i for i in m.images.values()}
def lean(R,C,sm=22): u=vertical(R,C,sm); v=np.gradient(C,tk,axis=0); h=np.arctan2(v[:,1],v[:,0]); return np.degrees(u[:,0]*np.cos(h)+u[:,1]*np.sin(h)),np.degrees(-u[:,0]*np.sin(h)+u[:,1]*np.cos(h)),u
t0=time.time(); z3=np.array([0,0,1.])
for turnr in range(2):
    R,C=frames(); a,b,u=lean(R,C); print('lean along the drive',a[::45].round(1),'spread',round(float(a.std()),2),'to the side',round(float(b.std()),2),flush=True)
    M=np.array([turn(q,z3) for q in u]); C2=C.copy()
    for i in range(len(K)-1): C2[i+1]=C2[i]+(M[i]+M[i+1])/2@(C[i+1]-C[i])
    mid={k:i for i,k in enumerate(K)}; name={i.image_id:mid[int(i.name[:5])] for i in m.images.values()}
    for q in m.points3D.values(): i=int(np.median([name[e.image_id] for e in q.track.elements])); q.xyz=C2[i]+M[i]@(q.xyz-C[i])
    for i,k in enumerate(K): r=R[i]@M[i].T; im[k].frame.set_cam_from_world(im[k].camera_id,pycolmap.Rigid3d(pycolmap.Rotation3d(r),-r@C2[i]))
    o=pycolmap.BundleAdjustmentOptions(); o.refine_principal_point=False; o.refine_focal_length=len(sys.argv)<3; o.refine_extra_params=True; o.print_summary=False
    cfg=pycolmap.BundleAdjustmentConfig(); [cfg.add_image(i.image_id) for i in m.images.values()]; pri=[]
    for i,k in enumerate(K): p=pycolmap.PosePrior(position=C2[i],position_covariance=np.diag([1.,1.,.0025]),coordinate_system=pycolmap.PosePriorCoordinateSystem.CARTESIAN); p.corr_data_id=im[k].data_id; pri.append(p)
    pb=pycolmap.PosePriorBundleAdjustmentOptions(); pb.alignment_ransac.max_error=0.
    sm=pycolmap.create_pose_prior_bundle_adjuster(o,pb,cfg,pri,m).solve(); pycolmap.ObservationManager(m).filter_all_points3D(2.,1.); im={int(i.name[:5]):i for i in m.images.values()}; R,C3=frames(); a,b,_=lean(R,C3)
    print('refined: error',round(m.compute_mean_reprojection_error(),3),'px, lean',a[::45].round(1),'spread',round(float(a.std()),2),'heights moved back by',round(float(np.abs((C3-C2)[:,2]-(C3-C2)[:,2].mean()).max()),2),'m; lens',[round(x,4) for x in list(m.cameras.values())[0].params],round(time.time()-t0),'s',flush=True)
m.write(src)
