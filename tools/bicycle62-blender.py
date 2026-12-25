"""Open the exported simulator mesh in Blender and render a material inspection."""
from pathlib import Path
import bpy, json
from mathutils import Vector
root=Path(__file__).resolve().parents[1]/'evidence'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(root/'TaniWorld-Share62.glb'),merge_vertices=False)
sc=bpy.context.scene
sc.name='TaniWorld | TW-B sharing cycle'
sc.unit_settings.system='METRIC'
def audit():
    meshes={obj.name:len(obj.data.polygons) for obj in sc.objects if obj.type=='MESH' and obj.name in {'bike','seat','lock'}}
    assert meshes=={'bike':4844,'seat':302,'lock':684},meshes
    return meshes
stats=audit()
sc.world=bpy.data.worlds.new('Studio sky')
sc.world.color=(.43,.5,.56)
def aim(o,p):
    o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler()
for point,power,size in [((1,-3,4),310,3.8),((-2,2,2.4),225,2.8),((3,1,1.8),108,2.0)]:
    bpy.ops.object.light_add(type='AREA',location=point)
    light=bpy.context.object
    light.data.energy=power
    light.data.shape='DISK'
    light.data.size=size
    aim(light,(0,0,.43))
bpy.ops.mesh.primitive_plane_add(size=70,location=(0,0,-.0002))
floor=bpy.context.object
floor.name='Studio floor'
material=bpy.data.materials.new('Warm grey')
material.diffuse_color=(.25,.25,.24,1)
floor.data.materials.append(material)
bpy.ops.object.camera_add(location=(-1.63,-3.85,1.54))
sc.camera=bpy.context.object
sc.camera.data.lens=73
aim(sc.camera,(0,0,.53))
sc.render.engine='CYCLES'
sc.cycles.device='CPU'
sc.cycles.samples=10
sc.cycles.use_denoising=True
sc.render.resolution_x=1400
sc.render.resolution_y=920
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'
sc.render.filepath='//Share62.png'
sc.render.threads_mode='FIXED'
sc.render.threads=6
for o in bpy.context.selected_objects:o.select_set(False)
bpy.data.objects['bike'].select_set(True)
bpy.context.view_layer.objects.active=bpy.data.objects['bike']
file=str(root/'TaniWorld-Share62.blend')
bpy.ops.wm.save_as_mainfile(filepath=file)
bpy.ops.wm.open_mainfile(filepath=file)
sc=bpy.context.scene
assert audit()==stats
sc.render.filepath=str(root/'Share62.png')
bpy.ops.render.render(write_still=True)
(root/'bicycle62-blender.json').write_text(json.dumps({'blender':bpy.app.version_string,'reopened':True,'triangles':stats},indent=2))
