# blender --background --python bl_plants.py -- spec.json
import bpy,sys,os,json,math
import numpy as np
spec=json.load(open(sys.argv[sys.argv.index('--')+1]))
ROOT=os.path.abspath('.');TMP=os.path.abspath('tmp')
bpy.ops.wm.read_factory_settings(use_empty=True)
def tris(o):return sum(len(p.vertices)-2 for p in o.data.polygons)
def tex_path(mat,socket):
    if not mat or not mat.use_nodes:return None
    for n in mat.node_tree.nodes:
        if n.type=='BSDF_PRINCIPLED':
            l=n.inputs[socket].links
            if not l:return None
            src=l[0].from_node
            if src.type=='NORMAL_MAP' and src.inputs['Color'].links:src=src.inputs['Color'].links[0].from_node
            if src.type=='TEX_IMAGE' and src.image:return bpy.path.abspath(src.image.filepath)
    return None
def small(path,size,name,alpha_path=None,jpg=False):
    img=bpy.data.images.load(path);img.colorspace_settings.name='sRGB' if not jpg else img.colorspace_settings.name
    w,h=img.size;px=np.empty(w*h*4,np.float32);img.pixels.foreach_get(px)
    if alpha_path:
        a=bpy.data.images.load(alpha_path);ap=np.empty(a.size[0]*a.size[1]*4,np.float32);a.pixels.foreach_get(ap);px.reshape(-1,4)[:,3]=ap.reshape(-1,4)[:,0];bpy.data.images.remove(a)
    img.pixels.foreach_set(px);img.scale(size,size)
    out=os.path.join(TMP,name+('.png' if alpha_path else '.jpg'))
    img.filepath_raw=out;img.file_format='PNG' if alpha_path else 'JPEG'
    s=bpy.context.scene.render.image_settings;s.file_format=img.file_format;s.quality=82
    img.save_render(out) if False else img.save()
    return out
produced=[]
for a in spec['assets']:
    before=set(bpy.data.objects)
    d=os.path.join(ROOT,'dl',a['src'])
    bpy.ops.import_scene.gltf(filepath=os.path.join(d,a['src']+'_1k.gltf'))
    new=[o for o in bpy.data.objects if o not in before]
    keep=[o for o in new if o.type=='MESH' and o.name in a['objects']]
    for o in new:
        if o not in keep:bpy.data.objects.remove(o,do_unlink=True)
    # material images, small
    for mat in {m for o in keep for m in o.data.materials}:
        tag=mat.name.replace('.','_')
        dp=tex_path(mat,'Base Color');npth=tex_path(mat,'Normal')
        ap=None
        if a.get('alpha'):
            cand=os.path.join(d,'textures',a['src']+'_alpha_1k.jpg')
            if os.path.exists(cand):ap=cand
        if dp is None:continue
        sz=a.get('tex',512)
        base=small(dp,sz,'d_'+tag,ap)
        mat.use_nodes=True;nt=mat.node_tree;nt.nodes.clear()
        out=nt.nodes.new('ShaderNodeOutputMaterial');bsdf=nt.nodes.new('ShaderNodeBsdfPrincipled');nt.links.new(bsdf.outputs[0],out.inputs[0])
        im=bpy.data.images.load(base);im.alpha_mode='STRAIGHT';tn=nt.nodes.new('ShaderNodeTexImage');tn.image=im;nt.links.new(tn.outputs['Color'],bsdf.inputs['Base Color'])
        if ap:nt.links.new(tn.outputs['Alpha'],bsdf.inputs['Alpha']);mat.blend_method='CLIP' if hasattr(mat,'blend_method') else None
        if npth and a.get('normal',True):
            nrm=small(npth,a.get('ntex',sz),'n_'+tag,None,True)
            ni=bpy.data.images.load(nrm);ni.colorspace_settings.name='Non-Color';nn=nt.nodes.new('ShaderNodeTexImage');nn.image=ni;nm=nt.nodes.new('ShaderNodeNormalMap');nt.links.new(nn.outputs['Color'],nm.inputs['Color']);nt.links.new(nm.outputs['Normal'],bsdf.inputs['Normal'])
        bsdf.inputs['Roughness'].default_value=a.get('rough',.85);bsdf.inputs['Metallic'].default_value=0
        mat.name=a['kind']+'_'+tag
    for o in keep:
        bpy.context.view_layer.objects.active=o
        for x in bpy.context.selected_objects:x.select_set(False)
        o.select_set(True)
        bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
        bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
        me=o.data;vs=np.array([v.co[:] for v in me.vertices]);mn=vs.min(0);mx=vs.max(0)
        # Blender z is up, ground at min z, centre in xy
        off=np.array([(mn[0]+mx[0])/2,(mn[1]+mx[1])/2,mn[2]])
        for v in me.vertices:v.co=(v.co[0]-off[0],v.co[1]-off[1],v.co[2]-off[2])
        import bmesh
        bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5);bm.to_mesh(o.data);bm.free()
        base=o.name
        n0=tris(o)
        variants=[]
        for li,target in enumerate(a['lod']):
            c=o.copy();c.data=o.data.copy();bpy.context.collection.objects.link(c)
            c.name='%s__%s__%d'%(a['kind'],base.replace('_LOD0',''),li)
            for k in range(4):
                if tris(c)<=target*1.1:break
                m=c.modifiers.new('d','DECIMATE');m.ratio=max(.01,target/tris(c));m.use_collapse_triangulate=True
                bpy.context.view_layer.objects.active=c
                bpy.ops.object.modifier_apply(modifier='d')
            produced.append((c.name,n0,tris(c)))
        bpy.data.objects.remove(o,do_unlink=True)
for o in bpy.context.scene.objects:o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT,'pub',spec['out']),export_format='GLB',export_image_format='AUTO',export_apply=True,export_cameras=False,export_lights=False)
for p in produced:print('PROD',*p)
