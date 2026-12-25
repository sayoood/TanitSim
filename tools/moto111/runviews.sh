#!/bin/bash
cd "${MOTO_WORK:?working folder with motoscripts/ (this folder) and moto/cfg.json}"
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"; S="$MOTO_WORK"
for k in "$@"; do
 python -I -c "import json;json.dump(json.load(open('moto/cfg.json'))['$k'],open('moto/cfg_$k.json','w'))"
 u=$(python -I -c "import json;print(json.load(open('moto/cfg_$k.json'))['uid'])")
 "$B" -b --python motoscripts/view.py -- --cfg $S/moto/cfg_$k.json --key $k --out $S/moto/views --src $S/moto/glb/$u.glb 2>&1 | grep -E "moto\]|Error|Traceback"
 for v in s t f; do venv/Scripts/python.exe -I motoscripts/grid.py moto/views/${k}_$v.png moto/views/${k}_g$v.jpg $v; done
done
