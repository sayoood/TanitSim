#!/bin/bash
cd "${MOTO_WORK:?working folder with motoscripts/ (this folder) and moto/cfg.json}"
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"; S="$MOTO_WORK"
for k in "$@"; do
 python -I -c "import json;json.dump(json.load(open('moto/cfg.json'))['$k'],open('moto/cfg_$k.json','w'))"
 u=$(python -I -c "import json;print(json.load(open('moto/cfg_$k.json'))['uid'])")
 echo "== $k"; "$B" -b --python motoscripts/analyze.py -- --cfg $S/moto/cfg_$k.json --src $S/moto/glb/$u.glb 2>&1 | grep -E "tyre verts|rear|front|Error|Traceback|line "
done
