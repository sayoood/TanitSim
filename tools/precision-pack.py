"""Deterministic stratified subset. Camera bytes are copied untouched."""
from pathlib import Path
import hashlib, json, zipfile
base=Path("evidence")
sources={
 "shadow": [0,20,40,60,80,100,120,160],
 "canal-calibrated-visibility":[1,20,40,55,72,90,105,120],
 "circle-calibrated-curb-next":[0,25,50,75,100,130,150,175],
 "nav-2-11-repeat-1":[0,40],
 "nav-2-11-repeat-2":[15,85],
 "nav-2-11-repeat-3":[60,79],
 "nav-2-11-repeat-4":[30],
 "nav-2-11-repeat-5":[19],
 "nav-2-11-smooth-1":[0,20,40,75],
 "nav-2-11-smooth-2":[10,30,50,57]
}
def digest(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
dest=Path("spark-samples24.zip")
data=dict(frames=[],sources={})
def put(z,path,payload):z.writestr(zipfile.ZipInfo(path,(2026,12,20,0,0,0)),payload)
with zipfile.ZipFile(dest,"w") as out:
    for label,indices in sources.items():
        p=base/("REFe-"+label+".zip")
        with zipfile.ZipFile(p) as z:
            m=json.loads(z.read('manifest.json'))
            data['sources'][label]=dict(sha256=digest(p),rig=m['rig'])
            keys=[c['name'] for c in m['rig']]
            assert keys==['CAM_F0','CAM_L0','CAM_R0','CAM_B0']
            frames=[f for f in m['frames'] if all(n in f['paths'] for n in keys)]
            last=None
            repeats=0
            for i,f in enumerate(frames):
                payload=[z.read(f['paths'][n]) for n in keys]
                now=[hashlib.sha256(b).hexdigest() for b in payload]
                repeats+=int(now==last)
                last=now
                if i not in indices:continue
                paths={n:f"{len(data['frames'])}/{n}.jpg" for n in keys}
                for n,b in zip(keys,payload):put(out,paths[n],b)
                data['frames'].append(dict(source=label,tick=f["tick"],t_us=f["t_us"],ego=f["ego"],nav=f["nav"],paths=paths))
            data['sources'][label].update(complete_frames=len(frames),adjacent_identical_jpeg_sets=repeats)
            print(label,len(frames),repeats)
    assert len(data['frames'])==40
    put(out,"manifest.json",json.dumps(data,separators=(',',':')))
print(dest,dest.stat().st_size,digest(dest))

