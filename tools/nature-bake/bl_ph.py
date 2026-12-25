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
SPEC=spec['assets']
def join(objs):
    for x in bpy.context.selected_objects:x.select_set(False)
    for o in objs:o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    if len(objs)>1:bpy.ops.object.join()
    return bpy.context.view_layer.objects.active
import bmesh
for a in SPEC:
    before=set(bpy.data.objects)
    d=os.path.join(ROOT,'dl',a['src'])
    bpy.ops.import_scene.gltf(filepath=os.path.join(d,a['src']+'_1k.gltf'))
    new=[o for o in bpy.data.objects if o not in before]
    keep=[o for o in new if o.type=='MESH' and o.name in a['objects']]
    for o in new:
        if o not in keep:bpy.data.objects.remove(o,do_unlink=True)
    for o in keep:
        for x in bpy.context.selected_objects:x.select_set(False)
        o.select_set(True);bpy.context.view_layer.objects.active=o;bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM');bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    for mat in {m for o in keep for m in o.data.materials}:
        tag=mat.name.replace('.','_');dp=tex_path(mat,'Base Color');npth=tex_path(mat,'Normal');ap=None
        if dp is None:continue
        sz=a.get('tex',512);base=small(dp,sz,'d_'+tag,ap)
        mat.use_nodes=True;nt=mat.node_tree;nt.nodes.clear()
        out=nt.nodes.new('ShaderNodeOutputMaterial');bsdf=nt.nodes.new('ShaderNodeBsdfPrincipled');nt.links.new(bsdf.outputs[0],out.inputs[0])
        im=bpy.data.images.load(base);tn=nt.nodes.new('ShaderNodeTexImage');tn.image=im;nt.links.new(tn.outputs['Color'],bsdf.inputs['Base Color'])
        if npth:
            nrm=small(npth,sz,'n_'+tag,None,True);ni=bpy.data.images.load(nrm);ni.colorspace_settings.name='Non-Color';nn=nt.nodes.new('ShaderNodeTexImage');nn.image=ni;nm=nt.nodes.new('ShaderNodeNormalMap');nt.links.new(nn.outputs['Color'],nm.inputs['Color']);nt.links.new(nm.outputs['Normal'],bsdf.inputs['Normal'])
        bsdf.inputs['Roughness'].default_value=a.get('rough',.6);bsdf.inputs['Metallic'].default_value=a.get('metal',0.0)
        mat.name=a['kind']+'_'+tag
    o=join(keep)
    bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5);bm.to_mesh(o.data);bm.free()
    if a.get('flat'):
        bpy.ops.transform.rotate(value=1.5708,orient_axis='X');bpy.ops.object.transform_apply(location=False,rotation=True,scale=False)
    me=o.data;import numpy as np
    vs=np.array([v.co[:] for v in me.vertices]);mn=vs.min(0);mx=vs.max(0)
    sc=a['fit']/(mx[2]-mn[2]) if a.get('fit') else 1.0
    off=np.array([(mn[0]+mx[0])/2,(mn[1]+mx[1])/2,mn[2]])
    for v in me.vertices:v.co=((v.co[0]-off[0])*sc,(v.co[1]-off[1])*sc,(v.co[2]-off[2])*sc)
    # PH front is -Y in Blender; our front is +Y (glTF -Z): turn half a circle
    for v in me.vertices:v.co=(-v.co[0],-v.co[1],v.co[2])
    if a.get('turn'):
        for v in me.vertices:v.co=(-v.co[1],v.co[0],v.co[2])
    me.update()
    kind=a['kind'];tgt=a['lod']
    if a.get('stack'):
        # an arrangement of copies, decimated first
        for k in range(4):
            if tris(o)<=a['unit']*1.1:break
            m=o.modifiers.new('d','DECIMATE');m.ratio=max(.02,a['unit']/tris(o));m.use_collapse_triangulate=True;bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier='d')
        parts=[]
        for (x,y,z) in a['stack']:
            c=o.copy();c.data=o.data;bpy.context.collection.objects.link(c);c.location=(x,y,z);parts.append(c)
        bpy.data.objects.remove(o,do_unlink=True)
        o=join(parts);bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    n0=tris(o)
    for li,target in enumerate(tgt):
        c=o.copy();c.data=o.data.copy();bpy.context.collection.objects.link(c);c.name='%s__%d'%(kind,li)
        for k in range(4):
            if tris(c)<=target*1.1:break
            m=c.modifiers.new('d','DECIMATE');m.ratio=max(.01,target/tris(c));m.use_collapse_triangulate=True;bpy.context.view_layer.objects.active=c;bpy.ops.object.modifier_apply(modifier='d')
        for p in c.data.polygons:p.use_smooth=True
        produced.append((c.name,n0,tris(c),tuple(round(x,2) for x in c.dimensions)))
    bpy.data.objects.remove(o,do_unlink=True)
for o in bpy.context.scene.objects:o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT,'pub',spec['out']),export_format='GLB',export_image_format='AUTO',export_apply=True,export_cameras=False,export_lights=False)
for p in produced:print('PROD',*p)
