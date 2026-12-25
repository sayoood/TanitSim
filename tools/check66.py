"""Image-level checks on the six sets of lights rendered in Chrome.

The masks here are fixed sensor regions selected from the camera setup. Neither
actor logic nor shader state supplies the pass/fail decision.
"""
from pathlib import Path
import numpy as np
from PIL import Image
import json
folder=Path('comparison66')
def read(name):
 with Image.open(folder/(name+'.jpg')) as f:
  assert f.size==(1280,720)
  return np.asarray(f).astype(np.int16)
lights=[]
for i in range(6):
 off=read(f'fleet-{i}-0-on')
 stop=read(f'stop-{i}')
 d=stop-off
 r=d[:,:,0]
 # Lower pair is mounted on the quarter panels. The third lamp in the
 # five glazed models is visible near the middle of the rear glass.
 left=r[315:505,300:546]
 right=r[315:505,734:980]
 center=r[225:365,535:745]
 b=dict(model=i,left_red=int((left>60).sum()),right_red=int((right>60).sum()),center_red=int((center>60).sum()))
 assert min(b['left_red'],b['right_red'])>50,b
 if i<5:assert b['center_red']>50,b
 for side in ['left','right']:
  delta=read(f'{side}-{i}')-stop
  mask=delta[315:525,290:990,1]>50
  counts=[int(mask[:,:350].sum()),int(mask[:,350:].sum())]
  b[side+'_amber']=counts
  if side=='right':counts=counts[::-1]
  assert counts[0]>35 and counts[1]<counts[0]*.05,b
 lights.append(b)
 print(b)
Path('evidence/lamps66.json').write_text(json.dumps(lights,indent=2))
