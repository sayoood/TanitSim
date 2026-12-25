import json,struct,sys
f=sys.argv[1]
b=open(f,'rb').read()
l=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+l])
print('nodes');
for i,n in enumerate(j['nodes']):print(i,{k:v for k,v in n.items() if k!='extras'})
print('materials')
for m in j['materials']:print(m.get('name'),json.dumps({k:v for k,v in m.items() if k!='name'})[:300])
print('images',[ (i.get('mimeType'),i.get('name')) for i in j.get('images',[])])
print('meshes',[(m['name'],len(m['primitives'])) for m in j['meshes']])
bv=j['bufferViews']
im=[(i.get('name'),i.get('mimeType'),bv[i['bufferView']]['byteLength']) for i in j.get('images',[])]
print('image bytes',im,'total',sum(x[2] for x in im))
acc=j['accessors'];g=0
for m in j['meshes']:
  for p in m['primitives']:
    for a in list(p['attributes'].values())+[p['indices']]:
      aa=acc[a];n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[aa['type']]*{5126:4,5125:4,5123:2,5121:1}[aa['componentType']];g+=aa['count']*n
print('geometry bytes',g,'tris',sum(acc[p['indices']]['count'] for m in j['meshes'] for p in m['primitives'])//3)
