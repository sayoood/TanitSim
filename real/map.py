"""Second half of sfm.py: the camera path from the stored matches, first with the known focal length, then everything refined together.
python map.py <clip>"""
import sys, time, shutil, numpy as np, pycolmap
from pathlib import Path
from common import *
c=sys.argv[1]; D=Path(WORK+c+'/sfm'); shutil.rmtree(D/'out',ignore_errors=True); (D/'out').mkdir(); t=time.time()
o=pycolmap.IncrementalPipelineOptions(); o.ba_refine_focal_length=False; o.ba_refine_principal_point=False; o.ba_refine_extra_params=False; o.num_threads=14; o.multiple_models=False; o.min_model_size=30; o.ba_global_frames_ratio=1.3; o.ba_global_points_ratio=1.3; o.ba_global_max_num_iterations=20
r=pycolmap.incremental_mapping(D/'db.db',D/'images',D/'out',options=o); m=max(r.values(),key=lambda m:m.num_reg_images()); print(m.summary(),round(time.time()-t),'s',flush=True)
b=pycolmap.BundleAdjustmentOptions(); b.refine_focal_length=True; b.refine_principal_point=False; b.refine_extra_params=True
for k in range(3):
    pycolmap.bundle_adjustment(m,b); m.filter_all_points3D(2.0,1.0) if hasattr(m,'filter_all_points3D') else pycolmap.ObservationManager(m).filter_all_points3D(2.0,1.0)
    print('refined',[round(x,4) for x in list(m.cameras.values())[0].params],'error',round(m.compute_mean_reprojection_error(),3),round(time.time()-t),'s',flush=True)
shutil.rmtree(D/'out'); (D/'out/0').mkdir(parents=True); m.write(D/'out/0'); print('pictures',m.num_reg_images(),'of',len(keys(c)))
