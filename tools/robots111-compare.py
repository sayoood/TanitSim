# Renders the Menagerie model in MuJoCo at the pose given in a JSON file ({robot, joints:{name:rad}, base:{x,y,z,q:[w,x,y,z]}, cam:{lookat,dist,az,el}}) for comparison with the browser.
import sys, json, numpy as np, mujoco as mj
from PIL import Image
root,pose,out=sys.argv[1:4]; P=json.load(open(pose)); rb=P['robot']
m=mj.MjModel.from_xml_path(f"{root}/unitree_{rb}/scene.xml"); d=mj.MjData(m)
for n,a in P['joints'].items():
  j=mj.mj_name2id(m,mj.mjtObj.mjOBJ_JOINT,n)
  if j>=0: d.qpos[m.jnt_qposadr[j]]=a
b=P['base']; d.qpos[0:3]=[b['x'],b['y'],b['z']]; d.qpos[3:7]=b['q']
mj.mj_forward(m,d)
m.vis.global_.offwidth=960; m.vis.global_.offheight=720
r=mj.Renderer(m,720,960); cam=mj.MjvCamera(); c=P['cam']; cam.lookat[:]=c['lookat']; cam.distance=c['dist']; cam.azimuth=c['az']; cam.elevation=c['el']
r.update_scene(d,cam); Image.fromarray(r.render()).save(out)
