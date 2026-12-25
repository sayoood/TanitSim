"""Fit two display-only cameras to sparse SAM 3 extents and four-ring centers."""
import numpy as np, json
from scipy.optimize import least_squares
from pathlib import Path
src=json.loads(Path('evidence/reference-profiles.json').read_text())['sources']
def quad(o,u,v):
    return np.array(o)+np.array([[1,1],[1,-1],[-1,-1],[-1,1]])@np.array([u,v])
def rot(t):
    return np.array([[np.cos(t),-np.sin(t)],[np.sin(t),np.cos(t)]])
rear=quad([-.035,1.202,-.583],[.119,0,.041],[0,.032,0])
door=quad([-.756,.871,-.477],[.039,0,-.069],[0,.039,0])
dash=np.array([[x,y,-.654+.305*(x+.276)**2-.019*q] for x,y,q in [(-.602,.905,0),(.232,.905,0),(-.222,.994,1),(-.222,.818,-1)]])
a,b=np.meshgrid(np.linspace(0,2*np.pi,241),np.linspace(0,2*np.pi,17))
x,y=np.cos(a),np.sin(a)
wheel=np.stack([(.172+.0189*(1+.124*np.maximum(0,1-np.abs(y)*2.22))*np.cos(b))*np.sign(x)*abs(x)**.767,(.148+.0189*np.cos(b)+.01*np.maximum(0,y))*np.sign(y)*abs(y)**.721,.0205*np.sin(b)+.007*abs(x)],axis=-1).reshape(-1,3)
wheel=np.vstack([wheel,[0,.001,.041]])
wheel[:,1:]=wheel[:,1:]@rot(.3)
wheel+=[-.361,.83,-.312]
report=[]
for j,p in enumerate([[-.371,1.019,-.084,7.1,-23,62],[-.36,1.157,-.025,19,-18,50]]):
    shot=src[j+2]
    shapes=shot['objects']
    W,H=shot['size']
    def bbox(label):
        m=max([m for m in shapes if m['prompt']==label],key=lambda m:m['pixels'])
        return np.array(m['bounds'])/[W,H,W,H]
    target=bbox('steering wheel')
    panel=bbox('display')
    mirror=bbox('rear view mirror')
    def measure(params,verbose=False):
        x,y,z,yaw,pitch,fov=params
        def project(v):
            d=v.copy()-[x,y-.016,-z]
            d[:,[0,2]]=d[:,[0,2]]@rot(np.radians(yaw))
            d[:,1:]=d[:,1:]@rot(np.radians(pitch))
            return .5+d[:,:2]/(-2*d[:,2:]*np.tan(np.radians(.5*fov)))*[H/W,-1]
        def extent(v):
            d=project(v)
            return np.r_[d.min(axis=0),d.max(axis=0)]
        rim=extent(wheel)
        emblem=project(wheel[-1:])[0]
        screen=extent(dash)
        glass=extent(rear)
        if verbose:
            return dict(camera=np.round(params,5).tolist(),wheel=rim.tolist(),emblem=emblem.tolist(),screen=screen.tolist(),rear=glass.tolist())
        return np.r_[(rim-target)*[2,2,2,0 if j else 2],(screen-panel)*[.9,1,1,1],(emblem-([.274,.93] if j else [.438,.546]))*1.6,(glass-mirror)*[.52,0 if j else .5,.52,.57],(params-p)*[.18,.23,.14,.001,.001,.001]]
    fit=least_squares(measure,p,bounds=([-.445,1,-.19,1,-34,44],[-.265,1.215,.06,28,-9,80]))
    row=dict(bounds=target.tolist(),panel=panel.tolist(),mirror=mirror.tolist(),before=measure(p,True),after=measure(fit.x,True))
    print(row)
    report.append(row)
Path('evidence/a6-51-fit.json').write_text(json.dumps(report,indent=2))
