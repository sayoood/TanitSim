"""People 0.112: photographic faces. Rocketbox head texture (2048) -> Nano Banana 3 photo version in the same UV layout
-> registration to the original (optical flow, rejected when the shift is too big) -> colour match -> normal and roughness maps.
   PEOPLE_SCRATCH=<folder> python tools/people112.py fetch|gen|bake|all <key> [<key>...]      (key as in public/person-<key>.glb)
   NANO_LOG=<file> logs the paid calls. Output goes to <SCRATCH>/head/<key>_{raw,color,normal,rough}.png; people111.py avatar picks them up.
Run with the scratch venv (numpy, pillow, cv2)."""
import sys,os,json,numpy as np,cv2
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
import people111 as P1
from PIL import Image
SCR=P1.SCR;HEAD=os.path.join(SCR,'head');os.makedirs(HEAD,exist_ok=True)
def name_of(key):
 T=P1.tree()
 for grp in('Adults','Children','Professions'):
  for cand in('_'.join(w.capitalize() for w in key.split('-')),):
   if 'Assets/Avatars/%s/%s/Export/%s.fbx'%(grp,cand,cand) in T:return cand
 raise SystemExit('no avatar '+key)
def head_files(key):
 T=P1.tree();nm=name_of(key);base=P1.avatar_dir(T,nm);work=os.path.join(SCR,'raw',nm);os.makedirs(work,exist_ok=True)
 f={}
 for p in T:
  if p.startswith(base+'/Textures/') and p.endswith('.tga'):
   n=p.split('/')[-1][:-4]
   for k in('head_color','head_normal','head_specular','body_color','body_normal','body_specular'):
    if k in n and k not in f:f[k]=P1.get(P1.RAW+p,os.path.join(work,n+'.tga'))
 return f
BODYPROMPT=("This image is a UV texture atlas of the clothing and exposed body of a 3D person: flat unwrapped garment panels (shirt, jacket, trousers, sleeves, collars, pockets, belt), hands, arms and shoes on a black background. "
 "Re-render it as a real camera photograph texture of the same garments made of real fabric: visible weave and knit structure, thread and fibre detail, real seams with stitching, buttons and zips with real metal and plastic detail, natural wrinkles and creases, slight fading and wear, subtle dirt on shoe soles, "
 "photographed with a real lens under flat even diffuse daylight with no cast shadows and no baked highlights. Keep EXACTLY the same layout: every panel, seam line, pocket, button, print, logo, hand, finger and shoe must stay at the identical pixel position and outline, with the same colours and the same garments, so the result can be overlaid on the input. "
 "Skin of hands and arms: real skin with pores, fine hair and natural redness at the knuckles. Keep the black background black. Output a single square image.")
def gen_body(key,size='2K',force=False):
 import nano112
 out=os.path.join(HEAD,key+'_braw.png')
 if os.path.exists(out) and not force:return out
 f=head_files(key);src=os.path.join(HEAD,key+'_bin.png')
 Image.open(f['body_color']).convert('RGB').save(src)
 r=nano112.make(out,BODYPROMPT,size,'1:1',[src]);os.remove(src);return r
PROMPT=("This image is a UV texture atlas of a 3D human head: the front of the face in the centre, the left and right side of the head (ears, hair) mirrored to the sides, "
 "the neck below, and small mouth and eyeball parts at the bottom-left. Re-render it as a high resolution photographic skin and hair texture of a real, ordinary, fictional %s, "
 "keeping EXACTLY the same layout: every feature (eyebrows, eye openings, nose, nostrils, lips, ears, hairline, hair mass and hair colour, beard if present, neck, headwear or hair accessories if present, "
 "the black background shape) must stay at the identical pixel position and outline, so the result can be overlaid on the input. Keep the same skin tone and the same hair colour and style. "
 "Add realistic pores, fine skin texture, natural skin colour variation, individual eyebrow hairs, eyelashes, natural lips with fine lines, individual hair strands with natural colour depth, "
 "real stubble or beard strands where the input has them. Neutral relaxed expression, completely flat even diffuse lighting with no cast shadows, no highlights and no baked ambient shading. "
 "Keep the eye openings dark exactly as in the input (the eyeballs are separate objects). Keep the black background black. Keep the bottom-left parts at the same place. Output a single square image.")
def who(e):
 if e['age']<14:return 'child (%s, about %d years)'%('girl' if e['sex']=='f' else 'boy',e['age'])
 return '%s adult, about %d years old'%('woman' if e['sex']=='f' else 'man',e['age'])
def entry(key):
 # parse src/people-cast.js without a JS engine
 import re
 s=open(os.path.join(os.path.dirname(HERE),'src','people-cast.js'),encoding='utf8').read()
 m=re.search(r"E\('%s','[^']*','(\w)',(\d+),"%re.escape(key),s)
 return {'sex':m.group(1),'age':int(m.group(2))}
def gen(key,size='2K',force=False):
 import nano112
 out=os.path.join(HEAD,key+'_raw.png')
 if os.path.exists(out) and not force:return out
 f=head_files(key);src=os.path.join(HEAD,key+'_in.png')
 Image.open(f['head_color']).convert('RGB').save(src)
 r=nano112.make(out,PROMPT%who(entry(key)),size,'1:1',[src])
 os.remove(src)
 return r
def gray(x,n=1024,s=1.5):
 y=cv2.cvtColor(x,cv2.COLOR_BGR2GRAY);y=cv2.resize(y,(n,n),interpolation=cv2.INTER_AREA);return cv2.GaussianBlur(y,(0,0),s)
def register(o,g):
 """warp g onto o (both BGR 2048). returns warped, stats"""
 a,b=gray(o),gray(g)
 dis=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM);dis.setVariationalRefinementIterations(8)
 f=dis.calc(a,b,None);f=cv2.GaussianBlur(f,(0,0),10)
 mask=a>25;mag=np.hypot(f[...,0],f[...,1])
 F=cv2.resize(f,(2048,2048))*2;gx,gy=np.meshgrid(np.arange(2048),np.arange(2048))
 w=cv2.remap(g,(gx+F[...,0]).astype(np.float32),(gy+F[...,1]).astype(np.float32),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
 # numbers: edge correlation before and after (lower-res, band-pass)
 def bp(x):y=gray(x,512,1);return cv2.GaussianBlur(y,(0,0),2).astype(np.float32)-cv2.GaussianBlur(y,(0,0),8)
 m2=cv2.resize(mask.astype(np.uint8),(512,512))>0
 def ncc(x,y):x=bp(x)[m2];y=bp(y)[m2];return float(np.corrcoef(x,y)[0,1])
 return w,{'flow_mean':float(mag[mask].mean()),'flow_p95':float(np.percentile(mag[mask],95)),'ncc_before':ncc(o,g),'ncc_after':ncc(o,w)}
def lowpass(x,s):return cv2.GaussianBlur(x,(0,0),s)
def vary(col,ka=1.7,kl=1.35):
 """Skin light less even: boost mid-scale redness (a*) and lightness variation around the broad tone."""
 lab=cv2.cvtColor(np.clip(col,0,255).astype(np.float32)/255,cv2.COLOR_BGR2Lab)
 for c,k in((1,ka),(0,kl)):
  ch=lab[...,c];base=cv2.GaussianBlur(ch,(0,0),70);mid=cv2.GaussianBlur(ch,(0,0),10)-base
  lab[...,c]=ch+(k-1)*mid
 return cv2.cvtColor(lab,cv2.COLOR_Lab2BGR)*255
def bake(key,max_shift=24):
 f=head_files(key)
 o=cv2.cvtColor(np.asarray(Image.open(f['head_color']).convert('RGB')),cv2.COLOR_RGB2BGR)
 g=cv2.imread(os.path.join(HEAD,key+'_raw.png'))
 if g.shape[:2]!=(2048,2048):g=cv2.resize(g,(2048,2048),interpolation=cv2.INTER_AREA if g.shape[0]>2048 else cv2.INTER_CUBIC)
 w,st=register(o,g)
 ok=st['flow_mean']<max_shift and st['ncc_after']>st['ncc_before']*.98 and st['ncc_after']>.35
 st['ok']=bool(ok)
 of=o.astype(np.float32)+1;wf=w.astype(np.float32)+1
 # colour match: keep the generated detail and mid-scale variation, the broad tone follows the original (neck, body)
 ratio=lowpass(of,40)/np.maximum(lowpass(wf,40),1)
 ratio=np.clip(ratio,.7,1.4)**.85
 col=np.clip(wf*ratio-1,0,255)
 # parts that must stay original: black background, the mouth/eye island at the bottom-left (own geometry)
 bg=(o.max(2)<10)
 bgd=cv2.dilate(bg.astype(np.uint8),np.ones((5,5),np.uint8))>0
 col[bgd]=o[bgd]
 # island with eyeballs and mouth: bottom-left block of the layout
 nz=(o.max(2)>10).astype(np.uint8);nz=cv2.morphologyEx(nz,cv2.MORPH_CLOSE,np.ones((9,9),np.uint8))
 n,lab,stt,cen=cv2.connectedComponentsWithStats(nz);big=1+int(np.argmax(stt[1:,cv2.CC_STAT_AREA]))
 isl=np.zeros((2048,2048),bool)
 for i in range(1,n):
  if i!=big and cen[i][0]<760 and cen[i][1]>1200 and stt[i,cv2.CC_STAT_AREA]>400:isl|=lab==i
 isl=cv2.dilate(isl.astype(np.uint8),np.ones((9,9),np.uint8))>0
 col[isl]=o[isl]
 if not ok:col=o.astype(np.float32)
 col=vary(col)
 col=col.astype(np.float32)
 # eye sockets: soft ambient occlusion around the dark eye openings (the model baked none)
 dark=((o.max(2)<70)&~bgd&~isl).astype(np.uint8);dark[:400]=0;dark[1000:]=0
 dark=cv2.morphologyEx(dark,cv2.MORPH_OPEN,np.ones((9,9),np.uint8))
 occ=np.clip(cv2.GaussianBlur(dark.astype(np.float32),(0,0),28)*1.6,0,1)*(1-dark)
 col*=(1-.22*occ)[...,None]
 # the eyeball island: sclera is not white (shadowed, warm), iris and limbus darker; cornea gets its highlight from a low roughness
 eye=np.zeros((2048,2048),bool)
 eye[1730:2040,420:730]=True;eye&=(o.max(2)>10)
 ey=col.copy()
 hsv=cv2.cvtColor(np.clip(ey,0,255).astype(np.uint8),cv2.COLOR_BGR2HSV).astype(np.float32)
 white=((hsv[...,1]<70)&(hsv[...,2]>150)).astype(np.float32);white=cv2.GaussianBlur(white,(0,0),2)
 ys,xs=np.nonzero(eye);cx,cy=xs.mean(),ys.mean();r=np.hypot(xs-cx,ys-cy).max()
 yy,xx=np.mgrid[:2048,:2048];rr=np.hypot(xx-cx,yy-cy)/max(r,1)
 sh=(.80-.18*np.clip(rr*1.6-.35,0,1))[...,None]*np.array([.97,1.0,1.04],np.float32)  # BGR: slightly warm
 ey=ey*(1-white[...,None])+ey*sh*white[...,None]
 col[eye]=ey[eye]
 cv2.imwrite(os.path.join(HEAD,key+'_color.png'),np.clip(col,0,255).astype(np.uint8))
 # normal map: the artist normal (eyelids, lips, nose) at 1024 plus pore and strand detail from the photo version
 N0=np.asarray(Image.open(f['head_normal']).convert('RGB')).astype(np.float32)/127.5-1
 gr=cv2.cvtColor(np.clip(col,0,255).astype(np.uint8),cv2.COLOR_BGR2GRAY).astype(np.float32)/255
 h=cv2.GaussianBlur(gr,(0,0),.8)-cv2.GaussianBlur(gr,(0,0),3.5)
 gx=cv2.Sobel(h,cv2.CV_32F,1,0,ksize=3)/8;gy=cv2.Sobel(h,cv2.CV_32F,0,1,ksize=3)/8
 k=9.0;fine=np.stack([-gx*k,gy*k],-1)
 N=N0.copy();N[...,:2]+=fine;N[...,2]=np.sqrt(np.clip(1-(N[...,:2]**2).sum(-1),.05,1))
 N=cv2.resize(N,(1024,1024),interpolation=cv2.INTER_AREA);N/=np.linalg.norm(N,axis=-1,keepdims=True)
 cv2.imwrite(os.path.join(HEAD,key+'_normal.png'),cv2.cvtColor(((N*.5+.5)*255).clip(0,255).astype(np.uint8),cv2.COLOR_RGB2BGR))
 # roughness: oily T-zone from the artist specular map, hair and beard rougher, wet eyes and lips glossy
 sp=np.asarray(Image.open(f['head_specular']).convert('L')).astype(np.float32)
 face=sp[300:1100,500:1500];norm=sp/max(np.percentile(face,99.5),1)
 rough=np.clip(.66-.30*np.clip(norm,0,1.3),.34,.7)
 sat=cv2.cvtColor(np.clip(col,0,255).astype(np.uint8),cv2.COLOR_BGR2HSV)[...,1].astype(np.float32)/255
 rough=cv2.GaussianBlur(rough,(0,0),1.5)
 hsv=cv2.cvtColor(np.clip(col,0,255).astype(np.uint8),cv2.COLOR_BGR2HSV).astype(np.float32)
 skin=((hsv[...,0]<=22)|(hsv[...,0]>=172))&(hsv[...,1]>30)&(hsv[...,1]<190)&(hsv[...,2]>95)
 skin=cv2.GaussianBlur(skin.astype(np.float32),(0,0),4)
 yy_,xx_=np.mgrid[:2048,:2048];geo=((yy_<430)|(((xx_<560)|(xx_>1490))&(yy_<1000))).astype(np.float32);geo=cv2.GaussianBlur(geo,(0,0),6)
 skin=skin*(1-geo)
 rough=rough*skin+np.maximum(rough,.84)*(1-skin)   # hair and beard are matte, no plastic cap
 rough[isl]=.42
 rough[eye]=.10
 rough=cv2.resize(rough,(512,512),interpolation=cv2.INTER_AREA)
 cv2.imwrite(os.path.join(HEAD,key+'_rough.png'),(rough*255).astype(np.uint8))
 json.dump(st,open(os.path.join(HEAD,key+'_reg.json'),'w'))
 print(key,json.dumps({k:(round(v,3) if isinstance(v,float) else v) for k,v in st.items()}))
 return st
def bake_body(key,max_shift=14):
 """Clothes: keep layout, logos and colours of the original, add the photographed fibre, seam and wrinkle detail of the generated version."""
 f=head_files(key)
 o=cv2.cvtColor(np.asarray(Image.open(f['body_color']).convert('RGB')),cv2.COLOR_RGB2BGR)
 g=cv2.imread(os.path.join(HEAD,key+'_braw.png'))
 if g.shape[:2]!=(2048,2048):g=cv2.resize(g,(2048,2048),interpolation=cv2.INTER_AREA if g.shape[0]>2048 else cv2.INTER_CUBIC)
 w,st=register(o,g)
 ok=st['flow_mean']<max_shift and st['ncc_after']>st['ncc_before']*.98 and st['ncc_after']>.35
 st['ok']=bool(ok)
 of=o.astype(np.float32);wf=w.astype(np.float32)
 S=5
 hp=wf-lowpass(wf,S)
 # the detail must not carry a colour shift: keep only luminance detail plus a little chroma
 hl=hp.mean(2,keepdims=True);hp=hl+.35*(hp-hl)
 out=lowpass(of,1.0)+(hp*1.15 if ok else 0)
 bg=o.max(2)<8;bgd=cv2.dilate(bg.astype(np.uint8),np.ones((5,5),np.uint8))>0
 out[bgd]=of[bgd]
 out=np.clip(out,0,255)
 cv2.imwrite(os.path.join(HEAD,key+'_bcolor.png'),out.astype(np.uint8))
 # normal: artist normal at 512 plus folds and weave from the photo detail
 N0=np.asarray(Image.open(f['body_normal']).convert('RGB')).astype(np.float32)/127.5-1
 gr=cv2.cvtColor(out.astype(np.uint8),cv2.COLOR_BGR2GRAY).astype(np.float32)/255
 h=cv2.GaussianBlur(gr,(0,0),2.0)-cv2.GaussianBlur(gr,(0,0),9)
 gx=cv2.Sobel(h,cv2.CV_32F,1,0,ksize=3)/8;gy=cv2.Sobel(h,cv2.CV_32F,0,1,ksize=3)/8
 N=N0.copy();N[...,:2]+=np.stack([-gx,gy],-1)*14;N[...,2]=np.sqrt(np.clip(1-(N[...,:2]**2).sum(-1),.05,1))
 N=cv2.resize(N,(512,512),interpolation=cv2.INTER_AREA);N/=np.linalg.norm(N,axis=-1,keepdims=True)
 cv2.imwrite(os.path.join(HEAD,key+'_bnormal.png'),cv2.cvtColor(((N*.5+.5)*255).clip(0,255).astype(np.uint8),cv2.COLOR_RGB2BGR))
 # roughness: cloth dry and matte .75-.95, skin .6, leather and shoes (very dark, smooth) .55
 hsv=cv2.cvtColor(out.astype(np.uint8),cv2.COLOR_BGR2HSV).astype(np.float32)
 skin=((hsv[...,0]>=3)&(hsv[...,0]<=20)&(hsv[...,1]>40)&(hsv[...,1]<175)&(hsv[...,2]>110)).astype(np.float32)
 skin=cv2.GaussianBlur(skin,(0,0),3)
 lum=cv2.GaussianBlur(gr,(0,0),1.5)
 cloth=np.clip(.86-.18*(lum-.4)+cv2.GaussianBlur(h,(0,0),1)*1.5,.75,.95)
 rough=cloth*(1-skin)+.6*skin
 rough=cv2.resize(rough,(512,512),interpolation=cv2.INTER_AREA)
 cv2.imwrite(os.path.join(HEAD,key+'_brough.png'),(rough*255).astype(np.uint8))
 json.dump(st,open(os.path.join(HEAD,key+'_breg.json'),'w'))
 print(key,'body',json.dumps({k:(round(v,3) if isinstance(v,float) else v) for k,v in st.items()}))
 return st
if __name__=='__main__':
 cmd=sys.argv[1]
 for k in sys.argv[2:]:
  if cmd in('fetch',):head_files(k)
  if cmd in('gen','all'):gen(k)
  if cmd in('bake','all'):bake(k)
  if cmd=='bbake':bake_body(k)
