# Packs photo-scanned surfaces into strips for the texture arrays of the
# second world. Colour is stored relative to its mean, so the shader sets the
# albedo. Usage: python -I pack-surfaces.py <folder with downloads> <public>
import sys,os
import numpy as np
from PIL import Image
src,out=sys.argv[1:3];S=1024
sets={
 'site-ground':['asphalt_04','concrete_floor_worn_001','concrete_pavement','square_concrete_pavers','cobblestone_floor_08','gravel_floor_02','forest_ground_04','brown_mud_02','sand_03','rock_ground','leafy_grass','asphalt_track','stony_dirt_path','granite_tile_03','sparse_grass','brick_pavement_02'],
 'site-walls':['red_brick','red_brick_03','factory_brick','white_plaster_02','sandstone_blocks_05','concrete_wall_008','clay_roof_tiles_02','roof_slates_03','wood_planks_grey','rectangular_facade_tiles']
}
lin=lambda a:np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
srgb=lambda a:np.where(a<=.0031308,a*12.92,1.055*np.clip(a,0,1)**(1/2.4)-.055)
read=lambda n,k:np.asarray(Image.open(os.path.join(src,f'{n}-{k}.jpg')).convert('RGB').resize((S,S),Image.LANCZOS),np.float32)/255
for name,layers in sets.items():
    c,n,h=[],[],[]
    for a in layers:
        x=lin(read(a,'diff'));m=x.mean((0,1));L=(m*[.2126,.7152,.0722]).sum()
        # Keep the hue pattern, remove the mean brightness. 0.2 linear = mean.
        x=x/L*.2;c.append(np.uint8(np.clip(srgb(x),0,1)*255+.5))
        nor,ro,di,ao=read(a,'nor'),read(a,'rough'),read(a,'disp')[...,0],read(a,'ao')[...,0]
        lo,hi=np.percentile(di,[1,99]);di=np.clip((di-lo)/max(hi-lo,.02),0,1)
        n.append(np.uint8(np.dstack([nor[...,0],nor[...,1],ro[...,0]])*255+.5));h.append(np.uint8(np.dstack([di,ao,di])*255+.5))
        print(name,a,'mean',m.round(3),'rough',round(float(ro.mean()),2))
    for k,v,q in (('c',c,84),('n',n,86),('h',h,78)):
        p=os.path.join(out,f'{name}-{k}.jpg');Image.fromarray(np.concatenate(v)).save(p,quality=q,subsampling=0 if k=='n' else 2);print(p,os.path.getsize(p)//1024,'KB')
