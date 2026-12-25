"""FLUX.2 klein 4B (Apache 2.0) on a small graphics card: texts are encoded once on the processor, the painter runs with 8 bit storage.
python paint.py texts <file.json>   encodes {name: text} -> <work>/texts.pt
Painter().paint([pictures], name, w, h, seed) -> picture"""
import sys, os, json, time, torch
from PIL import Image
from common import WORK
os.environ.setdefault('HF_HOME','C:/Users/Admin/AppData/Local/Temp/claude/s/977782174111/scratchpad/hf'); NAME='black-forest-labs/FLUX.2-klein-4B'
def texts(d,out=WORK+'texts.pt'):
    from diffusers import Flux2KleinPipeline
    old=torch.load(out) if os.path.exists(out) else {}; d={k:v for k,v in d.items() if old.get(k,{}).get('text')!=v}
    if not d: return
    p=Flux2KleinPipeline.from_pretrained(NAME,transformer=None,vae=None,torch_dtype=torch.bfloat16)
    for k,v in d.items(): t=time.time(); e=p.encode_prompt(v,device='cpu',max_sequence_length=256); old[k]=dict(text=v,e=e[0].to(torch.bfloat16)); print(k,tuple(e[0].shape),round(time.time()-t,1),'s',flush=True)
    torch.save(old,out)
class Painter:
    def __init__(self,inpaint=False,lora=None):
        from diffusers import Flux2KleinPipeline, Flux2Transformer2DModel, AutoencoderKLFlux2
        tr=Flux2Transformer2DModel.from_pretrained(NAME,subfolder='transformer',torch_dtype=torch.bfloat16); tr.enable_layerwise_casting(storage_dtype=torch.float8_e4m3fn,compute_dtype=torch.bfloat16); self.tr=tr.to('cuda')
        self.p=Flux2KleinPipeline.from_pretrained(NAME,transformer=self.tr,text_encoder=None,tokenizer=None,torch_dtype=torch.bfloat16); self.p.vae.to('cuda'); self.p.set_progress_bar_config(disable=True); self.e=torch.load(WORK+'texts.pt')
    def paint(self,pics,name,w=1024,h=576,seed=0,steps=4,latents=None):
        with torch.inference_mode(): return self.p(image=pics,prompt=None,prompt_embeds=self.e[name]['e'].to('cuda'),width=w,height=h,num_inference_steps=steps,guidance_scale=1.0,generator=torch.Generator('cuda').manual_seed(seed)).images[0]
if __name__=='__main__' and sys.argv[1]=='texts': texts(json.load(open(sys.argv[2],encoding='utf8')))
