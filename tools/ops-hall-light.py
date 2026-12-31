import bpy,numpy as np,os,sys,time
src,dst=[os.path.abspath(p) for p in sys.argv[sys.argv.index('--')+1:][:2]] # Blender writes a relative path to the root of drive C
a=np.load(src).astype(np.float32);H,W=a.shape[:2]
im=bpy.data.images.new('l',W,H,alpha=False,float_buffer=True);im.colorspace_settings.name='Non-Color'
b=np.ones((H,W,4),np.float32);b[...,:3]=a;im.pixels.foreach_set(b.ravel());im.update()
sc=bpy.context.scene;sc.render.resolution_x=W;sc.render.resolution_y=H;sc.render.resolution_percentage=100
g=bpy.data.node_groups.new('c','CompositorNodeTree');sc.compositing_node_group=g;g.interface.new_socket('Image',in_out='OUTPUT',socket_type='NodeSocketColor')
n=g.nodes.new('CompositorNodeImage');n.image=im;d=g.nodes.new('CompositorNodeDenoise');o=g.nodes.new('NodeGroupOutput');print([s.name for s in d.inputs])
g.links.new(n.outputs[0],d.inputs['Image']);g.links.new(d.outputs[0],o.inputs[0])
sc.render.use_compositing=True;sc.render.engine='BLENDER_WORKBENCH'
if not sc.camera:c=bpy.data.objects.new('c',bpy.data.cameras.new('c'));sc.collection.objects.link(c);sc.camera=c
f=dst.replace('.npy','.exr');sc.render.image_settings.file_format='OPEN_EXR';sc.render.image_settings.color_depth='32';sc.render.filepath=f;sc.view_settings.view_transform='Raw' if 'Raw' in [x.identifier for x in sc.view_settings.bl_rna.properties['view_transform'].enum_items] else sc.view_settings.view_transform
t=time.time();bpy.ops.render.render(write_still=True);q=bpy.data.images.load(f);q.colorspace_settings.name='Non-Color';e=np.empty(W*H*4,np.float32);q.pixels.foreach_get(e);e=e.reshape(H,W,4)[...,:3]
print('time',time.time()-t,'mean',a.mean(),e.mean(),'max',a.max(),e.max());np.save(dst,e)
