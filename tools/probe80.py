import numpy as np
import glob
import io, json, zipfile
from PIL import Image
def frames(name):
    if not name.replace("-","").isalnum(): raise ValueError("Invalid run name")
    for p in sorted(glob.glob('evidence/'+name+'-*.zip')):
        with zipfile.ZipFile(p) as z:
            m=json.loads(z.read('manifest.json'))
            for f in m['frames']:
                if not f.get('paths',{}).get('CAM_F0'):continue
                with Image.open(io.BytesIO(z.read(f['paths']['CAM_F0']))) as data:
                    yield np.asarray(data.convert('RGB')),m['rig'][0],f
