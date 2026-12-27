"""Corrects the end of measured ways in scene.json (common.py: REVIEW ends). A road user that leaves the picture is cut by its edge; the box says no more where it is, its wheels on the ground do.
python ends.py <clip>   (after scene.py, and once more after sides.py; running it again changes nothing)"""
import sys, json, math, numpy as np, cv2
from scipy.interpolate import PchipInterpolator
from common import *
c=sys.argv[1]; F=__import__('os').path.dirname(__import__('os').path.abspath(__file__))+f'/../public/real/{c}/scene.json'; S=json.load(open(F)); O=S['origin']; g=np.load(groundfile(c)); GS=float(g['step']); H=g['height'].astype(np.float32)
def gz(x,y): x,y=np.atleast_1d(x),np.atleast_1d(y); return cv2.remap(H,((x-g['x0'])/GS).astype(np.float32)[None],((y-g['y0'])/GS).astype(np.float32)[None],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)[0]
for a in S['actors']:
    if a['id'] in REVIEW[c].get('place',{}): x,y=REVIEW[c]['place'][a['id']]; a['y']=round(a['y']+float(gz(x,y)[0]-gz(a['x']-O['x'],O['z']-a['z'])[0]),3); a['x'],a['z']=round(x+O['x'],3),round(O['z']-y,3); print(a['id'],a['kind'],'moved to its points')
    q=REVIEW[c].get('ends',{}).get(a['id'])
    if not q: continue
    p=a['path']; t=np.array(p['t']); w=np.array(q['way']); k=np.clip((t-w[0,0])/.3,0,1); k=k*k*(3-2*k); x,y,h=[PchipInterpolator(w[:,0],w[:,j])(np.maximum(t,w[0,0])) for j in (1,2,3)]
    old=[np.array(p['x'])-O['x'],O['z']-np.array(p['z']),np.array(p['h'])]; x,y,h=[o*(1-k)+n*k for o,n in zip(old,(x,y,h))]; L=a['size'][0]*.4; f=np.sin(h),np.cos(h); pitch=np.arctan2(gz(x+f[0]*L,y+f[1]*L)-gz(x-f[0]*L,y-f[1]*L),2*L); r=lambda v,n=3: [round(float(u),n) for u in v]
    p.update(x=r(x+O['x']),z=r(O['z']-y),h=r(h,4),y=r(np.where(k>0,gz(x,y)*k+np.array(p['y'])*(1-k),p['y'])),p=r(np.where(k>0,pitch*k+np.array(p['p'])*(1-k),p['p']),4)); a['after']=q['after'];
    if 'paint' in q: a['paint']=q['paint']   # colour of the flank in the film; sides.py read it from the rear
    print(a['id'],a['kind'],'way corrected from',w[0,0],'s')
json.dump(S,open(F,'w'),separators=(',',':'))
