"""What is what in a filmed street: every fifth picture is asked for houses, walls, trees, poles, signs ... (Grounding DINO finds, SAM 2.1 outlines); the answers
of all pictures vote for each corner of the solid surface. Numbers are those of the Cityscapes label table, as in src/semantic-classes.js.
python classes.py <clip> [every=5]  ->  <work>/<clip>/classes/<picture>.png, <work>/<clip>/shell-class.npy (one number per corner of shell-raw.npz)"""
import sys, os, json, time, numpy as np, torch, cv2
from PIL import Image
from common import *
c=sys.argv[1]; every=int(sys.argv[2].split('=')[1]) if len(sys.argv)>2 else 5; D=WORK+c+'/'; z=np.load(D+'scene.npz'); K=z['keys']; dev='cuda'; os.makedirs(D+'classes',exist_ok=True)
# text, number, rank: small things win over large ones where outlines overlap
ASK=[('house. building. roof.',11,1),('bridge.',11,1),('tree. bush. hedge.',21,2),('grass. lawn.',22,2),('garden wall. stone wall. concrete wall.',12,3),('fence. railing. gate.',13,3),('sidewalk. pavement. bicycle path.',8,2),('bus shelter. electrical box. waste bin. mailbox. billboard.',4,4),('street lamp. lamp post. utility pole. sign post.',17,5),('traffic light.',19,6),('traffic sign. road sign. direction sign.',20,6)]
from transformers import AutoProcessor, AutoModelForZeroShotObjectDetection, Sam2Processor, Sam2Model
N='IDEA-Research/grounding-dino-base'; pr=AutoProcessor.from_pretrained(N); net=AutoModelForZeroShotObjectDetection.from_pretrained(N).to(dev).eval(); M=[m for m in ('facebook/sam2.1-hiera-large','facebook/sam2.1-hiera-base-plus','facebook/sam2.1-hiera-small') if os.path.isdir(os.path.join(os.environ['HF_HOME'],'hub','models--'+m.replace('/','--')))][0]; sp=Sam2Processor.from_pretrained(M); sam=Sam2Model.from_pretrained(M).to(dev).eval(); hood=cv2.imread(D+'uhood.png',0)>0; t0=time.time(); used=[]
for i in range(0,len(K),every):
    k=int(K[i]); im=Image.fromarray(cv2.cvtColor(cv2.imread(f'{D}u/{k:05d}.jpg'),cv2.COLOR_BGR2RGB)); boxes,cls,rank,sc=[],[],[],[]
    for text,n,r in ASK:
        x=pr(images=im,text=text,return_tensors='pt').to(dev)
        with torch.inference_mode(),torch.autocast('cuda',dtype=torch.float16): o=net(**x)
        q=pr.post_process_grounded_object_detection(o,x.input_ids,threshold=.27,text_threshold=.2,target_sizes=[im.size[::-1]])[0]
        for b,s in zip(q['boxes'].cpu().tolist(),q['scores'].cpu().tolist()):
            w,h=b[2]-b[0],b[3]-b[1]
            if w*h<60 or (n in(17,19,20) and w*h>.12*W*H) or (w>.97*W and h>.8*H): continue
            boxes.append(b); cls.append(n); rank.append(r); sc.append(s)
    out=np.zeros((H//2,W//2),np.uint8); best=np.zeros((H//2,W//2),np.float32)
    if boxes:
        x=sp(images=im,return_tensors='pt').to(dev)
        with torch.inference_mode(),torch.autocast('cuda',dtype=torch.float16): emb=sam.get_image_embeddings(x['pixel_values'])
        for a in range(0,len(boxes),24):
            y=sp(input_boxes=[boxes[a:a+24]],original_sizes=x['original_sizes'],return_tensors='pt').to(dev)
            with torch.inference_mode(),torch.autocast('cuda',dtype=torch.float16): o=sam(image_embeddings=emb,input_boxes=y['input_boxes'],multimask_output=False)
            m=torch.nn.functional.interpolate(o.pred_masks[0].float(),(H//2,W//2),mode='bilinear')[:,0]>0
            for j in range(len(m)): v=rank[a+j]+sc[a+j]*.9; q=m[j].cpu().numpy(); win=q&(v>best); out[win]=cls[a+j]; best[win]=v
    sky=cv2.resize((np.load(f'{D}depth/{k:05d}.npz')['sky']>.5).astype(np.uint8),(W//2,H//2),interpolation=cv2.INTER_NEAREST)>0; out[sky]=23; lab=cv2.resize(label(c,k),(W//2,H//2),interpolation=cv2.INTER_NEAREST); out[(lab>0)|hood[::2,::2]]=255; cv2.imwrite(f'{D}classes/{k:05d}.png',out); used.append(i)
    if len(used)%20==0: print(len(used),'pictures',round(time.time()-t0),'s',flush=True)
del net,sam; torch.cuda.empty_cache()
if os.path.exists(D+'shell-raw.npz'):
    q=np.load(D+'shell-raw.npz'); V=torch.tensor(q['v'],device=dev); votes=torch.zeros(len(V),35,device=dev); f=float(z['K'][0,0])
    for i in used:
        k=int(K[i]); m=torch.tensor(cv2.imread(f'{D}classes/{k:05d}.png',0),device=dev); d=torch.tensor(np.load(f'{D}depth/{k:05d}.npz')['depth'].astype(np.float32),device=dev); R=torch.tensor(z['R'][i],dtype=torch.float32,device=dev); p=V@R.T+torch.tensor(z['t'][i],dtype=torch.float32,device=dev); zc=p[:,2]; u=(p[:,0]/zc*f+W/2)/2; v=(p[:,1]/zc*f+H/2)/2; ok=((zc>1)&(zc<70)&(u>=0)&(u<W//2)&(v>=0)&(v<H//2)).nonzero()[:,0]; a,b=v[ok].long(),u[ok].long(); dv=d[(a*d.shape[0]//(H//2)),(b*d.shape[1]//(W//2))]; near=(dv/zc[ok]-1).abs()<.08; ok,a,b=ok[near],a[near],b[near]; n=m[a,b].long(); g=(n>0)&(n<35)&(n!=23); votes.index_put_((ok[g],n[g]),1/(1+zc[ok[g]]/15),accumulate=True)
    s,n=votes.max(1); n[s==0]=0; np.save(D+'shell-class.npy',n.cpu().numpy().astype(np.uint8)); print('corners with a name',round(float((n>0).float().mean()),3),{int(a):int((n==a).sum()) for a in n.unique()})
