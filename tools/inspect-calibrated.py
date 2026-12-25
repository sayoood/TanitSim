"""Independent check of the C1 optics using the research model's actual Python configuration."""
from pathlib import Path
import copy
import json
import subprocess
import numpy as np
from scipy.spatial.transform import Rotation
from c1_model import REFeConfig, REFe
import torch
from preset import exact_profile

root=Path(__file__).resolve().parents[1]
def main():
    js="""
    import {calibratedRig,buildGrid} from './src/calibrated.js'
    import {calibrate} from './src/data.js'
    import {pixel} from './src/projection.js'
    const rig=calibratedRig().map(calibrate)
    const grid=buildGrid(),rays=[]
    for(let i=0;i<512;i+=7)for(let j=0;j<960;j+=11){
     const u=Math.min(959,j),v=Math.min(511,i)
     const k=2*(u+(511-v)*960)
     const x=(grid[k]-.5)*960*1.38/772.5,y=(.5-grid[k+1])*512*1.38/772.5
     rays.push([u+.5,v+.5,x,y,...pixel(rig[0],[x,y,1])])
    }
    console.log(JSON.stringify({rays,rig}))
    """
    parsed=json.loads(subprocess.check_output(['node','--input-type=module','-e',js],cwd=root))
    with torch.device("meta"):
        cfg=REFe(REFeConfig(nav_mode='command',detach_scorer_context=False))
    rig=parsed['rig']
    assert exact_profile(rig,cfg)==cfg.baked_calib()
    edits=[('pitch',1.0),('forward',-.5),('fps',20),('exposure',1.2),('profile','other'),('sigma',.5)]
    for k,val in edits:
        bad=copy.deepcopy(rig)
        bad[1][k]=val
        try:
            exact_profile(bad,cfg)
        except ValueError:
            continue
        raise RuntimeError('Accepted malformed '+k)
    u,v,x,y,reproj_u,reproj_v=np.asarray(parsed['rays']).T
    residual=np.hypot(reproj_u-u,reproj_v-v)
    # Independently express the ray in forward/left/up, then transform
    # back to the optical frame via the browser's right/up/forward matrix.
    metrics=[]
    for c,r in zip(rig,cfg.baked_calib()):
        fx,fy,cx,cy,k1,k2,p1,p2,k3,tx,ty,tz,w,i,j,k=r
        basis=Rotation.from_quat([i,j,k,w])
        xyz=basis.apply(np.column_stack([x,y,np.ones_like(x)])*21)+np.array([tx,ty,tz])
        right_up_forward=np.column_stack([-xyz[:,1],xyz[:,2],xyz[:,0]-1.4,np.ones_like(x)])
        a,b,d,_=np.asarray(c['opticalFromRightUpForward'])@right_up_forward.T
        a/=d
        b/=d
        err=np.hypot(a-x,b-y)
        z=a*a+b*b
        radial=1+k1*z+k2*z*z+k3*z**3
        du=(a*radial+2*p1*a*b+p2*(z+2*a*a))*fx+cx
        dv=(b*radial+2*p2*a*b+p1*(z+2*b*b))*fy+cy
        delta=np.hypot(du*960/1920-u,dv*512/1080-v)
        assert err.max()<1e-10
        assert delta.max()<.002
        metrics.append(dict(name=c['name'],rays=len(x),max_ray_error=float(err.max()),max_error_px=float(delta.max()),
                            mean_error_px=float(delta.mean())))
    report=dict(count=len(x)*len(metrics),max_forward_px=float(residual.max()),
                rejected=len(edits),exact_calibration=True,metrics=metrics)
    print(report)
    (root/'evidence'/'c1-calibration.json').write_text(json.dumps(report,indent=2))
if __name__=='__main__':
    main()
