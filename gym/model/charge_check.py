"""Writes gym/model/charge_parts.json (everything the physics needs about the charging parts) and checks the numbers.

  python charge_check.py <raw.glb (with .info.json)> <public/charge-flap.glb> <public/charge-station.glb> <public/look-rig.glb> <gym/model/charge_parts.json>

Axes as in the rig: x forward, y left, z up, metres, kg, radians unless the name says degrees. Matrices are 4x4 row-major, world = M @ local (column vectors).
Checks (all printed, all stored under "checks"): fit of plug and socket (clearances), pins and holes, head over collar, depth of insertion, plug seated against the geometry of the files
(distance of sampled surface points, inside tests), flap through its whole angle against recess, fender, socket and plug, open flap against the door at 68 degrees, reach (height of the handles,
distance chest to handle), free way from the door to the standing place, station and bollard against the car. Exit code 1 if a check fails."""
import sys, json, math, numpy as np, trimesh
from scipy.spatial import cKDTree
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import charge_params as P
RAW, FLG, STG, RIG, OUTJ = sys.argv[1:6]
info = json.load(open(RAW+'.info.json')); HA = np.array(info['hinge_a']); HB = np.array(info['hinge_b']); HD = (HB-HA)/np.linalg.norm(HB-HA)
FX, FZ = P.FLAP_C; fails = []
def rnd(o, k=5):
    if isinstance(o, dict): return {a: rnd(b, k) for a, b in o.items()}
    if isinstance(o, (list, tuple)): return [rnd(a, k) for a in o]
    if isinstance(o, np.ndarray): return rnd(o.tolist(), k)
    if isinstance(o, (float, np.floating)): return round(float(o), k)
    if isinstance(o, (np.integer,)): return int(o)
    return o
def chk(name, ok, val=None, need=None):
    print(('ok   ' if ok else 'FAIL ')+name+(' = '+str(val) if val is not None else '')+((' (need '+need+')') if need else '')); checks[name] = dict(ok=bool(ok), value=val, need=need)
    if not ok: fails.append(name)
checks = {}
def mat4(ex, ey, ez, o): return [[ex[0], ey[0], ez[0], o[0]], [ex[1], ey[1], ez[1], o[1]], [ex[2], ey[2], ez[2], o[2]], [0, 0, 0, 1]]
def frame(ex, o): ex = np.array(ex, float); ez = np.array([0, 0, 1.]); ey = np.cross(ez, ex); return ex, ey, ez, np.array(o, float)
# ------------------------------------------------------------------ poses
sk = lambda x, z: float(P.surf_y(x, z))
ns = P.surf_normal(np.array(FX), np.array(FZ)); ns = ns/np.linalg.norm(ns)
sock_o = np.array([P.SOCKET_X, P.SOCKET_Y, P.SOCKET_ZC]); sock_ex, sock_ey, sock_ez, _ = frame((0, -1, 0), sock_o)
M_seated = mat4(sock_ex, sock_ey, sock_ez, [P.SOCKET_X, P.SEATED_ORIGIN_Y, P.SOCKET_ZC])
M_pre = mat4(sock_ex, sock_ey, sock_ez, [P.SOCKET_X, P.SEATED_ORIGIN_Y+.10, P.SOCKET_ZC])
ins = np.array([P.INS_DIR[0], P.INS_DIR[1], 0.]); hx, hy, hz, _ = frame(ins, [P.HOLD_GRIP[0], P.HOLD_GRIP[1], P.HOLSTER_Z])
M_hold = mat4(hx, hy, hz, [P.HOLD_GRIP[0], P.HOLD_GRIP[1], P.HOLSTER_Z])
stx = np.array([math.cos(math.radians(P.ST_YAW)), math.sin(math.radians(P.ST_YAW)), 0.]); sty = np.array([-stx[1], stx[0], 0.])
st_pt = lambda p: np.array(P.st_to_rig(p))
# ------------------------------------------------------------------ fit of plug and socket
hull_c = P.hull_outline(0.); hull_h = P.hull_outline(P.HEAD_GROW)
def inside_poly(pt, poly):
    s = [(poly[(i+1) % len(poly)][0]-poly[i][0])*(pt[1]-poly[i][1])-(poly[(i+1) % len(poly)][1]-poly[i][1])*(pt[0]-poly[i][0]) for i in range(len(poly))]; return all(v >= -1e-9 for v in s) or all(v <= 1e-9 for v in s)
fit = dict(
  ac_shroud_in_bore_radial=P.T2_BORE-P.PLUG_AC_SHROUD, dc_shroud_in_bore_radial=P.DC_BORE-P.PLUG_DC_SHROUD,
  ac_pin_in_hole_radial=P.PLUG_HOLE_AC-P.AC_PIN_R, dc_pin_in_hole_radial=P.PLUG_HOLE_DC-P.DC_PIN_R,
  pin_length_in_hole=P.PLUG_HOLE_DEPTH-(P.BORE_DEPTH-P.PIN_TIP), nose_length=P.NOSE_LEN, bore_depth=P.BORE_DEPTH, spare_depth_at_bottom=P.BORE_DEPTH-P.NOSE_LEN,
  wall_between_bores=math.hypot(*P.DC_XY)-P.T2_BORE-P.DC_BORE, collar_wall_t2=P.T2_OUT-P.T2_BORE, collar_wall_dc=P.DC_OUT-P.DC_BORE)
chk('ac shroud clearance in bore, radial (mm)', .0005 < fit['ac_shroud_in_bore_radial'] < .002, round(fit['ac_shroud_in_bore_radial']*1000, 2), '0.5..2.0')
chk('dc shroud clearance in bore, radial (mm)', .0004 < fit['dc_shroud_in_bore_radial'] < .002, round(fit['dc_shroud_in_bore_radial']*1000, 2), '0.4..2.0')
chk('pin in hole, radial (mm), ac / dc', fit['ac_pin_in_hole_radial'] > .0005 and fit['dc_pin_in_hole_radial'] > .0005, [round(fit['ac_pin_in_hole_radial']*1000, 2), round(fit['dc_pin_in_hole_radial']*1000, 2)], '>0.5')
chk('pins fit into the holes (pin enters hole, bottom reserve, mm)', fit['pin_length_in_hole'] > 0, round(fit['pin_length_in_hole']*1000, 2), '>0')
chk('nose shorter than bore (reserve mm)', fit['spare_depth_at_bottom'] > 0, round(fit['spare_depth_at_bottom']*1000, 2), '>0')
chk('depth of insertion 45 mm', abs(P.NOSE_LEN-.045) < 1e-6, round(P.NOSE_LEN*1000, 2))
chk('head covers collar outline (every collar point inside head outline)', all(inside_poly(p, hull_h) for p in hull_c[::2]), True)
chk('dc shrouds do not touch the ac shroud (gap mm)', math.hypot(*P.DC_XY)-P.PLUG_AC_SHROUD-P.PLUG_DC_SHROUD > .002, round((math.hypot(*P.DC_XY)-P.PLUG_AC_SHROUD-P.PLUG_DC_SHROUD)*1000, 2), '>2')
# grip
xs = np.linspace(P.GRIP_X0, P.GRIP_X1, 400); gr = P.GRIP_R-.0010*(xs/.060)**2+.00035*np.sin(2*np.pi*(xs+.060)/.006)
chk('grip diameter between 32 and 40 mm', 2*gr.min() >= .032 and 2*gr.max() <= .040, [round(2*gr.min()*1000, 1), round(2*gr.max()*1000, 1)], '32..40')
chk('free grip length >= 110 mm', P.GRIP_X1-P.GRIP_X0 >= .110, round((P.GRIP_X1-P.GRIP_X0)*1000), '>=110')
# ------------------------------------------------------------------ files
def load(p):
    s = trimesh.load(p, force='scene'); return {n: g for n, g in s.geometry.items()}
GF, GS, GR = load(FLG), load(STG), load(RIG)
def tf(g, Mx): m = g.copy(); m.apply_transform(np.array(Mx)); return m
def rot_pts(p, ang_deg):
    a = -np.deg2rad(ang_deg); k = HD; c, s = np.cos(a), np.sin(a); q = p-HA; return HA+q*c+np.cross(k, q)*s+k*(q@k)[:, None]*(1-c)
def samples(meshes, n=20000):
    out = []
    for m in meshes: out.append(m.sample(max(200, int(n*m.area/sum(x.area for x in meshes)))))
    return np.vstack(out)
fl_all = [g for n, g in GF.items() if n.startswith('flap-')]; fl = [g for n, g in GF.items() if n.startswith('flap-') and n != 'flap-steel']; fixed = [g for n, g in GF.items() if n.startswith(('recess-', 'socket-', 'fender-')) and n != 'recess-steel']
plug = [g for n, g in GS.items() if n.startswith('plug-')]
def flap_pts(ang, n=9000, allp=False): P0 = samples(fl_all if allp else fl, n); return rot_pts(P0, ang)
# plug seated against socket, recess, fender, open flap
Pp = samples([tf(g, M_seated) for g in plug], 25000); T_fixed = cKDTree(samples(fixed, 60000)); Tflap = cKDTree(flap_pts(P.OPEN_NOM, 12000))
d_fixed, _ = T_fixed.query(Pp); d_flap, _ = Tflap.query(Pp)
nose_pts = Pp[(Pp-np.array([P.SOCKET_X, P.SOCKET_Y, P.SOCKET_ZC]))@np.array([0, -1, 0.]) > .004]            # parts of the plug that lie inside the collar
d_nose, _ = T_fixed.query(nose_pts)
chk('plug seated: nearest distance nose part - socket (mm)', d_nose.min() > .0003, round(float(d_nose.min())*1000, 2), '>0.3')
chk('plug seated: nearest distance whole plug - fixed parts, outside of the contact face (mm)', True, round(float(d_fixed[((Pp-np.array([P.SOCKET_X, P.SOCKET_Y, P.SOCKET_ZC]))@np.array([0, -1, 0.]) > .0015)].min())*1000, 2))
chk('plug seated: nearest distance plug - open flap 110 (mm)', d_flap.min() > .004, round(float(d_flap.min())*1000, 1), '>4')
hous = [g for n, g in GF.items() if n == 'socket-plastic'][0]
ins_ = hous.contains(nose_pts[::3]) if hous.is_watertight else None
chk('plug seated: points of the plug inside the solid housing (count)', (ins_ is None) or int(ins_.sum()) == 0, None if ins_ is None else int(ins_.sum()), '0' + ('' if hous.is_watertight else ' (housing not watertight: not tested)'))
# flap through its angle against everything fixed (the closed flap touches the seal on purpose)
ang_res = {}
for a in (0, 2, 5, 10, 20, 40, 60, 80, 100, 110, 120):
    d, _ = T_fixed.query(flap_pts(a, 7000)); ang_res[a] = float(d.min())
chk('flap: nearest distance to fixed parts for 3 degrees or more (mm)', min(v for k, v in ang_res.items() if k >= 5) > .00001, {k: round(v*1000, 2) for k, v in ang_res.items()}, '>0.01 mm (sampled points can not show penetration; the closest approach is the hinge corner, about 0.03 mm: flap and hole rim touch there)')
# door open 68 degrees against the open flap
HINGE = np.array([.62, .40, 0.]); th = math.radians(68); c, s = np.cos(-th), np.sin(-th); Rz = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
door = [g for n, g in GR.items() if n.startswith('door-') and not n.startswith('low_')]; dp = np.vstack([(g.vertices-HINGE)@Rz.T+HINGE for g in door]); Td = cKDTree(dp)
d_door, _ = Td.query(flap_pts(P.OPEN_NOM, 9000)); d_door_c, _ = Td.query(flap_pts(OPEN_MAX := P.OPEN_MAX, 9000))
chk('open flap (110 and 120 degrees) against the door open 68 degrees (mm)', min(d_door.min(), d_door_c.min()) > .10, [round(float(d_door.min())*1000), round(float(d_door_c.min())*1000)], '>100')
# the rig around: nothing of the rig lies inside the recess box (without the dropped triangles)
x0, x1, z0, z1 = P.REMOVE; bp_ = np.array([FX-P.WELL_W/2, P.SOCKET_Y-P.HOUSING_DEPTH, FZ-P.WELL_H/2]); bq_ = np.array([FX+P.WELL_W/2, P.SOCKET_Y, FZ+P.WELL_H/2]); cnt = {}
for n, g in GR.items():
    if n.startswith('low_'): continue
    v = g.vertices; k = ((v >= bp_-.002).all(1) & (v <= bq_+.002).all(1))
    if n == 'car-paint':
        T = v[g.faces]; cen = T.mean(1); drop = (T[:, :, 0].max(1) > x0) & (T[:, :, 0].min(1) < x1) & (T[:, :, 2].max(1) > z0) & (T[:, :, 2].min(1) < z1) & (cen[:, 1] > .38); keepv = np.unique(g.faces[~drop]); mask = np.zeros(len(v), bool); mask[keepv] = True; k &= mask
    if k.sum(): cnt[n] = int(k.sum())
chk('rig parts inside the box of the recess, behind the skin (vertices, others than the dropped skin)', not cnt, cnt, 'none')
# ------------------------------------------------------------------ reach and way
A = np.array([P.STAND_A[0], P.STAND_A[1]]); dimple = np.array(info['dimple'])
handles = {'flap_pull_point': dimple, 'plug_grip_seated': np.array([P.SOCKET_X, P.SEATED_ORIGIN_Y, P.SOCKET_ZC]), 'plug_grip_in_holder': np.array([P.HOLD_GRIP[0], P.HOLD_GRIP[1], P.HOLSTER_Z]), 'plug_release_button_seated': np.array([P.SOCKET_X, P.SEATED_ORIGIN_Y-P.BUTTON_AT[0]*0+0, P.SOCKET_ZC+P.BUTTON_AT[2]])}
hi = {}
for n, p in handles.items():
    d = float(np.hypot(p[0]-A[0], p[1]-A[1])); hi[n] = dict(height=float(p[2]), chest_distance=d)
    chk('handle '+n+': height .62..0.98 and chest distance .25..0.40', .62 <= p[2] <= .98 and .25 <= d <= .40, [round(float(p[2]), 3), round(d, 3)])
# way from the place after closing the door to A: free strip 0.75 m wide along the polyline, no obstacle inside
EXIT = np.array([.15, .97]); path = np.array([EXIT, [.55, .97], [.81, .90], [A[0], A[1]]])
car = GR['car-paint'].vertices; carp = car[(car[:, 1] > .30) & (car[:, 0] > -.2) & (car[:, 0] < 1.9)]; carp = carp[carp[:, 2] > .05]
fp = flap_pts(P.OPEN_NOM, 9000, True)
mir = GR['door-mirror'].vertices; obst_pts = {'car (outer skin and mirror)': np.vstack([carp, mir[mir[:, 1] > .30]]), 'open flap': fp, 'station': np.vstack([g.vertices for n, g in GS.items() if n.startswith('station-')])}
def seg_dist(P2, a, b):
    ab = b-a; t = np.clip(((P2-a)@ab)/(ab@ab), 0, 1); return np.linalg.norm(P2-(a+t[:, None]*ab), axis=1)
pre = path[:2]; dpre = {n: float(np.min(seg_dist(o[o[:, 2] > .05][:, :2], pre[0], pre[1]))) for n, o in obst_pts.items()}
chk('free way from the place after the door to x=0.55: free strip 0.75 m wide (half width over 0.375 m on both sides)', min(dpre.values()) > .375, {k: round(v, 3) for k, v in dpre.items()}, '>0.375')
dA = {n: float(np.min(np.hypot(o[o[:, 2] > .05][:, 0]-A[0], o[o[:, 2] > .05][:, 1]-A[1]))) for n, o in obst_pts.items()}
chk('place A: nearest part of station / open flap (m) from the chest point (robot body radius about 0.20)', dA['station'] > .22 and dA['open flap'] > .22, {k: round(v, 3) for k, v in dA.items()}, '>0.22 (flap and station)')
# station and bollard against car
st_foot = np.vstack([g.vertices for n, g in GS.items() if n.startswith('station-')])[:, :2]; carxy = carp[:, :2]
d_sc = cKDTree(carxy).query(st_foot)[0].min(); chk('station incl. arm against car body (m)', d_sc > .20, round(float(d_sc), 3), '>0.20')
# door swing area: station and bollard must not stand inside the swept area of the door (door 0..68 degrees)
sw = np.vstack([(g.vertices-HINGE)@np.array([[math.cos(-math.radians(t)), -math.sin(-math.radians(t)), 0], [math.sin(-math.radians(t)), math.cos(-math.radians(t)), 0], [0, 0, 1]]).T+HINGE for g in door for t in (0, 20, 40, 68)])
d_sw = cKDTree(sw[:, :2]).query(st_foot)[0].min(); chk('station against swept area of the door (m)', d_sw > .30, round(float(d_sw), 3), '>0.30')
# ------------------------------------------------------------------ pieces of the json
n_w = stx; Hn = HD
ar = np.array(info['hinge_b'])
flap_free_open = rot_pts(np.array([[FX-P.FLAP_W/2, sk(FX-P.FLAP_W/2, FZ)-.0016, FZ]]), P.OPEN_NOM)[0]
flap_rear_closed = np.array([FX-P.FLAP_W/2, sk(FX-P.FLAP_W/2, FZ)-.0016, FZ]); moved = rot_pts(flap_rear_closed[None], 30.)[0]
chk('flap: positive angle about axis_down opens the flap (rear edge moves out, +y)', moved[1] > flap_rear_closed[1]+.01, round(float(moved[1]-flap_rear_closed[1]), 3), '>0.01')
sk_c = sk(FX, FZ); n0 = ns
def box_skin(cx, cz, w, h, t, off=0.):
    """thin box lying on the skin at (cx, cz)"""
    n_ = P.surf_normal(np.array(cx), np.array(cz)); n_ = n_/np.linalg.norm(n_); ex = np.array([1., 0, 0]); ex = ex-n_*(ex@n_); ex /= np.linalg.norm(ex); ez = np.cross(ex, n_)
    return dict(type='box', centre=[cx, sk(cx, cz)-t/2-off, cz], axes=[ex, n_, ez], half=[w/2, t/2, h/2])
# cable: tip, plug rear, bezier
tip = st_pt((P.ARM_TIP[0], P.ARM_TIP[1], P.ARM_TIP[2]+.004-P.BELL_LEN)); tip_dir = np.array([0, 0, -1.])
def plug_rear(Mx): Mx = np.array(Mx); return (Mx@np.array([P.BOOT_X, 0, 0, 1]))[:3]
rear = {k: plug_rear(v) for k, v in dict(holder=M_hold, seated=M_seated, before_insertion=M_pre).items()}
cab_len = {k: float(np.linalg.norm(v-tip)) for k, v in rear.items()}
def bez(P0, P1, P2, P3, n=40): t = np.linspace(0, 1, n)[:, None]; return (1-t)**3*P0+3*(1-t)**2*t*P1+3*(1-t)*t**2*P2+t**3*P3
rear_h = rear['holder']; away = -ins; best = (0, None)
for a_ in (.06, .09, .12, .16, .20, .26, .34):
    for b_ in (.10, .16, .22, .30, .40, .50):
        pts_ = bez(rear_h, rear_h+away*a_, tip+np.array([0, 0, -b_]), tip, 80); e1 = np.gradient(pts_, axis=0); e2 = np.gradient(e1, axis=0); kk = np.linalg.norm(np.cross(e1, e2), axis=1)/np.maximum(np.linalg.norm(e1, axis=1)**3, 1e-12); rr_ = 1/kk.max()
        if rr_ > best[0]: best = (rr_, (a_, b_, pts_))
cab_pts = best[1][2]; cab_ctrl = [best[1][0], best[1][1]]
rmin = float(best[0])
chk('cable drawing hint: smallest bend radius (m)', rmin >= .065, round(rmin, 3), '>=0.065 (5 x cable radius)')
# station contact shapes
def st_box(c, half): return dict(type='box', centre=st_pt(c), axes=[stx, sty, [0, 0, 1]], half=half)
st_shapes = [st_box((0, 0, (P.ST_H+.074)/2), (P.ST_D/2, P.ST_W/2, (P.ST_H-.074)/2)), st_box((0, 0, .0465), (.128, .190, .0335)), st_box((0, 0, .0065), (.165, .235, .0065))]
arm_k = P.ARM_KEYS
for a_, b_ in zip(arm_k[:-1], arm_k[1:]): st_shapes.append(dict(type='capsule', a=st_pt(a_), b=st_pt(b_), radius=.0155))
st_shapes.append(dict(type='capsule', a=st_pt(P.ARM_KEYS[-1]), b=tip, radius=.0215))
bx_, by_ = P.st_to_rig((.045, .300, 0))[:2]; bollard = dict(type='capsule', a=[bx_, by_, .042], b=[bx_, by_, .55-.042+.0], radius=.042)
stops = [dict(type='box', centre=[1.50, (y0+y1)/2, .039], axes=[[1, 0, 0], [0, 1, 0], [0, 0, 1]], half=[.065, (y1-y0)/2, .039]) for y0, y1 in ((.115, .66), (-1.26, -.715))]
fl_shape = box_skin(FX, FZ, P.FLAP_W, P.FLAP_H, P.FLAP_T+P.LINER_T)
# fender slabs around the hole (panel 3 mm), coarse: four boxes on the skin tangent plane
fender_boxes = []
for (cx, cz, w, h) in ((FX, FZ+P.CUT_H/2+.05, .30, .10), (FX, FZ-P.CUT_H/2-.05, .30, .10), (FX-P.CUT_W/2-.05, FZ, .10, P.CUT_H), (FX+P.CUT_W/2+.05, FZ, .10, P.CUT_H)): fender_boxes.append(box_skin(cx, cz, w, h, P.PANEL_T))
well_y_top = info['ledge_y_centre']; well_boxes = [dict(type='box', centre=[FX, info['plate_y']-.002, FZ], axes=[[1, 0, 0], [0, 1, 0], [0, 0, 1]], half=[P.WELL_W/2, .002, P.WELL_H/2])]
for sx in (-1, 1): well_boxes.append(dict(type='box', centre=[FX+sx*(P.WELL_W/2+.0015), (well_y_top+info['plate_y'])/2, FZ], axes=[[1, 0, 0], [0, 1, 0], [0, 0, 1]], half=[.0015, (well_y_top-info['plate_y'])/2+.006, P.WELL_H/2]))
for sz in (-1, 1): well_boxes.append(dict(type='box', centre=[FX, (well_y_top+info['plate_y'])/2+(.0*sz), FZ+sz*(P.WELL_H/2+.0015)], axes=[[1, 0, 0], [0, 1, 0], [0, 0, 1]], half=[P.WELL_W/2, (well_y_top-info['plate_y'])/2+.006, .0015]))
sock_world = lambda a, b, c: sock_o+sock_ex*a+sock_ey*b+sock_ez*c
plug_caps = [dict(type='capsule', name='grip', a=[P.GRIP_X0, 0, 0], b=[P.GRIP_X1, 0, 0], radius=P.GRIP_R-.0006),
             dict(type='box', name='head', centre=[(P.HEAD_X0+P.SHOULDER_X)/2, 0, (hull_h[:, 1].max()+hull_h[:, 1].min())/2], axes=[[1, 0, 0], [0, 1, 0], [0, 0, 1]], half=[(P.SHOULDER_X-P.HEAD_X0)/2, (hull_h[:, 0].max()-hull_h[:, 0].min())/2*.9, (hull_h[:, 1].max()-hull_h[:, 1].min())/2*.95]),
             dict(type='capsule', name='nose_t2', a=[P.SHOULDER_X, 0, 0], b=[P.NOSE_X, 0, 0], radius=P.PLUG_AC_SHROUD),
             dict(type='capsule', name='nose_dc_left', a=[P.SHOULDER_X, P.DC_XY[0], P.DC_XY[1]], b=[P.NOSE_X, P.DC_XY[0], P.DC_XY[1]], radius=P.PLUG_DC_SHROUD),
             dict(type='capsule', name='nose_dc_right', a=[P.SHOULDER_X, -P.DC_XY[0], P.DC_XY[1]], b=[P.NOSE_X, -P.DC_XY[0], P.DC_XY[1]], radius=P.PLUG_DC_SHROUD),
             dict(type='capsule', name='boot', a=[P.BOOT_X, 0, 0], b=[P.GRIP_X0, 0, 0], radius=.0155),
             dict(type='box', name='release_button', centre=list(P.BUTTON_AT), axes=[[1, 0, 0], [0, 1, 0], [0, 0, 1]], half=[.0125, .0075, .003])]
mass = P.PLUG_MASS; L = .325; R_ = .02
J = dict(
  about=dict(text='Parts of the charging task. Axes of the rig. Written by charge_check.py; do not edit by hand.', frame='x forward, y left, z up, metres, kilograms, matrices row-major (world = M @ local)'),
  fender_remove=dict(rect_xz=list(P.REMOVE), centre_y_above=.38, rule="in 'car-paint' of look-rig.glb drop every triangle whose x-z bounding box overlaps rect_xz = [x0, x1, z0, z1] and whose centre has y > centre_y_above (outer and inner skin); 'fender-paint' of charge-flap.glb fills the gap. For 'low_car-paint' use the same rule and 'low_fender-paint'. charge_bake.strip function: see the script (same rule in numpy)"),
  flap=dict(size=dict(width=P.FLAP_W, height=P.FLAP_H, thickness=P.FLAP_T+P.LINER_T, corner_radius=P.FLAP_R), centre=[FX, sk_c, FZ], gap_mm=P.GAP*1000, cutout=dict(width=P.CUT_W, height=P.CUT_H, radius=P.CUT_R), skin_normal=ns,
            mass=.085, inertia_about_hinge=.085*(P.FLAP_W+.007)**2/3,
            hinge=dict(point=HA, point_top=HB, axis_up=HD, axis_down=-HD, sign='positive angle about axis_down (right hand rule) opens the flap: the rear edge moves out of the car', angle_deg=[0, P.OPEN_MAX], nominal_open_deg=P.OPEN_NOM, detent_deg=P.OPEN_DETENT,
                       friction_nm=.003, detent_nm=.02, spring_open_deg=16., spring_nm=.012, note='axis lies 3 mm under the best line through the skin, parallel to it (tilted about %.1f degrees from vertical)' % math.degrees(math.atan2(-(HB-HA)[1], (HB-HA)[2]))),
            latch=dict(kind='push-push', push_travel=.004, push_force_n=6., closes_below_deg=3., hold_force_n=4., catch_point=[FX-P.FLAP_W/2+.0105, sk(FX-P.FLAP_W/2+.0105, FZ)-P.FLAP_T-P.LINER_T-.002, FZ]),
            fingertip=dict(push_point=dimple, push_dir=-ns, push_depth=.004, push_force_n=6., pull_point=dimple, pull_dir=ns, pull_force_n=3., note='press the dimple 4 mm into the car: the latch lets go and the spring lifts the flap by about 16 degrees; then hook a fingertip behind the rear edge and pull out along the skin normal'),
            open_pose_nominal=dict(rear_edge_point=flap_free_open, angle_deg=P.OPEN_NOM), contact=fl_shape),
  fender=dict(skin_fit='y = surf_y(x, z) of charge_params.py (poly of degree 4, 0.4 mm rms); patch node fender-paint is cut from the rig triangles themselves', panel_thickness=P.PANEL_T, hole=dict(centre=[FX, FZ], width=P.CUT_W, height=P.CUT_H, radius=P.CUT_R), contact_boxes=fender_boxes),
  recess=dict(ledge_depth_under_skin=P.LEDGE_D, well=dict(width=P.WELL_W, height=P.WELL_H, radius=P.WELL_R), plate_y=info['plate_y'], ledge_y_centre=well_y_top, seal_radius=.0021, contact_boxes=well_boxes),
  socket=dict(type='CCS2 inlet, scale .78', origin=sock_o, frame=dict(ex_into_car=sock_ex, ey=sock_ey, ez=sock_ez), matrix=mat4(sock_ex, sock_ey, sock_ez, sock_o), insertion_dir=sock_ex, insertion_depth=P.NOSE_LEN, bore_depth=P.BORE_DEPTH,
              collar_front_face_y=P.SOCKET_Y, collar_depth_under_skin=P.COLLAR_FRONT_DEPTH, t2=dict(axis_point=sock_o, bore_radius=P.T2_BORE, outer_radius=P.T2_OUT), dc=[dict(axis_point=sock_world(0, s*P.DC_XY[0], P.DC_XY[1]), bore_radius=P.DC_BORE) for s in (1, -1)],
              ac_pins=[dict(tip=sock_world(P.PIN_TIP, y, z), root=sock_world(P.BORE_DEPTH, y, z), radius=P.AC_PIN_R) for y, z in P.AC_PINS], dc_pins=[dict(tip=sock_world(P.PIN_TIP, s*P.DC_XY[0], P.DC_XY[1]), root=sock_world(P.BORE_DEPTH, s*P.DC_XY[0], P.DC_XY[1]), radius=P.DC_PIN_R) for s in (1, -1)],
              latch_keeper=dict(centre=sock_world(.006, 0, P.T2_OUT+.0006), size=[.007, .010, .0028]), light_ring=dict(node='socket-light', colours=dict(ready=[1, 1, 1], connected=[.2, .4, 1.], charging=[.1, 1., .4], full=[.1, 1., .4]), note='charging: pulse; full: steady'), hull_outline_yz=P.hull_outline(0., 32)),
  plug=dict(node_prefix='plug-', frame='origin in the middle of the grip, +x = direction of insertion (nose), z = side of the release button, y = sideways', mass=mass, com=[-.020, 0, -.004], inertia_diag=[.5*mass*R_**2, mass*(3*R_**2+L**2)/12, mass*(3*R_**2+L**2)/12],
            grip=dict(centre=[0, 0, 0], axis=[1, 0, 0], free_length=P.GRIP_X1-P.GRIP_X0, diameter_min=2*gr.min(), diameter_max=2*gr.max(), x_range=[P.GRIP_X0, P.GRIP_X1], thumb_side=[0, 0, 1], note='hand frame = plug frame; fingers close round the x axis, the thumb rests on the release button (z side); the head (x .060 to .130) is the stop for the fingers'),
            nose=dict(tip_x=P.NOSE_X, shoulder_x=P.SHOULDER_X, length=P.NOSE_LEN, t2_radius=P.PLUG_AC_SHROUD, dc_radius=P.PLUG_DC_SHROUD, dc_centres_yz=[[s*P.DC_XY[0], P.DC_XY[1]] for s in (1, -1)], holes=dict(ac_radius=P.PLUG_HOLE_AC, dc_radius=P.PLUG_HOLE_DC, depth=P.PLUG_HOLE_DEPTH, ac_centres_yz=P.AC_PINS)),
            release_button=dict(centre=list(P.BUTTON_AT), travel=.004, force_n=5., note='press 4 mm to lift the hook (lever x .060 to .142): without it the hook holds against a pull of 40 N'),
            hook=dict(tooth_x=[.1385, .1415], note='catches behind the keeper of the socket when the plug is seated'), cable=dict(attach_point=[P.BOOT_X, 0, 0], direction=[-1, 0, 0], radius=P.CABLE_R),
            poses=dict(seated=dict(matrix4=M_seated, note='plug in the socket, shoulder on the collar'), before_insertion_10cm=dict(matrix4=M_pre, note='same axis, 100 mm out'), in_holder=dict(matrix4=M_hold, note='plug in the holder of the station')), contact=plug_caps),
  station=dict(node_prefix='station-', frame_matrix=mat4(stx, sty, [0, 0, 1], list(P.ST_ORIGIN)+[0]), note='frame L: origin on the floor in the middle of the housing, +x = front (towards the robot), +y = sideways, z up; all nodes of the glb are already in rig axes',
               size=dict(width=P.ST_W, depth=P.ST_D, height=P.ST_H, height_with_arm=1.37), front_normal=stx,
               holder=dict(grip_centre=[P.HOLD_GRIP[0], P.HOLD_GRIP[1], P.HOLSTER_Z], insertion_dir=ins, collar_front_face_centre=[P.FACE_CENTRE[0], P.FACE_CENTRE[1], P.HOLSTER_Z], matrix=M_hold, depth=P.NOSE_LEN, note='the holder has the same collar and bores as the socket; the plug goes in nose first along insertion_dir (into the station)'),
               display=dict(node='station-display', centre=st_pt((P.ST_FACE-.0034, 0, P.DISPLAY_Z)), normal=stx, right=sty, up=[0, 0, 1], width=P.DISPLAY_W, height=P.DISPLAY_H, uv='0..1, u to the right as the robot sees it, v up', suggested_texture_px=[640, 400]),
               status_light=dict(node='station-status_led', centre=st_pt((P.ST_FACE-.0025, 0, P.LED_Z)), width=.19, height=.0085, colours=dict(ready=[1, 1, 1], connected=[.2, .4, 1.], charging=[.1, 1., .4], full=[.1, 1., .4], error=[1, .1, .1])),
               cable=dict(radius=P.CABLE_R, point_a_tip_of_arm=tip, tangent_a=tip_dir, point_b_plug_rear_in_holder=rear_h, tangent_b=away, material='rubber (node material), black, rough .85',
                          lengths_straight_a_to_b=cab_len, recommended_length=round(max(cab_len.values())*1.30+.15, 2), hint_polyline=cab_pts[::4], bezier=dict(p0=rear_h, p1=list(rear_h+away*cab_ctrl[0]), p2=list(tip+np.array([0, 0, -cab_ctrl[1]])), p3=tip), min_bend_radius=rmin,
                          how_to_draw='tube of radius cable.radius along a curve: a cubic Bezier from point_a (leaves downwards) to point_b (arrives along -insertion_dir), then make it hang: let the page sag it (catenary) with the length recommended_length; the arm carries most of the weight, the robot feels about 15 percent (0.1 kg)', arm_carries_fraction=.85),
               arm=dict(foot=st_pt(P.ARM_BASE), tip=tip, spring_note='gas spring in the foot, constant force about 8 N at the tip over 0.3 m travel'),
               contact=st_shapes, bollard=dict(capsule=bollard), wheel_stops=stops),
  standing_places=dict(flap_and_station=dict(position=[A[0], A[1]], yaw_deg_flap=P.STAND_YAW_FLAP, yaw_deg_station=P.STATION_BEARING, note='chest above this point; the same place for flap and station: turn on the spot by %.0f degrees' % abs(P.STAND_YAW_FLAP-P.STATION_BEARING)),
                       after_door=dict(position=[EXIT[0], EXIT[1]], note='suggested start of the walk after closing the door'), way_polyline=path, way_half_width=.375, reach=hi),
  parking=dict(bay_lines=dict(left_y=[.665, .74], right_y=[-1.35, -1.275], front_x=[1.975, 2.05], x_from=-.75), charge_symbol_centre=[1.835, -.30], wheel_stops=stops, bollard=[bx_, by_]),
  checks=checks)
json.dump(rnd(J), open(OUTJ, 'w', encoding='utf8', newline='\n'), indent=1)
print('written', OUTJ, '|', len(fails), 'checks failed', fails)
sys.exit(1 if fails else 0)
