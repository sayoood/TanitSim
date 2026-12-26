"""Distances of finished pictures of new streets: all pictures of one direction of a street together, with their known cameras.
python viewdepth.py <clip> <folder with views.json> <pictures> <out.npz> [res=1344]"""
import sys, os, json, types, numpy as np, torch, cv2
from common import *
c,folder,pics,out,*rest=sys.argv[1:]; res=int(rest[0].split('=')[1]) if rest else 1344; sys.modules['depth_anything_3.utils.export']=types.SimpleNamespace(export=None)
from depth_anything_3.api import DepthAnything3
from PIL import Image
net=DepthAnything3.from_pretrained('depth-anything/DA3-LARGE-1.1',cache_dir=os.environ.get('REAL_DEPTH','F:/tmp/tanitsim/hf/hub')).eval().to('cuda'); Q=json.load(open(f'{WORK}{c}/{folder}/views.json')); G={}; r={}
for v in Q: G.setdefault((v['street'],v['name'][1]),[]).append(v)
for g in G.values():
    I=[]; V=[]; K=[]
    for v in g: im=cv2.cvtColor(cv2.imread(f"{pics}/{v['name']}.png"),cv2.COLOR_BGR2RGB); w,h=v['w'],v['h']; I.append(Image.fromarray(cv2.resize(im,(w,h),interpolation=cv2.INTER_AREA))); m=np.eye(4); m[:3,:3]=v['M']; m[:3,3]=-m[:3,:3]@np.array(v['X']); V.append(m); K.append([[v['f'],0,w/2],[0,v['f'],h*v['cy']],[0,0,1]])
    with torch.inference_mode(): q=net.inference(I,extrinsics=np.array(V,np.float32),intrinsics=np.array(K,np.float32),process_res=res)
    for v,d,k in zip(g,q.depth,q.conf): r[v['name']]=np.asarray(d,np.float32); r[v['name']+'-c']=np.asarray(k,np.float16)
    print(g[0]['name'],len(g),q.depth[0].shape,round(torch.cuda.max_memory_allocated()/1e9,1),'GB',flush=True); torch.cuda.empty_cache()
np.savez(out,**r)
