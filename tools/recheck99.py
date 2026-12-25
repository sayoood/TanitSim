"""Re-evaluate the exact installed drive's archived JPEGs in the unchanged native planner."""
import json
import zipfile
import refe
from packets99 import ev, digest

source=ev/'fusion99-installed-1.zip'
assert refe.PROFILE=='reference' and __debug__
with zipfile.ZipFile(source) as z:
    meta=json.loads(z.read('manifest.json'))
    assert meta['engine']=='fp32-fused'
    used=[f for f in meta['frames'] if f.get('result')]
native=refe.offline(source)
assert len(used)==len(native)==31
rows=[]
for f,p in zip(used,native,strict=True):
    control=f['result']
    assert p['plan']['t_us']==control['plan']['t_us']==f['t_us']
    assert all(p[k]==control[k] for k in ('steer','brake','throttle'))
    for key in ('trajectory','index','tracker','wheelbase_m','ddc','predicted_score'):
        assert p['plan'][key]==control['plan'][key], (f['tick'],key)
    rows.append(dict(tick=f['tick'],native=p))
(ev/'recheck99.json').write_text(json.dumps(dict(source=digest(source),rows=rows),indent=2)+'\n')
print('Recorded choices, selected path, score, DDC and controls matched for',len(rows),'observations')
