"""Quantify decoded lamp visibility on registered actor pixels only."""
import io
import json
import zipfile
from pathlib import Path
import hashlib
import sys
import numpy as np
from PIL import Image

def measure(tag='full'):
    directory = Path('evidence')
    base = directory / ('rear86-'+tag)
    raw = base.with_suffix('.zip').read_bytes()
    meta = json.loads(base.with_suffix('.json').read_text())
    out = []
    assert not meta['errors']
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        def array(name):
            return np.asarray(Image.open(io.BytesIO(z.read(name))), dtype=np.int32)
        for row in meta['rows']:
            ident, d = row['id'], row['d']
            prefix = f'{ident}-{d}-'
            ids = array(prefix+'ids.png')
            mask = ids == (ident+1)
            assert int(mask.sum()) == row['pixels']
            assert array(prefix+'z.png')[mask].min() > 0
            c = dict(id=ident,d=d)
            for version in ('old','new'):
                def read(mode):
                    return array(prefix+mode+'-'+version+'.jpg')[mask]
                tail, stop = read('run'), read('brake')
                def red(x):
                    return x[:,0]-np.maximum(x[:,1],x[:,2])
                def mass(x):
                    return int(np.maximum(0,red(x)-25).sum())
                # Restrict the brightness increment to red pixels in either pose.
                # Includes clipped red LEDs, which brighten in green and blue too.
                active = np.maximum(red(tail),red(stop)) > 25
                delta = (stop-tail)[active].sum(axis=1)
                result = dict(red_excess=mass(tail),stop_gain=int(delta.sum()),
                              stop_pixels=int((delta>80).sum()))
                if d in (6,24):
                    for mode in ('front','day'):
                        assert z.read(prefix+mode+'-old.jpg') == z.read(prefix+mode+'-new.jpg')
                    day = read('day-brake')-read('day')
                    result['day_change'] = int(np.abs(day).sum())
                    result['amber_change'] = int(np.abs(read('turn')-stop).sum())
                c[version] = result
            out.append(c)
    results = dict(sha256=hashlib.sha256(raw).hexdigest(),rows=out)
    return results

if __name__ == '__main__':
    tag = 'installed' if '--installed' in sys.argv else 'full'
    data = measure(tag)
    dest = Path('evidence') / ('rear86-measures-'+tag+'.json')
    if '--write' in sys.argv:
        dest.write_text(json.dumps(data,indent=2))
    else:
        assert data == json.loads(dest.read_text())
    for k in ['red_excess','stop_gain','stop_pixels']:
        ratios = [r['new'][k]/max(1,r['old'][k]) for r in data['rows']]
        print(k, 'min',round(min(ratios),2),'median',round(np.median(ratios),2),'improved',sum(x>1 for x in ratios))
        print([(r['id'],r['d'],r['old'][k],r['new'][k]) for r,x in zip(data['rows'],ratios) if x<=1][:8])
