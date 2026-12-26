"""Pictures of the charging models (Cycles on the CPU, few samples, denoised). Not part of the product, only the proof of quality.

  blender -b --python charge_render.py -- <look-rig.glb> <charge-station.glb> <charge-flap.glb> <charge_parts.json> <outdir> name1,name2,..  [--blend parts.blend]

The rig (look-rig.glb) is the background; the triangles of its fender that the page has to drop (charge_parts.json: fender_remove) get a material that lets everything through.
The plug is drawn at the poses of charge_parts.json (seated, in the holder, in the hand). With --blend the parts come from a Blender file with the richer materials instead of the glb files.
Material details that the glb does not carry (light, display, clear coat) are given here by name, as the page does."""
import bpy, bmesh, sys, os, math, json
import numpy as np
from mathutils import Vector as V, Matrix as M
argv = sys.argv[sys.argv.index('--')+1:]; RIG, STG, FLG, PJ, OUTD = argv[:5]; NAMES = argv[5].split(','); BLEND = argv[argv.index('--blend')+1] if '--blend' in argv else None
RES = (int(argv[argv.index('--res')+1]), int(argv[argv.index('--res')+2])) if '--res' in argv else (1760, 1100)
SAMPLES = int(argv[argv.index('--samples')+1]) if '--samples' in argv else 56
J = json.load(open(PJ, encoding='utf8'))
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
R = M.Rotation(-math.pi/2, 4, 'X')
def import_glb(path):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); new = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    for o in new: o.data.transform(R@o.matrix_world); o.matrix_world = M.Identity(4)
    return new
rig = {o.name: o for o in import_glb(RIG)}
for n in [n for n in rig if n.startswith(('low_', 'eye'))]: bpy.data.objects.remove(rig.pop(n))
PAINT = rig['car-paint']; pv = np.array([v.co[:] for v in PAINT.data.vertices]); pf = np.array([p.vertices[:] for p in PAINT.data.polygons]); T = pv[pf]; cen = T.mean(1); x0, x1, z0, z1 = J['fender_remove']['rect_xz']
sel = (T[:, :, 0].max(1) > x0) & (T[:, :, 0].min(1) < x1) & (T[:, :, 2].max(1) > z0) & (T[:, :, 2].min(1) < z1) & (cen[:, 1] > J['fender_remove']['centre_y_above'])
bpy.ops.object.select_all(action='DESELECT'); PAINT.select_set(True); bpy.context.view_layer.objects.active = PAINT
me_ = PAINT.data
for v_ in me_.vertices: v_.select = False
for e_ in me_.edges: e_.select = False
for p_ in me_.polygons: p_.select = False
for i in np.nonzero(sel)[0]:
    p_ = me_.polygons[int(i)]; p_.select = True
    for vi in p_.vertices: me_.vertices[vi].select = True
bpy.context.tool_settings.mesh_select_mode = (False, False, True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.delete(type='FACE'); bpy.ops.object.mode_set(mode='OBJECT')
print('RENDER removed', int(sel.sum()), 'triangles of car-paint')
if BLEND:
    with bpy.data.libraries.load(BLEND) as (src, dst): dst.objects = [n for n in src.objects]
    new = []
    for o in dst.objects:
        if o is not None and not o.name.startswith(('car-', 'door-', 'wheel-', 'column-', 'low_', 'glass', 'eye')): sc.collection.objects.link(o); new.append(o)
else:
    new = import_glb(STG)+import_glb(FLG)
    gone = [o for o in new if o.name.startswith('low_')]; new = [o for o in new if not o.name.startswith('low_')]
    for o in gone: bpy.data.objects.remove(o)
parts = {o.name: o for o in new}
HIDE = argv[argv.index('--hide')+1].split(',') if '--hide' in argv else []
for n, o in parts.items():
    if n.startswith(tuple(HIDE)): o.hide_render = True
if 'rig' in HIDE:
    for o in rig.values(): o.hide_render = True
# ---- materials by name
def setm(o, base=None, rough=None, metal=None, em=None, emk=None, coat=None):
    for m in o.data.materials:
        m.use_nodes = True; b = next(q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED')
        if base: b.inputs['Base Color'].default_value = (*base, 1)
        if rough is not None: b.inputs['Roughness'].default_value = rough
        if metal is not None: b.inputs['Metallic'].default_value = metal
        if em: b.inputs['Emission Color'].default_value = (*em, 1); b.inputs['Emission Strength'].default_value = emk
        if coat: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .03
STATE = dict(flap=0., ring=(1., 1., 1.), led=(.4, 1., .8), screen=None)
SCREEN = argv[argv.index('--screen')+1] if '--screen' in argv else os.path.join(os.path.dirname(PJ), 'screen.png')
def style():
    for n, o in parts.items():
        k = n.split('-')[1] if '-' in n else n; g = n.split('-')[0]
        if k == 'light': setm(o, em=STATE['ring'], emk=6.)
        if k == 'status_led': setm(o, em=STATE['led'], emk=8.)
        if k == 'glass': setm(o, rough=.10, metal=0.)
        if k == 'display' and STATE['screen'] and not o.get('screened'):
            o['screened'] = True; m = o.data.materials[0]; nt = m.node_tree; b = next(q for q in nt.nodes if q.type == 'BSDF_PRINCIPLED'); tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(STATE['screen']); nt.links.new(tx.outputs['Color'], b.inputs['Emission Color']); nt.links.new(tx.outputs['Color'], b.inputs['Base Color']); b.inputs['Emission Strength'].default_value = 1.1
        if k == 'display' and not STATE['screen']: setm(o, base=(.02, .04, .07), em=(.04, .12, .25), emk=1.)
for o_ in rig.values():
    pass
style()
# ---- flap angle: about the hinge axis of the json
def rot_about(o, p, d, ang):
    p, d = V(p), V(d).normalized(); Mx = M.Translation(p)@M.Rotation(ang, 4, d)@M.Translation(-p); o.matrix_world = Mx@o.matrix_world
def open_flap(deg):
    a = V(J['flap']['hinge']['axis_down']); p = J['flap']['hinge']['point']
    for n, o in parts.items():
        if n.startswith('flap-'): o.matrix_world = M.Identity(4); rot_about(o, p, a, math.radians(deg))
# ---- plug: parts in plug frame; poses from json
def place_plug(pose):
    Mx = M(pose['matrix4'])
    for n, o in parts.items():
        if n.startswith('plug-'): o.matrix_world = Mx
def hide_plug():
    for n, o in parts.items():
        if n.startswith('plug-'): o.hide_render = True
# ---- the hall
bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0)); fl = bpy.context.object; fm = bpy.data.materials.new('floor'); fm.use_nodes = True; fb = fm.node_tree.nodes['Principled BSDF']
fb.inputs['Base Color'].default_value = (.17, .175, .18, 1); fb.inputs['Roughness'].default_value = .36
nt = fm.node_tree; nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 90; nz.inputs['Detail'].default_value = 6; bm_ = nt.nodes.new('ShaderNodeBump'); bm_.inputs['Strength'].default_value = .04; nt.links.new(nz.outputs['Fac'], bm_.inputs['Height']); nt.links.new(bm_.outputs['Normal'], fb.inputs['Normal'])
fl.data.materials.append(fm)
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True; sc.cycles.denoising_input_passes = 'RGB'; sc.render.threads = 6; sc.cycles.max_bounces = 6
sc.render.resolution_x, sc.render.resolution_y = RES; sc.view_settings.view_transform = 'AgX'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.62, .67, .76, 1); bg.inputs[1].default_value = .55
def lamp(loc, tgt, e, size, col=(1, 1, 1)):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = size; l.color = col; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (V(tgt)-V(loc)).to_track_quat('-Z', 'Y').to_euler()
lamp((2.4, 3.6, 3.4), (1., .6, .7), 1100, 4., (1., .96, .9)); lamp((-.6, 3.0, 2.8), (.8, .5, .7), 520, 3.5, (.85, .92, 1.)); lamp((3.0, -.2, 3.0), (1., .8, .5), 420, 3.5)
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
def shot(name, eye, tgt, lens, res=None):
    cam.lens = lens; co.location = eye; co.rotation_euler = (V(tgt)-V(eye)).to_track_quat('-Z', 'Y').to_euler()
    if res: sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.filepath = os.path.join(OUTD, name+'.png'); bpy.ops.render.render(write_still=True)
    if res: sc.render.resolution_x, sc.render.resolution_y = RES
exec(compile(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'charge_shots.py'), encoding='utf8').read(), 'charge_shots.py', 'exec'))
