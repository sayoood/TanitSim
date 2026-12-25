"""Buildings and sky in a picture: Grounding DINO finds them by name, SAM 2.1 draws their outline. A white wall under a grey winter sky has the colour and the calm
of the sky; without this check it became a hole in the house. A sky with clouds is not calm; without the outline its clouds became points (real/grow.py)."""
import os, glob, numpy as np, torch
HUB=os.environ.get('REAL_DEPTH','F:/tmp/tanitsim/hf/hub'); at=lambda n: sorted(glob.glob(f"{HUB}/models--{n.replace('/','--')}/snapshots/*"))[-1]
class Houses:
    def __init__(self,text='house. building. roof. barn. garage. chimney. wall. bridge.',sky='sky. cloud.',dev='cuda'):
        from transformers import AutoProcessor, AutoModelForZeroShotObjectDetection, Sam2Processor, Sam2Model
        a,b=at('IDEA-Research/grounding-dino-base'),at('facebook/sam2.1-hiera-large'); self.dev=dev; self.pr=AutoProcessor.from_pretrained(a); self.net=AutoModelForZeroShotObjectDetection.from_pretrained(a).eval(); self.sp=Sam2Processor.from_pretrained(b); self.sam=Sam2Model.from_pretrained(b).eval(); self.text,self.sky=text,sky
    def boxes(self,im,text,threshold):
        x=self.pr(images=im,text=text,return_tensors='pt').to(self.dev); q=self.pr.post_process_grounded_object_detection(self.net(**x),x.input_ids,threshold=threshold,text_threshold=.2,target_sizes=[im.size[::-1]])[0]; return [b for b in q['boxes'].cpu().tolist() if (b[2]-b[0])*(b[3]-b[1])>300]
    def find(self,im,threshold=.25):
        """im (h,w,3) uint8 -> mask of all buildings, mask of the sky"""
        from PIL import Image
        im=Image.fromarray(im); w,h=im.size; self.net.to(self.dev); self.sam.to(self.dev)
        try:
            with torch.inference_mode(),torch.autocast(self.dev,dtype=torch.float16,enabled=self.dev=='cuda'):
                x=self.sp(images=im,return_tensors='pt').to(self.dev); e=self.sam.get_image_embeddings(x['pixel_values'])
                def outline(box):
                    m=[]
                    for a in range(0,len(box),24):
                        y=self.sp(input_boxes=[box[a:a+24]],original_sizes=x['original_sizes'],return_tensors='pt').to(self.dev); o=self.sam(image_embeddings=e,input_boxes=y['input_boxes'],multimask_output=False)
                        m.append((torch.nn.functional.interpolate(o.pred_masks[0].float(),(h,w),mode='bilinear')[:,0]>0).cpu().numpy())
                    return np.concatenate(m) if m else np.zeros((0,h,w),bool)
                a=outline([b for b in self.boxes(im,self.text,threshold) if not (b[2]-b[0]>.97*w and b[3]-b[1]>.8*h)]).any(0); s=outline(self.boxes(im,self.sky,.2))
                s=[m for m in s if m[:14].mean()>.05 and m.mean()>.01]  # sky reaches the upper edge
        finally: self.net.to('cpu'); self.sam.to('cpu'); torch.cuda.empty_cache()
        return a,(np.any(s,0)&~a if s else np.zeros((h,w),bool))
