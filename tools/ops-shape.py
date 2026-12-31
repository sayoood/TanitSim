"""Shapes for the models of the operation center. Own work, no downloaded model. Used inside Blender by ops-bot.py, ops-taxi.py, ops-hall.py.
Body: a closed skin given by curves over the height. A point of the skin has two numbers: u (metres along the outline from the middle of the front, left is plus) and z (height).
So windows, doors, lamps and lines are patches of the same skin and always fit."""
import bpy, bmesh, math, numpy as np
from mathutils import Matrix, Vector
A = np.array
def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)
    for m in list(bpy.data.materials): bpy.data.materials.remove(m)
def material(name, color, rough=.5, metal=0., emit=None, power=1., alpha=1., coat=0., trans=0.):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    c = [((v+.055)/1.055)**2.4 if v > .04045 else v/12.92 for v in (int(color[i:i+2], 16)/255 for i in (1, 3, 5))]
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if coat: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .08
    if trans: b.inputs['Transmission Weight'].default_value = trans
    if alpha < 1: b.inputs['Alpha'].default_value = alpha; m.surface_render_method = 'BLENDED'
    if emit:
        e = [((v+.055)/1.055)**2.4 if v > .04045 else v/12.92 for v in (int(emit[i:i+2], 16)/255 for i in (1, 3, 5))]
        b.inputs['Emission Color'].default_value = (*e, 1); b.inputs['Emission Strength'].default_value = power
    return m
def obj(name, V, F, mat, smooth=35, parent=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(map(int, f)) for f in F]); me.validate(); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(bpy.data.materials[mat] if isinstance(mat, str) else mat)
    if smooth: smoothed(o, smooth)
    if parent: o.parent = parent
    return o
def smoothed(o, angle=35):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle), keep_sharp_edges=True)
def apply(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    return o
def flip(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o
def join(name, objs, parent=None):
    objs = [o for o in objs if o]; bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = objs[0]; o.name = name; o.data.name = name
    if parent: o.parent = parent
    return o
def empty(name, at=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(o); o.location = at; o.empty_display_size = .05
    if parent: o.parent = parent
    return o
def rbox(name, size, at, mat, r=.01, seg=3, rot=None, smooth=35):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, verts=bm.verts, vec=size); r = min(r, min(size)*.49)
    if r > 0: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=r, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
    if rot is not None: bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=rot if isinstance(rot, Matrix) else Matrix.Rotation(rot[1], 3, rot[0]))
    bmesh.ops.translate(bm, verts=bm.verts, vec=at); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(bpy.data.materials[mat]); smoothed(o, smooth); return o
def lathe(name, profile, mat, n=48, axis='y', at=(0, 0, 0), smooth=35, arc=None):
    """profile: list of (radius, position along the axis)"""
    p = A(profile, float); full = arc is None; t = np.linspace(0, 2*np.pi, n, endpoint=False) if full else np.linspace(arc[0], arc[1], n); m = len(p); V = []
    for a in t:
        for r, h in p: V.append({'y': (r*np.cos(a), h, r*np.sin(a)), 'x': (h, r*np.cos(a), r*np.sin(a)), 'z': (r*np.cos(a), r*np.sin(a), h)}[axis])
    F = [(i*m+j, i*m+j+1, ((i+1) % n)*m+j+1, ((i+1) % n)*m+j) for i in range(n if full else n-1) for j in range(m-1)]
    o = obj(name, A(V)+A(at), F, mat, 0); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); smoothed(o, smooth); return o
def tube(name, path, r, mat, n=12, smooth=60, caps=True):
    P = A(path, float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; up = A([0, 0, 1.]) if abs(T[0][2]) < .9 else A([1., 0, 0]); V = []; nrm = np.cross(T[0], up); nrm /= np.linalg.norm(nrm)
    r = np.broadcast_to(r, len(P))
    for i, (p, t) in enumerate(zip(P, T)):
        nrm = nrm-t*(nrm@t); nrm /= np.linalg.norm(nrm); b = np.cross(t, nrm)
        for k in range(n): a = 2*np.pi*k/n; V.append(p+r[i]*(np.cos(a)*nrm+np.sin(a)*b))
    F = [(i*n+k, i*n+(k+1) % n, (i+1)*n+(k+1) % n, (i+1)*n+k) for i in range(len(P)-1) for k in range(n)]
    if caps: F += [tuple(range(n))[::-1], tuple((len(P)-1)*n+k for k in range(n))]
    return flip(obj(name, V, F, mat, smooth))
def bend(points, r=.05, n=6):
    """corner points to a path with round corners"""
    P = [A(p, float) for p in points]; out = [P[0]]
    for a, b, c in zip(P, P[1:], P[2:]):
        d1, d2 = a-b, c-b; l1, l2 = np.linalg.norm(d1), np.linalg.norm(d2); k = min(r, l1*.49, l2*.49); s, e = b+d1/l1*k, b+d2/l2*k
        for t in np.linspace(0, 1, n): out.append((1-t)**2*s+2*t*(1-t)*b+t*t*e)
    return out+[P[-1]]
def prism(name, poly, axis, lo, hi, mat, bevel=0., seg=2, smooth=35):
    """flat outline [(a, b), ...] pulled along x, y or z"""
    n = len(poly); f = {'x': lambda a, b, h: (h, a, b), 'y': lambda a, b, h: (a, h, b), 'z': lambda a, b, h: (a, b, h)}[axis]; V = [f(a, b, lo) for a, b in poly]+[f(a, b, hi) for a, b in poly]
    F = [tuple(range(n)), tuple(range(2*n-1, n-1, -1))]+[(i, (i+1) % n, (i+1) % n+n, i+n) for i in range(n)]; o = flip(obj(name, V, F, mat, 0))
    if bevel: m = o.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(40); apply(o)
    smoothed(o, smooth); return o
def cut(o, tools, keep=False):
    for t in tools:
        m = o.modifiers.new('c', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.solver = 'EXACT'; m.object = t; apply(o)
        if not keep: bpy.data.objects.remove(t)
    return o
def text(name, s, size, at, rot, mat, deep=.001, align='CENTER'):
    c = bpy.data.curves.new(name, 'FONT'); c.body = s; c.size = size; c.extrude = deep; c.align_x = align; c.align_y = 'CENTER'; c.resolution_u = 3; o = bpy.data.objects.new(name, c); bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); me.materials.clear(); me.materials.append(bpy.data.materials[mat])
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); M = rot if isinstance(rot, Matrix) else Matrix(rot); me.transform(Matrix.Translation(at) @ M.to_4x4()); return o
class Body:
    """front(z), rear(z): half lengths; side(z): half width; power(z): 2 is an ellipse, more is more like a box"""
    def __init__(s, front, rear, side, power, n=720):
        s.f, s.r, s.b, s.p, s.n = front, rear, side, power, n; s.memo = {}
    def loop(s, z):
        k = round(float(z), 5)
        if k not in s.memo:
            t = np.linspace(-np.pi, np.pi, s.n*2+1); q = s.p(z); c, d = np.cos(t), np.sin(t); e = 2/q
            x = np.sign(c)*np.abs(c)**e*np.where(c > 0, s.f(z), s.r(z)); y = np.sign(d)*np.abs(d)**e*s.b(z); L = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(y)))]); mid = np.interp(0, t, L); s.memo[k] = (x, y, L-mid)
        return s.memo[k]
    def half(s, z): return s.loop(z)[2][-1]
    def at(s, u, z, off=0.):
        u = np.atleast_1d(np.asarray(u, float)); x, y, L = s.loop(z); T = L[-1]-L[0]; w = (u-L[0]) % T+L[0]; px, py = np.interp(w, L, x), np.interp(w, L, y)
        if np.any(off):
            e = .004; ax, ay = np.interp((w+e-L[0]) % T+L[0], L, x), np.interp((w+e-L[0]) % T+L[0], L, y); bx, by = np.interp((w-e-L[0]) % T+L[0], L, x), np.interp((w-e-L[0]) % T+L[0], L, y); t1 = np.stack([ax-bx, ay-by, 0*ax], -1)
            f = (w-L[0])/T; x2, y2, L2 = s.loop(z+.004); x1, y1, L1 = s.loop(z-.004); q2, q1 = f*(L2[-1]-L2[0])+L2[0], f*(L1[-1]-L1[0])+L1[0]
            t2 = np.stack([np.interp(q2, L2, x2)-np.interp(q1, L1, x1), np.interp(q2, L2, y2)-np.interp(q1, L1, y1), 0*px+.008], -1); n = np.cross(t1, t2); n /= np.linalg.norm(n, axis=1)[:, None]; return np.stack([px, py, 0*px+z], -1)+n*np.asarray(off).reshape(-1, 1)
        return np.stack([px, py, 0*px+z], -1)
    def x_to_u(s, x, z, left=True):
        X, Y, L = s.loop(z); m = (Y >= 0) if left else (Y <= 0); i = np.argsort(X[m]); return float(np.interp(x, X[m][i], L[m][i]))
    def patch(s, name, rows, left, right, mat, nu=24, off=0., thick=0., smooth=40):
        """rows: heights; left(z), right(z): limits in u (left > right). thick: pulled inwards"""
        V, F = [], []; m = nu+1
        for z in rows:
            P = s.at(np.linspace(right(z), left(z), m), z, off); V += list(P)
        for i in range(len(rows)-1):
            for j in range(nu): F.append((i*m+j, i*m+j+1, (i+1)*m+j+1, (i+1)*m+j))
        k = len(V)
        if thick:
            for z in rows: V += list(s.at(np.linspace(right(z), left(z), m), z, off-thick))
            F += [tuple(q+k for q in f[::-1]) for f in F]; e = len(rows)-1
            for j in range(nu): F += [(j+1, j, k+j, k+j+1), (e*m+j, e*m+j+1, k+e*m+j+1, k+e*m+j)]
            for i in range(e): F += [(i*m, (i+1)*m, k+(i+1)*m, k+i*m), ((i+1)*m+nu, i*m+nu, k+i*m+nu, k+(i+1)*m+nu)]
        o = obj(name, V, F, mat, 0); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free(); smoothed(o, smooth); return o
    def ring(s, name, rows, mat, nu=160, off=0., cap=None, floor=None, smooth=40, thick=0.):
        """closed skin all around; cap/floor: list of (scale, z) rows that close it"""
        V, F = [], []; al = [(1, z, off) for z in rows]
        for z, o in [(z, o) for _, z, o in al]:
            h = s.half(z); V += list(s.at(np.linspace(-h, h, nu, endpoint=False), z, o))
        base = lambda z0: s.at(np.linspace(-s.half(z0), s.half(z0), nu, endpoint=False), z0, off)
        def close(rows_, z0, order):
            P = base(z0); c = P.mean(0); start = len(V)//nu
            for k, z in rows_: V.extend([(c[0]+(p[0]-c[0])*k, p[1]*k, z) for p in P])
            return start
        n = len(rows)
        for i in range(n-1):
            for j in range(nu): F.append((i*nu+j, i*nu+(j+1) % nu, (i+1)*nu+(j+1) % nu, (i+1)*nu+j))
        for rows_, z0, up in ((cap, rows[-1], True), (floor, rows[0], False)):
            if not rows_: continue
            st = close(rows_, z0, up); prev = (n-1) if up else 0
            for q in range(len(rows_)):
                for j in range(nu): a, b, c_, d = prev*nu+j, prev*nu+(j+1) % nu, (st+q)*nu+(j+1) % nu, (st+q)*nu+j; F.append((a, b, c_, d) if up else (d, c_, b, a))
                prev = st+q
            F.append(tuple(prev*nu+j for j in (range(nu) if up else range(nu-1, -1, -1))))
        o = obj(name, V, F, mat, 0)
        if thick: m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = thick; m.offset = -1; apply(o)
        smoothed(o, smooth); return o
def rounded(lo, hi, w, r, n=7):
    """rows and half width for a patch with round corners: heights lo..hi, half width w, radius r"""
    t = np.linspace(0, np.pi/2, n); z = np.concatenate([lo+r-r*np.cos(t), [(lo+hi)/2], hi-r+r*np.sin(t)]); z = np.unique(np.round(z, 6))
    def half(q): d = max(0, lo+r-q, q-(hi-r)); return w-r+math.sqrt(max(0, r*r-d*d))
    return z, half
def export(path, roots=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in bpy.data.objects: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_tangents=False, export_animations=False, export_extras=True)
def count(): return sum(len(p.vertices)-2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons)
def bake_ao(size=1024, samples=48, distance=.25, skip=(), image='ao', per=None):
    """One occlusion picture for the whole model. All parts share one atlas (uv map 'ao')."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; img = bpy.data.images.new(image, size, size, alpha=False); img.colorspace_settings.name = 'Non-Color'
    objs = [o for o in bpy.data.objects if o.type == 'MESH' and not any(k in o.name for k in skip)]; bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True); u = o.data.uv_layers.get('ao') or o.data.uv_layers.new(name='ao'); u.active = True; u.active_render = True
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.0025, area_weight=.2, correct_aspect=False, scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.002, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
    mats = {m for o in objs for m in o.data.materials}
    for m in mats: n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; n.name = 'AO'; m.node_tree.nodes.active = n
    sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.light_settings.distance = distance; sc.render.bake.margin = 4; bpy.ops.object.bake(type='AO', margin=4)
    # glTF reads the occlusion from a group with this name
    g = bpy.data.node_groups.get('glTF Material Output') or bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    if not g.interface.items_tree: g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    for m in mats:
        t = m.node_tree; k = t.nodes.new('ShaderNodeGroup'); k.node_tree = g; sep = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(t.nodes['AO'].outputs['Color'], sep.inputs[0]); t.links.new(sep.outputs[0], k.inputs[0])
    return img
def studio(path, eye, look, lens=55, size=(1400, 900), samples=96, floor=True, bg=.75, ev=0.):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = size; sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = ev; sc.render.film_transparent = False
    w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (bg, bg*1.02, bg*1.05, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55; made = []
    if floor:
        m = material('studio', '#c9ccd0', .35); me = bpy.data.meshes.new('fl'); s = 30; me.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)]); o = bpy.data.objects.new('fl', me); me.materials.append(m); sc.collection.objects.link(o); made.append(o)
    c = bpy.data.cameras.new('cam'); c.lens = lens; o = bpy.data.objects.new('cam', c); sc.collection.objects.link(o); d = Vector(look)-Vector(eye); o.location = eye; o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); sc.camera = o; made.append(o); size_ = d.length
    for at, e, s in (((-.6, 1.1, 1.4), 60, .9), ((1.2, -.9, 1.1), 30, .6), ((.2, 0, 2.), 40, 1.4)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = e*size_**2*.55; l.size = s*size_; q = bpy.data.objects.new('l', l); sc.collection.objects.link(q); q.location = Vector(look)+Vector(at)*size_; q.rotation_euler = (Vector(look)-q.location).to_track_quat('-Z', 'Y').to_euler(); made.append(q)
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)
    for o in made: bpy.data.objects.remove(o)
