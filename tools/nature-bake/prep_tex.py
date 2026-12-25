import sys,os
from PIL import Image
import numpy as np
# usage: prep_tex.py outdir name:path[:alphapath] ...
out=sys.argv[1]
for spec in sys.argv[2:]:
    p=spec.split(',')
    name=p[0];im=Image.open(p[1]).convert('RGB');a=np.asarray(im)
    if len(p)>2:
        al=np.asarray(Image.open(p[2]).convert('L'));a=np.dstack([a,al])
    else:
        a=np.dstack([a,np.full(a.shape[:2],255,np.uint8)])
    open(os.path.join(out,name+'.rgba'),'wb').write(np.ascontiguousarray(a).tobytes())
    open(os.path.join(out,name+'.size'),'w').write('%d %d'%(a.shape[1],a.shape[0]))
