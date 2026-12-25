import sys,os
from PIL import Image
D='dl/fir_tree_01/textures/fir_tree_01_'
def save(im,p,q=84):im.convert('RGB').save(p,quality=q,optimize=True);print(p,os.path.getsize(p)//1024,'KB',im.size)
for t in ('trunk_a','trunk_b'):
    save(Image.open(D+t+'_diff_1k.jpg').resize((512,512),Image.LANCZOS),'pub/nat-%s-c.jpg'%t)
    save(Image.open(D+t+'_nor_gl_1k.jpg').resize((512,512),Image.LANCZOS),'pub/nat-%s-n.jpg'%t,82)
b=Image.open(D+'bark_diff_1k.jpg');n=Image.open(D+'bark_nor_gl_1k.jpg')
save(b.crop((0,922,1024,1024)).resize((512,64),Image.LANCZOS),'pub/nat-bark-c.jpg')
save(n.crop((0,922,1024,1024)).resize((512,64),Image.LANCZOS),'pub/nat-bark-n.jpg',82)
T='dl/tree_small_02/textures/tree_small_02_'
save(Image.open(T+'diff_1k.jpg').resize((512,512),Image.LANCZOS),'pub/nat-ts_trunk-c.jpg')
save(Image.open(T+'nor_gl_1k.jpg').resize((512,512),Image.LANCZOS),'pub/nat-ts_trunk-n.jpg',82)
save(Image.open(T+'branch_diff_1k.jpg').resize((512,512),Image.LANCZOS),'pub/nat-ts_branch-c.jpg')
save(Image.open(T+'branch_nor_gl_1k.jpg').resize((512,512),Image.LANCZOS),'pub/nat-ts_branch-n.jpg',82)
