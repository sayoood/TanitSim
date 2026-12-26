"""The bonnet is a mirror: it shows the number plate of the car in front upside down. Its pixels are used nowhere (uhood.png leaves them out), so they are blurred until nothing can be read.
python bonnet.py <clip>   changes u/ in place, once (bonnet.json)"""
import sys, os, glob, json, cv2, numpy as np
from concurrent.futures import ThreadPoolExecutor
from common import *
c=sys.argv[1]; D=WORK+c+'/'; cv2.setNumThreads(1)
if os.path.exists(D+'bonnet.json'): print('done before'); sys.exit()
h=(cv2.imread(D+'uhood.png',0)>0).astype(np.uint8); y,x=np.nonzero(h); a,b=max(0,y[y>H//2].min()-2),H; m=h[a:b,:,None]>0
def one(f):
    im=cv2.imread(f); s=im[a:b]; n=m.sum(); q=cv2.resize(cv2.resize(s,(W//48,max(1,(b-a)//24)),interpolation=cv2.INTER_AREA),(W,b-a),interpolation=cv2.INTER_LINEAR); im[a:b]=np.where(m,q,s); cv2.imwrite(f,im,[1,98]); return 1
F=sorted(glob.glob(D+'u/*.jpg')); 
with ThreadPoolExecutor(8) as e: n=sum(e.map(one,F))
json.dump(dict(pictures=n,rows=[int(a),int(b)]),open(D+'bonnet.json','w')); print(c,'bonnet blurred in',n,'pictures, rows',a,'to',b,'share of the mask there',round(float(m.mean()),3))
