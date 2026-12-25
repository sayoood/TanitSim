"""Run via Blender in background mode. Input files are downloaded by acquire-props.ps1."""
from pathlib import Path
import bpy
import sys
import math
from mathutils import Vector

root=Path(__file__).resolve().parents[1]
src=root/'references'/'props'
# Target after welding. Preserve UV seams and retain alpha-cutout maps.
spec={
 'concrete_road_barrier_02':('barrier',1650,None),
 'fire_hydrant':('hydrant',3300,lambda n: 'aged' not in n),
 'painted_wooden_bench':('bench',1200,None),
 'shrub_03':('hedge',870,lambda n: n.endswith('01') or n.endswith('a_LOD0')),
 'grass_medium_01':('grass',250,lambda n:'small_a_LOD0' in n),
 'power_box_01':('cabinet',1800,None),
 'modular_chainlink_fence':('fence',1350,lambda n:n=='modular_chainlink_fence'),
 'modular_electricity_poles':('power',4800,lambda n:n.startswith('preset_01')),
 'street_lamp_02':('lamp',1500,None),
 'rock_07':('rock',500,None),
 'planter_box_02':('planter',750,None)
}
for key,(name,budget,selector) in spec.items():
    if '--' in sys.argv and name not in sys.argv[sys.argv.index('--')+1:]:continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(src/key/(key+'.gltf')))
    objs=[o for o in bpy.context.scene.objects if o.type=='MESH']
    keep=[o for o in objs if selector is None or selector(o.name)]
    if not keep:
        print('PICK FIRST',key,[o.name for o in objs[:5]])
        keep=objs[:1]
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active=keep[0]
    for o in keep:
        o.select_set(True)
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    if len(keep)>1:bpy.ops.object.join()
    obj=keep[0]
    obj.name=name
    if len(obj.data.polygons)>budget:
        dec=obj.modifiers.new(name='Target',type='DECIMATE')
        dec.ratio=budget/len(obj.data.polygons)
        dec.use_collapse_triangulate=True
        bpy.ops.object.modifier_apply(modifier=dec.name)
    locs=[v.co.copy() for v in obj.data.vertices]
    low=Vector([min(p[k] for p in locs) for k in range(3)])
    high=Vector([max(p[k] for p in locs) for k in range(3)])
    offset=Vector([(low.x+high.x)/2,(low.y+high.y)/2,low.z])
    for v in obj.data.vertices:v.co-=offset
    # Keep one texture per material to contain residency and texture bandwidth.
    for slot in obj.material_slots:
        m=slot.material
        if not m or not m.use_nodes:continue
        for node in list(m.node_tree.nodes):
            if node.type=='TEX_IMAGE' and node.image and not any(s in node.image.name.lower() for s in ('diff','basecolor','albedo','col_','opacity','alpha')):
                m.node_tree.nodes.remove(node)
        for node in m.node_tree.nodes:
            if node.type=='BSDF_PRINCIPLED':
                for channel in ['Metallic','Roughness','Normal']:
                    inp=node.inputs[channel]
                    for link in list(inp.links):m.node_tree.links.remove(link)
                node.inputs['Metallic'].default_value=.21 if name in ('cabinet','lamp','hydrant') else 0
                node.inputs['Roughness'].default_value=.74
    path=root/'public'/('prop_'+name+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_yup=True,export_image_format='AUTO',export_jpeg_quality=84,export_cameras=False,export_lights=False)
    print('PACKED',name,tuple(round(v,3) for v in (high-low)),len(obj.data.polygons),path.stat().st_size)

