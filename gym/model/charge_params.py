"""Numbers of the charging task (hall 3 = integration hall, service task), one place for the model, the physics file and the check.

Axes as in the rig (car_rig.py): x forward, y left, z up, metres, car at 78 %. Pure python + numpy, no Blender.
Used by charge_visual.py (Blender), charge_bake.py, charge_check.py (-> charge_parts.json).

How the numbers were found: the front left fender of public/look-rig.glb (x .70 to .90, z .62 to .80) was measured (charge_fit.py of this folder
is the same fit); the polynomial SURF below reproduces the outer skin with 0.4 mm rms (3.5 mm at the worst vertex, the original skin is faceted).
"""
import math, numpy as np

# ---------------------------------------------------------------- skin of the fender: y = SURF(x, z), x .72..88, z .64..77
SURF_C = [0.4654665, -0.0235465, -0.0261485, -0.0082783, 0.00404, 0.0021403, -0.0092129, -0.0114127, 0.0171617, -0.0004252, 0.0040638, -0.010517, -0.0001342, 0.0010363, 0.0003584]
SURF_X0, SURF_Z0, SURF_S = .8, .705, .1
def _feats(x, z, d=4):
    x = (np.asarray(x, float)-SURF_X0)/SURF_S; z = (np.asarray(z, float)-SURF_Z0)/SURF_S
    return np.stack([x**i*z**j for i in range(d+1) for j in range(d+1-i)], -1)
def surf_y(x, z):
    """y of the outer skin of the fender at (x, z), metres"""
    return _feats(x, z)@np.array(SURF_C)
def surf_normal(x, z, e=1e-4):
    """unit normal of the outer skin (points out of the car, +y)"""
    dy_dx = (surf_y(x+e, z)-surf_y(x-e, z))/(2*e); dy_dz = (surf_y(x, z+e)-surf_y(x, z-e))/(2*e)
    n = np.stack([-dy_dx, np.ones_like(dy_dx), -dy_dz], -1); return n/np.linalg.norm(n, axis=-1, keepdims=True)

# ---------------------------------------------------------------- flap
FLAP_C = (.810, .705)             # x, z of the middle of the flap
FLAP_W, FLAP_H, FLAP_R = .112, .098, .016      # size along x, along z, corner radius
GAP = .0024                         # gap between flap and panel on each side
CUT_W, CUT_H = FLAP_W+2*GAP, FLAP_H+2*GAP      # hole in the panel
CUT_R = FLAP_R+GAP
FLAP_T = .0032; LINER_T = .0018      # skin and liner (the flap is 5 mm thick, panel 3 mm)
PANEL_T = .003
LEDGE_D = .0095                    # the seat of the seal lies this far under the skin
WELL_W, WELL_H, WELL_R = .094, .090, .012      # opening of the well behind the flap
HINGE_X = FLAP_C[0]+FLAP_W/2-.0030    # vertical pin near the front edge
HINGE_DEPTH = .0042                   # pin lies this far under the skin (best line through the skin)
OPEN_MAX, OPEN_NOM, OPEN_DETENT = 120., 110., 105.     # degrees
# rectangle (x, z) in which the page must drop the triangles of 'car-paint' (centre y > .38), the patch 'fender-paint' replaces them
REMOVE = (FLAP_C[0]-CUT_W/2-.002, FLAP_C[0]+CUT_W/2+.002, FLAP_C[1]-CUT_H/2-.002, FLAP_C[1]+CUT_H/2+.002)

# ---------------------------------------------------------------- socket (CCS2 inlet), local frame: origin on the axis of the round part (Type 2) in the plane of the front face of the collar;
# +x into the car, y sideways (= x of the rig), z up
T2_BORE, T2_OUT = .0226, .0272                  # Type 2 part: bore radius, outer radius of the collar
DC_BORE, DC_OUT, DC_XY = .0100, .0135, (.0165, -.0345)   # two round parts of the DC pins, centres at (+-.0165, -.0345)
AC_PINS = [(0., .0145), (-.0125, .0075), (.0125, .0075), (-.0125, -.0075), (.0125, -.0075), (-.005, -.0145), (.005, -.0145)]   # (y, z)
AC_PIN_R, DC_PIN_R = .00225, .00275
BORE_DEPTH, HOUSING_DEPTH = .047, .050
PIN_TIP = .0185                                      # pin tips lie this far behind the front face
COLLAR_FRONT_DEPTH = .026                            # front face of collar lies this far behind the skin (at the middle)
PLATE_BEHIND = .014                                  # back plate of the well lies this far behind the collar face
RING_OFF, RING_W, RING_H = .0035, .0024, .0014       # light ring: distance from collar, width, height
SOCKET_ZC = FLAP_C[1]+.0104                          # z of the Type 2 axis: the socket (collar outline) is centred in the flap
SOCKET_X = FLAP_C[0]
SOCKET_Y = float(surf_y(SOCKET_X, FLAP_C[1]))-COLLAR_FRONT_DEPTH    # y of front face of the collar

def hull_outline(grow=0., n=48):
    """outer outline of the collar (convex hull of the three circles), grown by `grow`; points (y, z) counter clockwise in the socket frame"""
    pts = []
    for (cy, cz, r) in ((0., 0., T2_OUT+grow), (DC_XY[0], DC_XY[1], DC_OUT+grow), (-DC_XY[0], DC_XY[1], DC_OUT+grow)):
        for k in range(n): a = 2*math.pi*k/n; pts.append((cy+r*math.cos(a), cz+r*math.sin(a)))
    pts = np.array(pts); idx = np.lexsort((pts[:, 1], pts[:, 0])); P = pts[idx]
    def cross(o, a, b): return (a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
    lo = []
    for p in P:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 1e-12: lo.pop()
        lo.append(tuple(p))
    up = []
    for p in P[::-1]:
        while len(up) >= 2 and cross(up[-2], up[-1], p) <= 1e-12: up.pop()
        up.append(tuple(p))
    return np.array(lo[:-1]+up[:-1])

# ---------------------------------------------------------------- plug, local frame: origin in the middle of the grip, +x = direction of insertion (nose), z = button side, y sideways
GRIP_R, GRIP_X0, GRIP_X1 = .0178, -.060, .060       # grip: diameter 35.6 mm at the thickest place, 120 mm free length
HEAD_X0, SHOULDER_X, NOSE_X = .060, .130, .175      # head, front face of the head (stops at collar), tip of the nose
NOSE_LEN = NOSE_X-SHOULDER_X                         # 45 mm: depth of insertion
BOOT_X = -.150                                       # end of the strain relief, the cable starts here
CABLE_R = .013
PLUG_AC_SHROUD, PLUG_DC_SHROUD = .0215, .0092        # radii of the round parts of the nose
PLUG_HOLE_AC, PLUG_HOLE_DC = .0031, .0036            # radius of the holes for the contacts
PLUG_HOLE_DEPTH = .030
HEAD_GROW = .002                                     # head is this much larger than the collar
PLUG_MASS = .62                                      # kg, with 0.3 m of cable
BUTTON_AT = (.042, 0., .0215)                        # centre of the release button (x, y, z)
SEATED_ORIGIN_Y = SOCKET_Y+SHOULDER_X                # plug seated in the socket: origin at (SOCKET_X, SEATED_ORIGIN_Y, SOCKET_ZC)

# ---------------------------------------------------------------- station: own frame L: origin on the floor in the middle, +x = front (towards the robot), +y sideways, z up
ST_W, ST_D, ST_H = .34, .22, 1.20                    # housing width, depth, height
ST_FACE = ST_D/2                                    # front face
HOLSTER_COLLAR = ST_FACE+.005                       # front face of the holder collar, as seen from the middle of the station
HOLSTER_Z = .84                                     # z of the axis of the plug in the holder
DISPLAY_Z, DISPLAY_W, DISPLAY_H = 1.000, .200, .125
LED_Z = 1.122
STAND_A = (.810, .840)                              # robot, chest above this point: flap and station
STAND_YAW_FLAP = -90.                               # degrees: looks into -y
GRIP_DIST = .30                                     # chest to the grip of the plug in the holder
STATION_BEARING = 35.                               # degrees from +x: direction from A to the plug in the holder
_b = math.radians(STATION_BEARING)
HOLD_GRIP = (STAND_A[0]+GRIP_DIST*math.cos(_b), STAND_A[1]+GRIP_DIST*math.sin(_b))      # grip centre of the plug in the holder (x, y), z = HOLSTER_Z
INS_DIR = (math.cos(_b), math.sin(_b))                # direction of insertion into the holder (from the robot into the station)
FACE_CENTRE = (HOLD_GRIP[0]+SHOULDER_X*INS_DIR[0], HOLD_GRIP[1]+SHOULDER_X*INS_DIR[1])   # middle of collar face of the holder
ST_ORIGIN = (FACE_CENTRE[0]+HOLSTER_COLLAR*INS_DIR[0], FACE_CENTRE[1]+HOLSTER_COLLAR*INS_DIR[1])     # origin of the station frame in the rig
ST_YAW = math.degrees(math.atan2(-INS_DIR[1], -INS_DIR[0]))      # rotation of L about z: +x_L points to the robot
def st_to_rig(p):
    """point in station frame -> rig"""
    a = math.radians(ST_YAW); c, s = math.cos(a), math.sin(a); return (ST_ORIGIN[0]+c*p[0]-s*p[1], ST_ORIGIN[1]+s*p[0]+c*p[1], p[2])
ARM_BASE = (-.075, 0., ST_H)                          # cable lift: foot, rises, tip
ARM_TIP = (.400, .250, 1.262)                         # exit of the cable at the end of the arm (station frame): bent towards the car side, away from the head of the robot
ARM_KEYS = [(-.075, 0., 1.235), (-.055, 0., 1.300), (.015, 0., 1.352), (.180, .100, 1.362), (.340, .200, 1.330), (.400, .250, 1.295), (.400, .250, 1.266)]      # centre line of the arm
BELL_LEN = .042
CABLE_AT_PLUG = BOOT_X                                # cable leaves the plug here (plug frame)

# ---------------------------------------------------------------- which triangles of 'car-paint' belong to the fender patch (the same rule in charge_visual.py, charge_bake.py, charge_check.py, charge_render.py)
def select_fender(pv, pf):
    """pv (n, 3) vertices, pf (m, 3) triangles of 'car-paint'. Returns (sel, outer, flipped): sel = every triangle that the page has to drop (x-z box overlaps REMOVE, centre y > .38),
    outer = those that form the outer skin, flipped = outer ones that are wound the wrong way in the file (the patch turns them round).
    Triangles that look outwards (normal y > .2) are outer skin. A triangle that looks inwards is inner skin, unless its centre lies less than 1.5 mm under the plane of the nearest
    outer triangle of the same layer (centre within 6.5 mm in y, nearest in x-z): then the winding is wrong, and it is outer skin."""
    T = pv[pf]; cen = T.mean(1); n = np.cross(T[:, 1]-T[:, 0], T[:, 2]-T[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    x0, x1, z0, z1 = REMOVE; sel = (T[:, :, 0].max(1) > x0) & (T[:, :, 0].min(1) < x1) & (T[:, :, 2].max(1) > z0) & (T[:, :, 2].min(1) < z1) & (cen[:, 1] > .38)
    win = (cen[:, 0] > .55) & (cen[:, 0] < 1.05) & (cen[:, 2] > .55) & (cen[:, 2] < .95) & (cen[:, 1] > .38)
    W = np.nonzero(win & (n[:, 1] > .2))[0]; outer = np.zeros(len(pf), bool); flip = np.zeros(len(pf), bool); outer[sel & (n[:, 1] > .2)] = True
    for i in np.nonzero(sel & (n[:, 1] < -.2))[0]:
        ok = W[np.abs(cen[W, 1]-cen[i, 1]) < .0065]
        if not len(ok): continue
        j = ok[np.argmin((cen[ok, 0]-cen[i, 0])**2+(cen[ok, 2]-cen[i, 2])**2)]; yj = cen[j, 1]-(n[j, 0]*(cen[i, 0]-cen[j, 0])+n[j, 2]*(cen[i, 2]-cen[j, 2]))/n[j, 1]
        if cen[i, 1] > yj-.0015: outer[i] = True; flip[i] = True
    return sel, outer, flip
