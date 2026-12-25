"""Quick look: robot in its rest posture in the driver place (Blender, Cycles).  blender -b -P view-place.py -- g1.json gym-g1.glb gym-place.glb out.png [az el dist x y z] ..."""
import bpy, json, sys, math, numpy as np, struct
from mathutils import Matrix, Vector
A = sys.argv[sys.argv.index('--')+1:]; bpy.ops.wm.read_factory_settings(use_empty=True); G = json.load(open(A[0])); S = bpy.context.scene
def load(p, keep):
    b = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=p); o = [x for x in bpy.data.objects if x not in b]
    for x in o:
        if keep and x.name.split('.')[0] not in keep: bpy.data.objects.remove(x)
    return [x for x in bpy.data.objects if x not in b]
YUP = Matrix.Rotation(math.radians(-90), 4, 'X')
pose = np.load(A[1].replace('.glb', '-pose.npy')) if False else None
P = load(A[2], None)
for o in P: o.matrix_world = YUP @ o.matrix_world
w = [o for o in P if o.name == 'wheel'][0]; c = Vector(G['wheel']['center']); w.matrix_world = Matrix.Translation(c) @ Matrix.Rotation(G['wheel']['tilt'], 4, 'Y') @ w.matrix_world
for n, y in zip(('throttle', 'brake'), G['pedalY']): o = [o for o in P if o.name == n][0]; o.matrix_world = Matrix.Translation((G['pivot'][0], y, G['pivot'][2])) @ o.matrix_world
R = load(A[1], ['lod0']); o = R[0]; me = o.data; pz = json.load(open(A[0].replace('g1.json', 'pose.json'))); b = np.zeros(len(me.vertices), np.float32); me.attributes['_BODY'].data.foreach_get('value', b); v = np.zeros(len(me.vertices)*3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); v = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)   # importer turned y up
v = v@np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]]) if False else np.stack([v[:, 0], -(-v[:, 1]), v[:, 2]], 1); out = np.zeros_like(v)
for k in range(int(b.max())+1): m = b.round() == k; T = np.array(pz['R'][k]).reshape(3, 3); out[m] = v[m]@T.T+np.array(pz['p'][k])
me.vertices.foreach_set('co', out.ravel().astype(np.float32)); me.update(); o.matrix_world = Matrix()
if 'custom_normal' in me.attributes: me.attributes.remove(me.attributes['custom_normal'])
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.shade_smooth_by_angle(angle=.6)
bpy.ops.mesh.primitive_plane_add(size=20); f = bpy.context.object; m = bpy.data.materials.new('f'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.45, .46, .47, 1); f.data.materials.append(m)
S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs[0].default_value = (.8, .85, .9, 1); S.world.node_tree.nodes['Background'].inputs[1].default_value = .5
for x, y in ((-1.5, -2), (1.5, 2), (2, -2)): bpy.ops.object.light_add(type='AREA', location=(x, y, 3)); l = bpy.context.object; l.data.energy = 120; l.data.size = 1.5; l.rotation_euler = (Vector((.4, 0, .5))-l.location).to_track_quat('-Z', 'Y').to_euler()
S.render.engine = 'CYCLES'; S.cycles.samples = 40; S.cycles.use_denoising = True; S.render.resolution_x = 960; S.render.resolution_y = 720; S.view_settings.view_transform = 'AgX'
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.collection.objects.link(cam); S.camera = cam; cam.data.lens = 40
q = [float(x) for x in A[4:]]
for i in range(len(q)//6): az, el, d, x, y, z = q[6*i:6*i+6]; az, el = math.radians(az), math.radians(el); t = Vector((x, y, z)); cam.location = t+Vector((math.cos(az)*math.cos(el), math.sin(az)*math.cos(el), math.sin(el)))*d; cam.rotation_euler = (t-cam.location).to_track_quat('-Z', 'Y').to_euler(); S.render.filepath = A[3].replace('.png', f'-{i}.png'); bpy.ops.render.render(write_still=True)
