import numpy as np, struct,json
f=open("public/concept.glb","rb").read()
n=struct.unpack_from("<I",f,12)[0];j=json.loads(f[20:20+n])
def v(m):
 a=j["accessors"][j["meshes"][m]["primitives"][0]["attributes"]["POSITION"]]
 b=j["bufferViews"][a['bufferView']]
 out=np.frombuffer(f,dtype="<f4",count=a['count']*3,offset=28+n+b.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,3)
 T=np.array(j["nodes"][m].get('matrix',np.eye(4).ravel())).reshape(4,4).T
 cv=out@T[:3,:3].T+T[:3,3]
 return cv[:,[0,2,1]]*[-1,1,1]

p=v(1);w=v(3);h=v(4)
assert [j['nodes'][i]['name'] for i in [1,3,4]] == ['BodyWindshield','BodyWindshieldWipers','BodyWindshieldWipersBase']
def design(x,z):
 return np.array([x**i*z**k for i in range(5) for k in range(5-i)]).T
A=design(p[:,0],p[:,2])
b=np.linalg.lstsq(A,p[:,1],rcond=None)[0].round(5)
err=np.abs(A@b-p[:,1])
print('Rounded quartic coefficients:',b)
print('Pane vertices',len(p),'arm',len(w),'median / p95 / max vertical error (mm):', np.quantile(err,[.5,.95,1])*1000)
assert err.max()<.0072
x,y,z=w.T
r=np.hypot(x+.68154,(z+1.42722)*1.03)
theta=np.arctan2((z+1.42722)*1.03,x+.68154)
offset=y-design(x,z)@b
a=j['accessors'][6];bv=j['bufferViews'][a['bufferView']]
tri=np.frombuffer(f,dtype='<u2',count=a['count'],offset=28+n+bv.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,3)
def pane_y(x,z):
    x=np.asarray(x);z=np.asarray(z)
    out=np.full(x.shape,np.nan)
    for K in tri:
        t=p[K]; X,Y,Z=t.T
        mask=(x>=min(X))&(x<=max(X))&(z>=min(Z))&(z<=max(Z))
        if not mask.any():continue
        u,v=X[1]-X[0],Z[1]-Z[0]
        s,t=X[2]-X[0],Z[2]-Z[0]
        det=u*t-v*s
        if abs(det)<1e-10:continue
        xx=x[mask]-X[0];zz=z[mask]-Z[0]
        alpha=(xx*t-zz*s)/det;beta=(zz*u-xx*v)/det
        inside=(alpha>=-1e-7)&(beta>=-1e-7)&(alpha+beta<=1.0000001)
        vals=Y[0]+alpha*(Y[1]-Y[0])+beta*(Y[2]-Y[0])
        out[mask]=np.where(inside,vals,out[mask])
    return out
gap=y-pane_y(x,z)
q=r*np.sin(theta+.175)

# Exercise the exact production JS mesh sampler. Compare its output with
# independently interpolated triangle heights, using only NumPy and Node.
import subprocess
script="""
import {profile,bounds,resolution} from './src/glass-profile.js'
import {amplitude} from './src/wipers.js'
import {readFileSync} from 'node:fs'
const {grid,adjustment}=profile(...JSON.parse(readFileSync(0,'utf-8')))
process.stdout.write(JSON.stringify({grid:[...grid],adjustment:[...adjustment],bounds,resolution,amplitude}))
"""
data=json.dumps([p.tolist(),tri.ravel().tolist(),w.tolist()])
g=json.loads(subprocess.check_output(['node','--input-type=module','-e',script],input=data.encode()))
N=g['resolution'];lut=(np.array(g['grid']).reshape(N,N)-128)*.00008
adjust=np.array(g['adjustment'])
x0,z0,W,H=g['bounds']
def bilinear(X,Z):
    u=(X-x0)/W*N-.5;v=(Z-z0)/H*N-.5
    i=u.astype(int);j=v.astype(int);a=u-i;b=v-j
    assert min(i.min(),j.min())>=0 and max(i.max(),j.max())<N-1
    return (lut[j,i]*(1-a)+lut[j,i+1]*a)*(1-b)+(lut[j+1,i]*(1-a)+lut[j+1,i+1]*a)*b
summary=[]
for l,lo,hi in [(.095,.237,.856),(.177,.641,1.259)]:
    ids=[]
    for start in np.linspace(lo+.003,hi-.001,17):
        sel=np.where((abs(r-start)<.015)&(abs(q-l)<.011))[0]
        ids.append(sel[gap[sel].argmin()])
    assert len(set(ids))==17
    angle=np.linspace(0,g['amplitude'],121)[:,None]+theta[ids][None,:]
    X=(r[ids]*np.cos(angle)-.68154).ravel()
    Z=(r[ids]*np.sin(angle)/1.03-1.42722).ravel()
    exact=pane_y(X,Z)
    assert np.isfinite(exact).all()
    raw=design(X,Z)@b+np.tile(offset[ids],121)-exact
    final=raw+bilinear(X,Z)+np.tile(adjust[ids],121)
    def stats(x):
        return dict(zip(['min','median','p95','max'],np.quantile(x,[0,.5,.95,1])*1000))
    report=dict(strip=l,samples=len(X),before_mm=stats(raw),after_mm=stats(final))
    print(report)
    summary.append(report)
with open('evidence/glass-fit.json','w',encoding='utf-8') as out:
    json.dump(summary,out,indent=2)
assert all(row['after_mm']['min']>=0 and row['after_mm']['max']<1. for row in summary)
