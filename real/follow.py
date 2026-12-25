"""Second half of track.py: outlines through time with SAM 2.1 (video), started from the boxes of found.json.
python follow.py <clip>  ->  masks/<picture>.png (16 bit, track number) and tracks.json"""
import sys, json, os, numpy as np, torch, cv2, time
from PIL import Image
from common import *
c=sys.argv[1]; J=json.load(open(WORK+c+'/found.json')); K,found=J['keys'],J['found']; out=WORK+c+'/masks'; os.makedirs(out,exist_ok=True); dev='cuda'
from transformers import Sam2VideoModel, Sam2VideoProcessor
name='facebook/sam2.1-hiera-large'; pr=Sam2VideoProcessor.from_pretrained(name); model=Sam2VideoModel.from_pretrained(name,torch_dtype=torch.float16).to(dev).eval()
def iou(a,b): x=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1])); return x/((a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-x+1e-6)
def box(m):
    y=np.flatnonzero(m.any(1)); x=np.flatnonzero(m.any(0)); return None if len(y)==0 else [int(x[0]),int(y[0]),int(x[-1])+1,int(y[-1])+1]
def follow(vid,start,seeds):
    """seeds: {track: box or outline} at picture start -> {picture: {track: outline}}"""
    ses=pr.init_video_session(video=vid[start:],inference_device=dev,dtype=torch.float16,video_storage_device='cpu',processing_device=dev)
    ids=list(seeds); first=seeds[ids[0]]
    if isinstance(first,np.ndarray): pr.add_inputs_to_inference_session(inference_session=ses,frame_idx=0,obj_ids=ids,input_masks=[torch.from_numpy(seeds[t]) for t in ids])
    else: pr.add_inputs_to_inference_session(inference_session=ses,frame_idx=0,obj_ids=ids,input_boxes=[[[float(v) for v in seeds[t]] for t in ids]],original_size=(H,W))
    res={}
    with torch.no_grad():
        for o in model.propagate_in_video_iterator(inference_session=ses,start_frame_idx=0):
            M=pr.post_process_masks([o.pred_masks],original_sizes=[[H,W]],binarize=True)[0]; res[o.frame_idx+start]={int(a):M[q].reshape(H,W).cpu().numpy().astype(bool) for q,a in enumerate(ses.obj_ids)}
    return res
CH=24; tracks={}; nxt=1; last={}; t0=time.time()
for s in range(0,len(K),CH):
    n=min(CH+1,len(K)-s)
    if n<2 and s: break
    vid=[Image.open(frame(c,K[s+j])).convert('RGB') for j in range(n)]; M=[{} for _ in range(n)]
    if last:
        for j,r in follow(vid,0,last).items(): M[j].update(r)
    for j in range(n):
        have=[(t,m,box(m)) for t,m in M[j].items()]; have=[h for h in have if h[2]]; seeds={}
        for b,sc,k in found[s+j]:
            if sc<.5 or (b[2]-b[0])*(b[3]-b[1])<260: continue
            x,y=min(W-1,int((b[0]+b[2])/2)),min(H-1,int((b[1]+b[3])/2))
            if any(iou(b,h[2])>.35 or h[1][y,x] for h in have): continue
            seeds[nxt]=b; tracks[nxt]=dict(kind=k,first=s+j,score=sc); nxt+=1
        if seeds:
            for q,r in follow(vid,j,seeds).items():
                for t,m in r.items():
                    # the same thing under a second number: keep the older one
                    if any(m.sum() and (m&o).sum()>.7*m.sum() for o in M[q].values()): continue
                    M[q][t]=m
    for j in range(n):
        lab=np.zeros((H,W),np.uint16)
        for t,m in sorted(M[j].items(),key=lambda e:-e[1].sum()): lab[m]=t
        cv2.imwrite(f'{out}/{K[s+j]:05d}.png',lab)
    last={t:m for t,m in M[n-1].items() if m.sum()>60}; print(f'{s+n}/{len(K)} tracks {nxt-1} now {len(last)} {time.time()-t0:.0f}s',flush=True)
T={}
for i,k in enumerate(K):
    lab=cv2.imread(f'{out}/{k:05d}.png',-1)
    for t in np.unique(lab):
        if t: b=box(lab==t); T.setdefault(int(t),dict(kind=tracks[int(t)]['kind'],boxes={}))['boxes'][k]=b+[int((lab==t).sum())]
json.dump(T,open(WORK+c+'/tracks.json','w')); print(len(T),'tracks',{k:sum(v['kind']==k for v in T.values()) for k in set(v['kind'] for v in T.values())})
