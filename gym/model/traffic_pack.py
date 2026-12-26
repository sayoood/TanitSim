"""Hall 4: packs cars of TaniWorld (cyclists, motorcycles and people: people_pack.py) for the street around the robots, each in a coarse version (seen by all robots at once) and a fine one (eye camera).

  blender -b --python traffic_pack.py -- <public folder> <public/look-traffic.bin>

Coarse: one closed skin over the whole car (voxels of 35 mm), thinned to about 1300 triangles; every triangle takes the material of the nearest part of the original.
Fine: the original parts, thinned out per material. Blender's thinning tore the bodies apart, so traffic_fine.py replaces this version; only the coarse one is used. Axes: x forward, y left, z up, metres; length and width are brought to the size that the traffic uses.
File: length of the head (uint32), head (JSON), then per mesh positions (int16 / 2048 m), normals (int8), material (uint8), padded to 4 bytes, triangles (uint16)."""
import bpy, bmesh, sys, os, json, struct, math, array
from mathutils import Matrix as M, Vector as V
from mathutils.bvhtree import BVHTree
SRC, OUT = sys.argv[sys.argv.index('--')+1:][:2]
CLASS = ['paint', 'glass', 'trim', 'chrome', 'rubber', 'rim', 'lamp_front', 'lamp_rear', 'skin', 'cloth']; ALIAS = dict(interior='trim')
LIST = [(k, 'car-'+k+'.glb', 4.6, 1.86, None) for k in ('astra', 'bmw3', 'eclass', 'e63wagon', 'model3', 'fabia', 'eqe', 'rs6')]+[('van', 'car-sprinter.glb', 5.92, 2., 2.66), ('coach', 'car-coach.glb', 11.8, 2.52, 3.55)]
TURN = ('coach',)      # stored with its front to the back: until 0.116 the coach drove backwards
head, blob = [], bytearray()
def put(name, o, cls):
    global blob
    me = o.data; me.calc_loop_triangles(); P, N, C, I, key = [], [], [], [], {}
    for t in me.loop_triangles:
        c = cls(t)
        for li, vi in zip(t.loops, t.vertices):
            n = me.corner_normals[li].vector; q = (vi, c, round(n.x*8), round(n.y*8), round(n.z*8)); i = key.get(q)
            if i is None: i = key[q] = len(C); v = me.vertices[vi].co; P += [max(-32767, min(32767, round(a*2048))) for a in v]; N += [round(a*127) for a in n]; C.append(c)
            I.append(i)
    assert len(C) < 65536, (name, len(C)); at = len(blob); b = array.array('h', P).tobytes()+array.array('b', N).tobytes()+bytes(C); b += b'\0'*(-len(b) % 4)+array.array('H', I).tobytes(); b += b'\0'*(-len(b) % 4); blob += b; head.append(dict(name=name, vertices=len(C), triangles=len(I)//3, at=at)); print('PACK', name, len(C), len(I)//3)
for name, file, L, W, H in LIST:
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, file)); S = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in S:
        o.parent, w = None, o.matrix_world.copy(); o.modifiers.clear(); o.data = o.data.copy(); o.data.transform(M(((0, 1, 0, 0), (-1, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))@w); o.matrix_world = M()
    co = [v.co for o in S for v in o.data.vertices]; lo = [min(c[i] for c in co) for i in range(3)]; hi = [max(c[i] for c in co) for i in range(3)]; k = [L/(hi[0]-lo[0]), W/(hi[1]-lo[1]) if W else L/(hi[0]-lo[0]), H/(hi[2]-lo[2]) if H else 1.]
    T = M.Diagonal((*k, 1))@M.Translation((-(lo[0]+hi[0])/2, -(lo[1]+hi[1])/2, -lo[2])); T = M.Rotation(math.pi, 4, 'Z')@T if name in TURN else T; [o.data.transform(T) for o in S]; print('PACK size', name, [round(b-a, 2) for a, b in zip(lo, hi)], 'scale', [round(x, 2) for x in k])
    def cl(m, z=0): n = (m.name.split('.')[0] if m else 'cloth'); n = ALIAS.get(n, n); n = dict(lamp_front='lamp_rear', lamp_rear='lamp_front').get(n, n) if name in TURN else n; return CLASS.index(n) if n in CLASS else CLASS.index('skin' if name == 'bike' and z > 1.45 else 'cloth')
    by = {}
    for o in S:
        o.data.validate(); bm = bmesh.new(); bm.from_mesh(o.data)
        for m in range(max(1, len(o.data.materials))):
            c = cl(o.data.materials[m] if o.data.materials else None); b2 = bm.copy(); bmesh.ops.delete(b2, geom=[f for f in b2.faces if f.material_index != m], context='FACES')
            if b2.faces: me = bpy.data.meshes.new('p'); b2.to_mesh(me); q = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(q); by.setdefault(c, []).append(q)
            b2.free()
        bm.free(); bpy.data.objects.remove(o)
    J = {}
    for c, Q in by.items():
        bpy.ops.object.select_all(action='DESELECT'); [q.select_set(True) for q in Q]; bpy.context.view_layer.objects.active = Q[0]
        if len(Q) > 1: bpy.ops.object.join()
        o = J[c] = bpy.context.view_layer.objects.active; b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=.0008); b.to_mesh(o.data); b.free()
    trees = {c: BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()) for c, o in J.items()}
    # coarse skin
    bpy.ops.object.select_all(action='DESELECT'); dup = []
    for o in J.values(): q = o.copy(); q.data = o.data.copy(); q.data.materials.clear(); bpy.context.scene.collection.objects.link(q); q.select_set(True); dup.append(q)
    bpy.context.view_layer.objects.active = dup[0]; bpy.ops.object.join() if len(dup) > 1 else None; o = bpy.context.view_layer.objects.active; r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = .022 if name == 'bike' else .035*max(1, L/6); bpy.ops.object.modifier_apply(modifier='r')
    b = bmesh.new(); b.from_mesh(o.data); b.faces.ensure_lookup_table(); seen, parts = set(), []      # inner surfaces of the skin are not visible: only the largest shell stays
    for f in b.faces:
        if f.index in seen: continue
        st, comp = [f], []; seen.add(f.index)
        while st:
            x = st.pop(); comp.append(x)
            for e in x.edges:
                for g in e.link_faces:
                    if g.index not in seen: seen.add(g.index); st.append(g)
        parts.append(comp)
    big = max(len(p) for p in parts); bmesh.ops.delete(b, geom=[f for p in parts if len(p) < big*.008 for f in p], context='FACES'); b.to_mesh(o.data); n = len(b.faces)*2; b.free()
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, (1500 if name == 'bike' else 1300)/n); bpy.ops.object.modifier_apply(modifier='d'); o.data.shade_smooth(); o.data.set_sharp_from_angle(angle=math.radians(42)); X = o.data.vertices
    def near(t):
        c = (X[t.vertices[0]].co+X[t.vertices[1]].co+X[t.vertices[2]].co)/3; best = (9, 0)
        for k_, tr in trees.items():
            q = tr.find_nearest(c, .3)
            if q[0] is not None: best = min(best, (q[3]+(.012 if CLASS[k_] in ('trim', 'chrome') else 0), k_))
        return best[1]
    put(name+'-lo', o, near); bpy.data.objects.remove(o)
h = json.dumps(dict(classes=CLASS, meshes=head), separators=(',', ':')).encode(); h += b' '*(-len(h) % 4); open(OUT, 'wb').write(struct.pack('<I', len(h))+h+bytes(blob)); print('PACK file', round((len(h)+len(blob))/1e6, 2), 'MB')
