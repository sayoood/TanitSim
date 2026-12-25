import json,struct,sys,hashlib
src,dst=sys.argv[1:3]
b=open(src,'rb').read()
jl=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+jl]);rest=b[20+jl:]
nodes={n['name']:n for n in j['nodes']}
c=nodes['crank']['translation']
for k in ('pedal_l','pedal_r'):
  t=nodes[k]['translation'];nodes[k]['translation']=[round(t[i]+c[i],6) for i in range(3)]
  print(k,t,'->',nodes[k]['translation'])
js=json.dumps(j,separators=(',',':')).encode()
js+=b' '*((4-len(js)%4)%4)
out=b[:12]+struct.pack('<II',len(js),0x4e4f534a)+js+rest
out=out[:8]+struct.pack('<I',len(out))+out[12:]
open(dst,'wb').write(out)
print(len(b),len(out),hashlib.sha256(out).hexdigest()[:16])
