"""TanitRLGym hall 5: pictures of the cab with Blender (Cycles). Used to check the shape, for the paper and as a drawing for the picture generator.

  blender -b --factory-startup -P gym/tools/truck-view.py -- --rig truck.npz [--robot robot.npz] --view front|side|inside|mirror|back --out x.png [--w 1600 --h 900 --samples 48] [--clay]"""
import argparse, sys, numpy as np, bpy
ap = argparse.ArgumentParser()
for k, v in dict(rig=None, robot=None, view='front', out='x.png', w=1600, h=900, samples=48, paint='c9ccce', threads=2).items(): ap.add_argument('--'+k, default=v, type=type(v) if v is not None else str)
ap.add_argument('--clay', action='store_true'); ap.add_argument('--fast', action='store_true', help='graphics card instead of ray tracing, to check the shape'); O = ap.parse_args(sys.argv[sys.argv.index('--')+1:])
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
D = np.load(O.rig); lam, W, MID, LIFT, RW, ax, az, LO = D['info/dims']; lin = lambda h: tuple((int(h[i:i+2], 16)/255)**2.2 for i in (0, 2, 4))+(1,)
#            colour, roughness, metal, coat, glow
LOOK = dict(paint=(O.paint, .35, .5, 1, 0), black=('0b0c0d', .3, 0, 0, 0), plastic=('1d1f22', .6, 0, 0, 0), soft=('26282b', .75, 0, 0, 0), lining=('9a9790', .95, 0, 0, 0), rubber=('0a0a0b', .85, 0, 0, 0), gap=('020202', 1, 0, 0, 0), chrome=('c9cdd0', .15, 1, 0, 0), alu=('a9adb1', .36, 1, 0, 0), steel=('3a3d41', .5, .6, 0, 0), carpet=('15171a', .95, 0, 0, 0), leather=('2b2420', .5, 0, 0, 0), fabric=('3f4347', .9, 0, 0, 0), stitch=('d08a3c', .7, 0, 0, 0), belt=('101113', .7, 0, 0, 0), red=('b01010', .4, 0, 0, 0), white=('e8e8e8', .5, 0, 0, 0), letter=('d5d9dc', .2, 1, 0, 0), logo=('8af4d8', .2, 1, 0, 0), piano=('050608', .08, 0, 0, 0), marks=('cfd4d6', .5, 0, 0, .6), amber=('ff8a10', .3, 0, 0, 1.5), drl=('f4f8ff', .3, 0, 0, 12), lens=('c8d2da', .05, .75, 0, 0), cut=('28f0a8', .5, 0, 0, 6), rimskin=('2c2e31', .6, 0, 0, 0), skin=('303236', .55, 0, 0, 0), marker=('12705d', .5, 0, 0, 0), mirror=('f2f5f6', .02, 1, 0, 0), centre=('0b2b2a', .2, 0, 0, 1.2), cluster=('0b2b2a', .2, 0, 0, 1.2), visor=('0b1210', .1, 0, 0, 0), shell=('cfd1d2', .3, .1, .5, 0), dark=('15171a', .45, .1, 0, 0), glass=('050607', .05, 0, 1, 0), silver=('b8bcc0', .35, 1, 0, 0), accent=('17b890', .4, 0, 0, 1))
def material(n, clear=False):
    k = n+('*' if clear else '')
    if k in bpy.data.materials: return bpy.data.materials[k]
    c, r, m, coat, e = LOOK.get(n, ('808080', .6, 0, 0, 0)); M = bpy.data.materials.new(k); M.use_nodes = True; b = M.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = lin(c); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = m; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .03
    if e: b.inputs['Emission Color'].default_value = lin(c); b.inputs['Emission Strength'].default_value = e
    if clear or n == 'visor':
        t = M.node_tree; mix = t.nodes.new('ShaderNodeMixShader'); tr = t.nodes.new('ShaderNodeBsdfTransparent'); gl = t.nodes.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = .01; tr.inputs['Color'].default_value = (.82, .87, .85, 1) if clear else (.12, .13, .13, 1); fr = t.nodes.new('ShaderNodeFresnel'); fr.inputs['IOR'].default_value = 1.45; t.links.new(fr.outputs[0], mix.inputs[0]); t.links.new(tr.outputs[0], mix.inputs[1]); t.links.new(gl.outputs[0], mix.inputs[2]); t.links.new(mix.outputs[0], t.nodes['Material Output'].inputs[0])
    return M
def add(name, V, F, mat, N=None):
    m = bpy.data.meshes.new(name); m.from_pydata(V.tolist(), [], F.tolist()); m.polygons.foreach_set('use_smooth', [True]*len(m.polygons)); m.update()
    if N is not None: m.normals_split_custom_set_from_vertices((N/np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)).tolist())
    m.materials.append(mat); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o
def rot(a, k): c, s = np.cos(a), np.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]] if k == 'y' else [[c, -s, 0], [s, c, 0], [0, 0, 1]])
tilt, cen = np.radians(14+21*lam), np.array([.345-.06*lam, 0, .7881-.02*lam]); sc = (.135+.0255*lam)/.1605
def place(g, v, n):
    if g in ('wheel', 'column'): R = rot(tilt, 'y'); return (v*[1, sc, sc])@R.T+cen, n@R.T
    if g.startswith('mir'): return v+D['info/'+g], n
    return v, n
names = sorted({k.split('/')[0] for k in D.files if '/' in k and not k.startswith('info')}); wheels = []
if 'tyre-rubber' not in names: pass
for k in names:
    g, m = k.split('-'); v, n, f = D[k+'/v'].astype(float), D[k+'/n'].astype(float), D[k+'/f']
    if g == 'tyre':
        for s in (1, -1): R = rot(s*np.pi/2, 'z'); add(k+str(s), (v*RW)@R.T+[ax, MID+s*(W-.17), az], f, material(m), n@R.T)
        continue
    v, n = place(g, v, n); add(k, v, f, material('soft' if O.clay else m, g == 'glass' and not O.clay), n)
if O.robot:
    B = np.load(O.robot)
    for k in sorted({x.split('/')[0] for x in B.files if x.endswith('/f')}): add(k, B[k+'/v'].astype(float), B[k+'/f'], material(k.split('-')[1]))
S = bpy.context.scene
fl = add('floor', np.array([[-14, -14, -LIFT], [14, -14, -LIFT], [14, 14, -LIFT], [-14, 14, -LIFT]], float), np.array([[0, 1, 2], [0, 2, 3]]), material('floor')); fm = bpy.data.materials['floor'].node_tree.nodes['Principled BSDF']; fm.inputs['Base Color'].default_value = (.30, .30, .295, 1); fm.inputs['Roughness'].default_value = .28
def lamp(p, size, power, to=(0, -.4, .4)):
    l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = size; l.energy = power; o = bpy.data.objects.new('l', l); S.collection.objects.link(o); o.location = p; import mathutils; o.rotation_euler = (mathutils.Vector(to)-mathutils.Vector(p)).to_track_quat('-Z', 'Y').to_euler()
for x in (-2.5, 0, 2.5): lamp((x, -.4, 4.2), (.25, 7), 170, (x, -.4, 0))
lamp((4.5, 4.5, 2.6), (3, 3), 260); lamp((-3, 4, 3), (2, 2), 90); wo = bpy.data.worlds.new('w'); S.world = wo; wo.use_nodes = True; wo.node_tree.nodes['Background'].inputs[0].default_value = (.55, .60, .66, 1); wo.node_tree.nodes['Background'].inputs[1].default_value = .55
g = -LIFT; H = 1.5+LIFT; VIEWS = dict(front=((5.2, 3.7, g+1.75), (.15, MID+.10, g+H*.47), 36), side=((.35, 6.2, g+1.45), (.15, 0, g+H*.48), 34), back=((-3.2, 2.7, g+2.3), (.2, MID+.05, g+H*.52), 38), inside=((-.50, .28, 1.22), (.62, -.34, .70), 78), eye=((-.035, 0, 1.0), (.47, .12, .84), 88), mirror=((-.035, 0, 1.0), (.47, .62, .86), 40), low=((2.6, 1.9, g+.55), (.55, MID+.2, g+.75), 36), right=((3.4, -4.6, g+1.7), (.1, MID, g+H*.48), 34), detail=((2.4, 1.6, .75), (.55, .2, .72), 34), wheel=((-.18, .30, 1.10), (.32, 0, .75), 40))
if O.fast: S.render.engine = 'BLENDER_EEVEE'; S.eevee.taa_render_samples = O.samples; S.eevee.use_raytracing = True
else:
    import addon_utils; addon_utils.enable('cycles'); S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = O.samples; S.cycles.use_denoising = True; S.cycles.max_bounces = 8; S.cycles.transparent_max_bounces = 16
S.render.threads_mode = 'FIXED'; S.render.threads = O.threads; S.render.resolution_x, S.render.resolution_y = O.w, O.h; S.view_settings.view_transform = 'AgX'; S.render.image_settings.file_format = 'PNG';
import mathutils
for name in O.view.split(','):          # several views: x.png becomes x-front.png and so on
    p, t, fov = VIEWS[name]; cd = bpy.data.cameras.new('c'); cd.angle = np.radians(fov); cd.clip_start = .01; co = bpy.data.objects.new('c', cd); S.collection.objects.link(co); co.location = p; co.rotation_euler = (mathutils.Vector(t)-mathutils.Vector(p)).to_track_quat('-Z', 'Y').to_euler(); S.camera = co
    S.render.filepath = O.out if ',' not in O.view else O.out.replace('.png', f'-{name}.png'); bpy.ops.render.render(write_still=True); print('picture', S.render.filepath)
