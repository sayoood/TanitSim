"""Fit a second-order curved optical cover and check both body sides in metres."""
import runpy,numpy as np,json,subprocess
from pathlib import Path
from coachwork64 import models
sample=runpy.run_path(str(Path(__file__).with_name('windshield-profile.py')))['samples']
specs=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {lamps,centre} from './src/headlamps.js';console.log(JSON.stringify(Object.entries(lamps).map(([k,v])=>[k,...v,centre(k)])))"]))
report={}
for spec,(key,(i,o,a,b),(m,n,style,pos),centre) in zip(models,specs,strict=True):
    assert spec[0]==key
    hit=sample(spec)
    grid=[]
    for side in (-1,1):
        for t in np.linspace(.015,.985,17):
            x=i+(o-i)*t
            for u in np.linspace(-.46,.46,7):
                y=a+(b-a)*t+(m+(n-m)*t)*u
                q=hit(x*side,y)
                if q is None or q[0]>-spec[3]*.5+.71:continue
                grid.append([x,y,q[0]])
    x,y,z=np.array(grid).T
    X=x-.61
    design=np.stack([np.ones_like(x),X,X*X,y-a],axis=-1)
    fit=np.linalg.lstsq(design,z,rcond=None)[0]
    error=np.abs(design@fit-z)
    anchors=[[side*centre[0],centre[1],hit(side*centre[0],centre[1])[0]] for side in [-1,1]]
    assert max(a[-1] for a in anchors)<-spec[3]*.5+.42
    report[key]=dict(samples=len(grid),maxSamples=238,coeff=np.round(fit,5).tolist(),anchors=anchors,
                     median_mm=round(1000*np.median(error),2),p95_mm=round(1000*np.percentile(error,95),2),max_mm=round(1000*max(error),2))
    print(key,len(grid),report[key]['coeff'],[v[2] for v in anchors],report[key]['p95_mm'],report[key]['max_mm'])
Path('evidence/fit68.json').write_text(json.dumps(report,indent=2))
