import sys
from PIL import Image,ImageDraw
f,out,view=sys.argv[1:4]
im=Image.open(f).convert('RGB');d=ImageDraw.Draw(im);W,H=im.size;pp=500
# side: u=(y)*pp+W/2 ; v=H/2-(z-.6)*pp ; top: u=(y)*pp+W/2, v=H/2-(x)*pp? (top view: right=+X? up=+Y)
for i in range(-20,21):
  v=i/10.
  if view=='s':
    u=W/2+v*pp
    d.line([(u,0),(u,H)],fill=(255,0,0) if i%5==0 else (255,170,170),width=1)
    if i%2==0:d.text((u+2,2),'y%.1f'%v,fill=(200,0,0))
    zz=v
    vv=H/2-(zz-.6)*pp
    d.line([(0,vv),(W,vv)],fill=(0,0,255) if i%5==0 else (170,170,255),width=1)
    if i%2==0:d.text((2,vv+2),'z%.1f'%zz,fill=(0,0,200))
  elif view=='t':
    u=W/2+v*pp
    d.line([(u,0),(u,H)],fill=(255,0,0) if i%5==0 else (255,170,170))
    if i%2==0:d.text((u+2,2),'x%.1f'%v,fill=(200,0,0))
    vv=H/2-v*pp
    d.line([(0,vv),(W,vv)],fill=(0,0,255) if i%5==0 else (170,170,255))
    if i%2==0:d.text((2,vv+2),'y%.1f'%v,fill=(0,0,200))
  else:
    u=W/2-v*pp
    d.line([(u,0),(u,H)],fill=(255,0,0) if i%5==0 else (255,170,170))
    if i%2==0:d.text((u+2,2),'x%.1f'%v,fill=(200,0,0))
    vv=H/2-(v-.6)*pp
    d.line([(0,vv),(W,vv)],fill=(0,0,255) if i%5==0 else (170,170,255))
    if i%2==0:d.text((2,vv+2),'z%.1f'%v,fill=(0,0,200))
im.save(out,quality=88)
