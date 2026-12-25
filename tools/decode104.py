"""Decode both final streams. Measure programme loudness after AAC."""
import json,re,subprocess
from pathlib import Path
out=[]
for variant in ('','-720p'):
    p=Path('evidence/TaniWorld-Business'+variant+'.mp4')
    r=subprocess.run(['ffmpeg','-hide_banner','-xerror','-nostats','-progress','pipe:1','-i',str(p),'-map','0:v:0','-map','0:a:0','-vf','null','-af','ebur128=peak=true:framelog=verbose','-f','null','-'],capture_output=True,check=True)
    stats=r.stderr.decode(errors='replace').split('Summary:')[-1]
    result=dict(file=str(p),frames=int(re.findall(r'(?m)^frame=(\d+)',r.stdout.decode())[-1]),
                loudness_LUFS=float(re.search(r'I:\s+(-?[\d.]+) LUFS',stats)[1]),
                peak_dBFS=float(re.search(r'Peak:\s+(-?[\d.]+) dBFS',stats)[1]))
    assert result['frames']==13680 and -19 < result['loudness_LUFS'] < -13 and result['peak_dBFS']<0
    out.append(result)
    print(result,flush=True)
Path('evidence/decode104.json').write_text(json.dumps(out,indent=2)+'\n')
