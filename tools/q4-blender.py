"""Convert the real-time hierarchy to an editable, packed Blender scene."""
from pathlib import Path
import math, json, bpy
from mathutils import Vector, Matrix
from math import radians
root=Path(__file__).resolve().parents[1]
src=root/"evidence/TaniWorld-Q4-53.glb"
target=src.with_suffix(".blend")
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(src),merge_vertices=False)
sc=bpy.context.scene
sc.name="Q4 with A6 cabin    /    TaniWorld"
sc.unit_settings.system="METRIC"
sc.render.resolution_x=1600
sc.render.resolution_y=900
sc.render.resolution_percentage=100
sc.world=bpy.data.worlds.new("Overcast studio")
sc.world.color=(.24,.26,.30)
grain=bpy.data.images.load(str(root/"public/a6-grain.png"))
grain.colorspace_settings.name="Non-Color"
grain.pack()
trim=[]
for mat in list(bpy.data.materials):
    tree=mat.node_tree
    if tree is None: continue
    bs=next((x for x in tree.nodes if x.type=="BSDF_PRINCIPLED"),None)
    if not bs or not bs.inputs["Roughness"].is_linked: continue
    base=next((x for x in tree.nodes if x.type=="TEX_IMAGE" and x.image and x.image.size[0]==grain.size[0]),None)
    if not base: continue
    base.label="Tumbled leather"
    tex=tree.nodes.new("ShaderNodeTexImage")
    tex.location=(-690,-800)
    tex.image=grain
    if base.inputs[0].is_linked: tree.links.new(base.inputs[0].links[0].from_socket,tex.inputs[0])
    bump=tree.nodes.new("ShaderNodeBump")
    bump.location=(-250,-790)
    bump.inputs["Distance"].default_value=.00039
    tree.links.new(tex.outputs["Color"],bump.inputs["Height"])
    tree.links.new(bump.outputs["Normal"],bs.inputs["Normal"])
    mat.name="Nappa  •  "+str(len(trim)+1)
    trim.append(mat.name)
def camera(title,position,angle,look=None,yaw=0,pitch=0):
    data=bpy.data.cameras.new(title)
    obj=bpy.data.objects.new(title,data)
    sc.collection.objects.link(obj)
    data.sensor_fit='VERTICAL'
    data.lens=.5*data.sensor_height/math.tan(.5*radians(angle))
    data.clip_start=.018
    obj.location=position
    if look:
        obj.rotation_euler=(Vector(look)-obj.location).to_track_quat('-Z','Y').to_euler()
    else:
        obj.rotation_euler=(Matrix.Rotation(radians(-yaw),3,'Z') @ Matrix.Rotation(radians(90+pitch),3,'X')).to_euler()
    return obj
for name,x,y,z,yaw,pitch,angle in [('Road',-.361,1.198,.011,0,-11,53),('Cockpit',-.30763,1.00561,-.19,1,-16.23146,59.28126),('Passenger',-.265,1.11931,-.14655,4.83454,-14.57837,44.32286)]:
    camera(name,(x*.928,.033+z*.947,.085+y*.98-.016),angle,yaw=yaw,pitch=pitch)
sc.camera=camera("Exterior",(4.8,6.1,2.1),29,(0,0,.78))
for pos,power,size in [((2,2,4.6),400,4.2),((-3,-3,3),220,3.8),((.3,1,6),130,2.5)]:
    lamp=bpy.data.lights.new("Softbox","AREA")
    lamp.energy=power
    lamp.size=size
    obj=bpy.data.objects.new(lamp.name,lamp)
    sc.collection.objects.link(obj)
    obj.location=pos
    obj.rotation_euler=(Vector((0,0,.65))-obj.location).to_track_quat('-Z','Y').to_euler()
bpy.context.view_layer.update()
objs=[o for o in sc.objects if o.type=="MESH"]
dims=[(o.matrix_world@Vector(v)) for o in objs for v in o.bound_box]
print("meshes",len(objs), "Nappa",len(trim))
assert len(trim)==4 and len(objs)==89
assert sum('knuckle' in o.name.lower() for o in sc.objects)==4
assert any('Steering wheel' in o.name.replace('_',' ') for o in sc.objects)
bpy.ops.object.select_all(action="DESELECT")
bpy.context.preferences.filepaths.save_version=0
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(target),compress=True)
bpy.ops.wm.open_mainfile(filepath=str(target))
sc=bpy.context.scene
result=dict(meshes=sum(o.type=="MESH" for o in sc.objects),cameras=[o.name for o in sc.objects if o.type=="CAMERA"],images=sum(1 for im in bpy.data.images if im.packed_file),leather=trim)
assert result["meshes"]==89 and result["images"]>=1 and len(result["cameras"])==4
print(result)
(root/"evidence/q4-53-blender.json").write_text(json.dumps(result,indent=2))
