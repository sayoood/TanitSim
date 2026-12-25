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
        tr=Flux2Transformer2DModel.from_pretrained(NAME,subfolder='transformer',torch_dtype=torch.bfloat16); tr.enable_layerwise_casting(storage_dtype=torch.float8_e4m3fn,compute_dtype=torch.bfloat16); self.tr=tr
        self.p=Flux2KleinPipeline.from_pretrained(NAME,transformer=self.tr,text_encoder=None,tokenizer=None,torch_dtype=torch.bfloat16); self.p.vae.to('cuda'); self.p.set_progress_bar_config(disable=True); self.e=torch.load(WORK+'texts.pt')
    def paint(self,pics,name,w=1024,h=576,seed=0,steps=4,latents=None):
        self.tr.to('cuda')
        with torch.inference_mode(): return self.p(image=pics,prompt=None,prompt_embeds=self.e[name]['e'].to('cuda'),width=w,height=h,num_inference_steps=steps,guidance_scale=1.0,generator=torch.Generator('cuda').manual_seed(seed)).images[0]
    def fill(self,pic,known,name,ref=None,seed=0,steps=4,clear=.72,rough=.3,free=1,guide=None,plan=None,first=1,late=None,last=2,real=None):
        """Completes a view: pic (h,w,3) as drawn from the world, known (h,w) 0 to 1. Clear parts stay as they are in every step; rough parts (right place, but
        blurry) keep their shapes until the last step, which makes them sharp; the rest is invented. guide: flat colours for it; where plan is not 0 they are held for the first steps (first), so roads and pavements
        come out where the ground plan has them. late: parts of earlier imagined views; they keep
        their shapes until the last steps (last) and only become sharp. The camera view cannot change, because the clear parts hold it.
        real: parts fetched from the film pictures (real/film.py): right place and right content, but stretched; a map with the number of last steps in which they are free to become clean (0: not such a part)."""
        import numpy as np, cv2
        from diffusers.pipelines.flux2.pipeline_flux2_klein_inpaint import Flux2KleinInpaintPipeline, compute_empirical_mu
        if not hasattr(self,'q'): self.q=Flux2KleinInpaintPipeline(scheduler=self.p.scheduler,vae=self.p.vae,text_encoder=None,tokenizer=None,transformer=self.tr,is_distilled=True)
        q=self.q; h,w=known.shape; dev='cuda'; dt=torch.bfloat16; gen=torch.Generator(dev).manual_seed(seed); th,tw=h//16,w//16; lo=cv2.resize(known,(tw,th),interpolation=cv2.INTER_AREA); least=cv2.erode(known,np.ones((9,9)))[8::16,8::16][:th,:tw]; keep=(lo>clear)&(least>clear*.7); prev=(cv2.resize(late.astype(np.float32),(tw,th),interpolation=cv2.INTER_AREA)>.55)&~keep if late is not None else np.zeros_like(keep); part=(cv2.resize((real>0).astype(np.float32),(tw,th),interpolation=cv2.INTER_AREA)>.5)&~keep&~prev if real is not None else np.zeros_like(keep); wait=cv2.resize(real.astype(np.uint8),(w,h))[8::16,8::16][:th,:tw]*part if real is not None else part*0; soft=~keep&~prev&~part&(lo>rough); open_=~keep&~soft&~prev&~part
        g=cv2.GaussianBlur(cv2.resize(open_.astype(np.float32),(w,h),interpolation=cv2.INTER_NEAREST),(0,0),5)[...,None]; x=pic*(1-g)+(128 if guide is None else guide)*g
        self.tr.to(dev)
        with torch.inference_mode():
            prep=lambda a: torch.from_numpy(np.asarray(a).astype(np.float32)/127.5-1).permute(2,0,1)[None].to(dev,dt); e=self.e[name]['e'].to(dev); sch=q.scheduler; sch.set_timesteps(sigmas=np.linspace(1.,1/steps,steps),device=dev,mu=compute_empirical_mu(th*tw,steps)); T=sch.timesteps; sch.set_begin_index(0)
            z0=q._encode_vae_image(image=prep(pic),generator=gen); ids=q._prepare_latent_ids(z0).to(dev); noise=torch.randn(z0.shape,generator=gen,device=dev,dtype=dt); conds=[prep(x)]+([prep(ref)] if ref is not None else []); cl,ci=q.prepare_image_latents(conds,1,gen,dev,dt); z0,noise=q._pack_latents(z0),q._pack_latents(noise); lat=noise; _,tids=q.encode_prompt(prompt=None,prompt_embeds=e,device=dev); K=torch.from_numpy(keep.reshape(1,-1,1)).to(dev); zx=cl[:,:lat.size(1)]; B=torch.from_numpy((open_&(plan[8::16,8::16][:th,:tw]>0) if plan is not None else open_&False).reshape(1,-1,1)).to(dev); S,Z,Y=[torch.from_numpy(q_.reshape(1,-1,1)).to(dev) for q_ in (soft,prev,wait.astype(np.int32))]; allids=torch.cat([ids,ci],1)
            torch.cuda.empty_cache()
            for i,t in enumerate(T):
                v=self.tr(hidden_states=torch.cat([lat,cl],1).to(dt),timestep=t.expand(1).to(dt)/1000,guidance=None,encoder_hidden_states=e,txt_ids=tids,img_ids=allids,return_dict=False)[0][:,:lat.size(1)]; lat=sch.step(v,t,lat,return_dict=False)[0]; s=float(sch.sigmas[i+1]); own=(1-s)*z0+s*noise; hold=K|(S if i<steps-1-free else torch.zeros_like(S))|(Z if i<steps-1-last else torch.zeros_like(Z))|((Y>0)&(i<steps-1-Y)); lat=torch.where(hold,own.to(lat.dtype),lat); lat=torch.where(B,((1-s)*zx+s*noise).to(lat.dtype),lat) if i<first else lat
            del cl,v; self.tr.to('cpu'); torch.cuda.empty_cache(); y=q._unpack_latents_with_ids(lat,ids); m=q.vae.bn.running_mean.view(1,-1,1,1).to(dev,y.dtype); sd=torch.sqrt(q.vae.bn.running_var.view(1,-1,1,1)+q.vae.config.batch_norm_eps).to(dev,y.dtype); y=q.vae.decode(q._unpatchify_latents(y*sd+m).to(dt),return_dict=False)[0][0].float().permute(1,2,0).cpu().numpy(); return np.clip((y+1)*127.5,0,255).astype(np.uint8),keep,soft,prev,part
if __name__=='__main__' and sys.argv[1]=='texts': texts(json.load(open(sys.argv[2],encoding='utf8')))
