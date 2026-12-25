"""Repairs a stretch where a flat wall misled the camera path: rotation from the gyroscope, way from the GPS speed; the rest follows rigidly.
Then all points are calculated again and everything is refined together.  python repair.py <clip> <first second> <last second>"""
import sys, csv, time, shutil, numpy as np, cv2, pycolmap
from pathlib import Path
from common import *
c=sys.argv[1]; a,b=float(sys.argv[2]),float(sys.argv[3]); D=Path(WORK+c); z=np.load(D/'scene.npz'); off=float(z['offset']); T=times(c); src=D/'sfm/out/0'; keep=D/'sfm/raw'
if not keep.exists(): shutil.copytree(src,keep)
m=pycolmap.Reconstruction(keep); im={int(i.name[:5]):i for i in m.images.values()}; K=sorted(im); tk=T[np.array(K)-1]; R=np.array([im[k].cam_from_world().rotation.matrix() for k in K]); C=np.array([im[k].projection_center() for k in K])
g=list(csv.DictReader(open(D/'Gyroscope.csv'))); gt=np.array([float(r['seconds_elapsed']) for r in g]); G=np.array([[float(r[x]) for x in 'xyz'] for r in g]); dt=np.diff(gt); Q=np.load(D/'phone2cam.npy')
def turn(p,q):
    i,j=np.searchsorted(gt,[p,q]); M=np.eye(3)
    for k in range(i,j): M=M@cv2.Rodrigues(G[k]*dt[k])[0]
    return Q@M@Q.T
gps=z['gps']; vg=lambda t: np.interp(t,gps[:,0],gps[:,3]); good=(tk<a-.3)&(tk>a-20); d=np.linalg.norm(np.diff(C,axis=0),axis=1); unit=d[good[:-1]].sum()/(vg((tk[1:]+tk[:-1])/2)*np.diff(tk))[good[:-1]].sum(); print('path unit',round(1/unit,3),'m')
fw=np.array([R[i]@(C[i+1]-C[i]) for i in range(len(K)-1)]); fw/=np.linalg.norm(fw,axis=1,keepdims=True); R2,C2=R.copy(),C.copy()
for i in range(len(K)-1):
    if a<=tk[i]<b:
        R2[i+1]=turn(tk[i]+off,tk[i+1]+off).T@R2[i]; dr=np.median(fw[max(0,i-12):i][:12],0) if tk[i]-a<.15 else dr; dr=dr/np.linalg.norm(dr); C2[i+1]=C2[i]+R2[i].T@dr*vg((tk[i]+tk[i+1])/2)*(tk[i+1]-tk[i])*unit
    elif tk[i]>=b: M=R2[i].T@R[i]; q=np.linalg.norm(C[i+1]-C[i]); s=vg((tk[i]+tk[i+1])/2)*(tk[i+1]-tk[i])*unit/max(q,1e-9); C2[i+1]=C2[i]+M@(C[i+1]-C[i])*ratio; R2[i+1]=R[i+1]@M.T
    if tk[i]<b<=tk[i+1]: later=(tk>b)&(tk<b+12); L=np.flatnonzero(later)[:-1]; ratio=(vg(tk[L]+.05)*np.diff(tk)[L]).sum()*unit/d[L].sum(); print('scale of the later part',round(ratio,3))
for i,k in enumerate(K): q=pycolmap.Rigid3d(pycolmap.Rotation3d(R2[i]),-R2[i]@C2[i]); im[k].frame.set_cam_from_world(im[k].camera_id,q)
t=time.time(); cam=list(m.cameras.values())[0]; bo=pycolmap.BundleAdjustmentOptions(); bo.refine_principal_point=False; bo.refine_focal_length=False; bo.refine_extra_params=False; bo.print_summary=False
try: bo.ceres.loss_function_type=pycolmap.LossFunctionType.CAUCHY; bo.ceres.loss_function_scale=1.
except Exception as e: print('loss',e)
o=pycolmap.IncrementalPipelineOptions(); o.triangulation.ignore_two_view_tracks=False
for step,err in enumerate((10,3,2)):
    o.mapper.filter_max_reproj_error=float(err); o.triangulation.complete_max_reproj_error=float(err); o.triangulation.merge_max_reproj_error=float(err); o.triangulation.create_max_angle_error=float(err)/3+.6; o.triangulation.continue_max_angle_error=float(err)/3+.6
    m=pycolmap.triangulate_points(m,D/'sfm/db.db',D/'sfm/images',D/'sfm/tmp',clear_points=True,options=o,refine_intrinsics=False)
    if step>=1: bo.refine_focal_length=bo.refine_extra_params=True
    pycolmap.bundle_adjustment(m,bo); pycolmap.ObservationManager(m).filter_all_points3D(float(err),1.0); q={int(i.name[:5]):i for i in m.images.values()}; Rn=np.array([q[k].cam_from_world().rotation.matrix() for k in K]); e=[np.degrees(np.linalg.norm(cv2.Rodrigues((Rn[i+1]@Rn[i].T).T@turn(tk[i]+off,tk[i+1]+off).T)[0])) for i in range(len(K)-1)]
    print(step,'points',m.num_points3D(),'error',round(m.compute_mean_reprojection_error(),3),'against the gyroscope: median',round(float(np.median(e)),3),'worst',round(float(np.max(e)),2),'at',round(tk[int(np.argmax(e))],1),[round(x,4) for x in list(m.cameras.values())[0].params],round(time.time()-t),'s',flush=True)
shutil.rmtree(D/'sfm/tmp',ignore_errors=True); m.write(src)
