"""Evaluate left and right indicators and night beams from saved sensor pixels."""
import numpy as np,json,hashlib
from PIL import Image
from pathlib import Path
src=Path('comparison68')
base=json.loads((src/'base.json').read_text())
ev=Path('evidence')
test=json.loads((ev/'lights68.json').read_text())
assert len(base['rows'])==len(test['rows'])==60
assert base['info']['build']=='TaniWorld 0.66.0' and test['info']['build']=='TaniWorld 0.68.0'
assert not test['errors'] and not base['errors']
out={'rgb_difference':[],'matched':0,'depth_changed':[],'instance_changed':[],'lights':[]}
def load(i,name,suffix='new'):
 path=src/f'{name}-{i}-{suffix}.jpg'
 with Image.open(path) as image:
  assert image.size==(960,512)
  return np.asarray(image).astype(np.int16)
for a,b in zip(base['rows'],test['rows']):
 assert (a['i'],a['mode'])==(b['i'],b['mode'])
 assert b['new']['changedOwner']==b['new']['unlabelled']==0
 for tag in ['new','old']:
  f=src/('{}-{}-{}.jpg'.format(b['mode'],b['i'],tag))
  assert hashlib.sha256(f.read_bytes()).hexdigest()==b[tag]['rgb']
 for k in ['rgb','depth','instance']:
  if k=='rgb' and a['ref'][k]!=b['old'][k]:
   d=np.abs(load(b['i'],b['mode'],'old')-load(b['i'],b['mode'],'ref'))
   out['rgb_difference'].append([b['i'],b['mode'],int((d.max(2)>0).sum()),int(d.max())])
  else:assert a['ref'][k]==b['old'][k],(a['i'],a['mode'],k)
  if b['mode']=='stock':assert b['new'][k]==b['old'][k]
  if k!='rgb' and b['new'][k]!=b['old'][k]:out[k+'_changed'].append([b['i'],b['mode']])
 out['matched']+=int(a['ref']['rgb']==b['old']['rgb'])
assert not out['instance_changed']
out['depth_pixels']=[b['new']['changed'] for b in test['rows'] if b['new']['changed']]
assert len(out['depth_pixels'])==30 and max(out['depth_pixels'])<4000
assert all(mode in ['left','right','night','nightturn','nightglare'] for _,mode in out['depth_changed'])
for i in range(6):
 item={'i':i}
 for key,source in [('right','day'),('left','day'),('nightturn','night')]:
  before=load(i,source)[202:391,176:784]
  after=load(i,key)[202:391,176:784]
  amber=(after[:,:,0]-before[:,:,0]>55)&(after[:,:,0]-after[:,:,2]>76)&(after[:,:,1]>56)
  # A vehicle facing CAM_F0 has its right lamp on image left.
  counts=[int(amber[:,:304].sum()),int(amber[:,304:].sum())]
  item[key]=counts
  if key=='left':counts=counts[::-1]
  assert counts[0]>35 and counts[1]<.04*counts[0],(i,key,counts)
 for key in ['night','nightglare']:
  image=load(i,key)
  lamps=[image[220:377,x:x+145] for x in (179,636)]
  counts=[int((np.min(m,axis=2)>218).sum()) for m in lamps]
  item[key]=counts
  assert min(counts)>40,(i,key,counts)
  def clip(frame):return int((frame[180:472,185:775,:].min(2)>=250).sum())
  item[key+'_clipped_pixels']=[clip(load(i,key,'old')),clip(image)]
 out['lights'].append(item)
 print(item)
out['timing']={}
for on in [False,True]:
 ms=[t['ms'] for t in test['timing'] if t['on']==on]
 assert len(ms)==28
 out['timing']['new' if on else 'old']=dict(n=len(ms),median=float(np.median(ms)),p95=float(np.percentile(ms,95)))
print(out['matched'],len(out['depth_changed']),len(out['instance_changed']),out['timing'])
(ev/'checks68.json').write_text(json.dumps(out,indent=2))
