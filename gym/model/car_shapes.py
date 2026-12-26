"""Picture of what touches in halls 2 and 3: the balls of the robot (green), the shapes of the car, and the meshes that a person sees (glass).
  python car_shapes.py --robots <unitree_ros/robots> --plans <plans.bin> --out <folder> [--w 1240 --h 930]"""
import argparse, os, struct, numpy as np, mujoco
from PIL import Image
import car_rig as C
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--robots', required=True); ap.add_argument('--plans', required=True); ap.add_argument('--out', required=True); ap.add_argument('--w', type=int, default=1240); ap.add_argument('--h', type=int, default=930); A = ap.parse_args(); os.makedirs(A.out, exist_ok=True)
    m = C.build(A.robots).compile(); d = mujoco.MjData(m); b = open(A.plans, 'rb').read(); _, N, L, _ = struct.unpack('<4siii', b[:16]); Q = np.frombuffer(b, '<f4', N*L*53, 72).reshape(N, L, 53)
    for g in range(m.ngeom):
        if m.geom_type[g] == mujoco.mjtGeom.mjGEOM_MESH: m.geom_rgba[g] = [.9, .92, .94, .18]
    for i in range(len(C.spheres())): g = m.geom(f'c{i}').id; m.geom_group[g] = 0; m.geom_rgba[g] = [.10, .78, .64, 1]
    m.vis.global_.offwidth = max(m.vis.global_.offwidth, A.w); m.vis.global_.offheight = max(m.vis.global_.offheight, A.h); R = mujoco.Renderer(m, A.h, A.w); o = mujoco.MjvOption(); o.geomgroup[:] = 1; c = mujoco.MjvCamera()
    # second of the plan, point looked at, distance, direction, height, easy entry
    for n, t, look, dist, az, el, ea in (('0-wheel', 18., (.22, .0, .78), 1.05, 140, -38, 0.), ('1-handle', 3.6, (-.15, .6, .78), 1.0, -120, -20, 1.), ('2-edge', 6.9, (-.30, .72, .86), 1.25, -100, -22, 1.)):
        q = Q[0][int(t*50)]; d.qpos[:50] = q[:50]; d.qpos[50] = q[50]; d.mocap_pos[0] = C.EASY*(ea-1); mujoco.mj_forward(m, d); c.lookat[:] = look; c.distance = dist; c.azimuth = az; c.elevation = el; R.update_scene(d, c, o); Image.fromarray(R.render()).save(os.path.join(A.out, n+'.jpg'), quality=93)
    print(len(C.spheres()), 'balls,', len(C.RIG), 'shapes of the car and the rim')
