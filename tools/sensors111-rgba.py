# Convert .rgba dumps to PNG. python -I sensors111-rgba.py prefix...
import sys,numpy as np
from PIL import Image
for p in sys.argv[1:]:
    w,h=map(int,open(p+'.txt').read().split());a=np.frombuffer(open(p+'.rgba','rb').read(),np.uint8).reshape(h,w,4)
    Image.fromarray(a[...,:3]).save(p+'.png')
