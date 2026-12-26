"""List for shoot.mjs: the finished page seen from any places (views.json with m: camera to world, written by extra.py).
python places.py <views.json> <list.json> [look=...] [detail=0]"""
import sys, json
src,out,*rest=sys.argv[1:]; o=dict(a.split('=') for a in rest); r=[]
for v in json.load(open(src)):
    js="const st=lab.view.stage,at=%s;st.eye0??=st.eye;st.eye=(cam,sim,aspect)=>{st.eye0(cam,sim,aspect);cam.matrixWorld.fromArray(at).decompose(cam.position,cam.quaternion,cam.scale);cam.scale.set(1,1,1);cam.updateMatrixWorld()}"%json.dumps(v['m']); q=dict(name=v['name'],t=0.,js=js,glass=False)
    if 'look' in o: q['look']=o['look']
    if o.get('detail')=='0': q['detail']=False
    r.append(q)
json.dump(r,open(out,'w')); print(len(r),'places')
