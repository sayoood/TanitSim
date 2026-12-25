"""Camera path and sparse points from the pictures (COLMAP through pycolmap). python sfm.py <clip> [first last]
Everything that can move, the bonnet and the wiper area are masked. Scale and direction come later from GPS (place.py)."""
import sys, os, time, shutil, numpy as np, cv2, pycolmap
from pathlib import Path
from common import *
c=sys.argv[1]; K=keys(c); D=Path(WORK+c+'/sfm'); shutil.rmtree(D,ignore_errors=True); (D/'images').mkdir(parents=True); (D/'masks').mkdir()
hood=cv2.imread(WORK+c+'/hood.png',0) if os.path.exists(WORK+c+'/hood.png') else None
for k in K:
    os.link(frame(c,k),D/'images'/f'{k:05d}.jpg'); lab=cv2.imread(f'{WORK}{c}/masks/{k:05d}.png',-1); m=np.where(cv2.dilate((lab>0).astype(np.uint8),np.ones((15,15)))>0,0,255).astype(np.uint8)
    if hood is not None: m[hood>0]=0
    else: m[745:]=0
    cv2.imwrite(str(D/'masks'/f'{k:05d}.jpg.png'),m)
t=time.time(); db=D/'db.db'
ro=pycolmap.ImageReaderOptions(); ro.mask_path=str(D/'masks'); ro.camera_model='OPENCV'; ro.camera_params='1290,1290,960,540,0,0,0,0'
eo=pycolmap.FeatureExtractionOptions(); eo.sift.max_num_features=6000; eo.sift.peak_threshold=.0045; eo.num_threads=12
pycolmap.extract_features(db,D/'images',camera_mode=pycolmap.CameraMode.SINGLE,reader_options=ro,extraction_options=eo); print('points found',round(time.time()-t),'s',flush=True)
po=pycolmap.SequentialPairingOptions(); po.overlap=12; po.quadratic_overlap=True
mo=pycolmap.FeatureMatchingOptions(); mo.num_threads=12
pycolmap.match_sequential(db,pairing_options=po,matching_options=mo); print('matched',round(time.time()-t),'s',flush=True)
o=pycolmap.IncrementalPipelineOptions(); o.ba_refine_principal_point=False; o.num_threads=14; o.multiple_models=False; o.min_model_size=30
(D/'out').mkdir(); r=pycolmap.incremental_mapping(db,D/'images',D/'out',options=o)
for i,m in r.items(): print(i,m.summary(),[round(x,4) for x in list(m.cameras.values())[0].params],flush=True)
print('ready',round(time.time()-t),'s')
