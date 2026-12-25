"""Measure the first divergent C1 inputs in the two Market runs."""
from pathlib import Path
import numpy as np
from PIL import Image
import zipfile,io,json,hashlib
folder=Path('evidence')
def check(candidate=None):
    rows=[]
    def find(prefix):return next(folder.glob(prefix+'sportback-pane-side-boulevard-serial54-9-8-trt-graph-fast-ticks6-1.zip'))
    dest=find('Confirm54-') if candidate is None else next(folder.glob('Repeat55-'+candidate+'-*-1.zip'))
    with zipfile.ZipFile(find('REFe-nav-')) as a, zipfile.ZipFile(dest) as b:
        for tick in range(0,49,6):
            for name in ['CAM_F0','CAM_L0','CAM_R0','CAM_B0']:
                key=f'cameras/{name}/{tick:09d}.jpg'
                inputs=[z.read(key) for z in [a,b]]
                left,right=[np.array(Image.open(io.BytesIO(f)),dtype=np.int16) for f in inputs]
                diff=np.abs(left-right).max(axis=2)
                y,x=np.nonzero(diff)
                row=dict(tick=tick,name=name,sha=[hashlib.sha256(f).hexdigest() for f in inputs],changed=len(y),peak=int(diff.max()),
                         bounds=[int(v) for v in (x.min(),y.min(),x.max(),y.max())] if len(y) else [])
                if tick<=6 or tick==24 or name=='CAM_F0':print(tick,name,len(y),row['peak'],row['bounds'])
                rows.append(row)
    (folder/('difference55'+('-'+candidate if candidate else '')+'.json')).write_text(json.dumps(rows,indent=2))
if __name__=='__main__':
    import sys
    check(sys.argv[1] if len(sys.argv)>1 else None)
