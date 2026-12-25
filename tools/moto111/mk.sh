#!/bin/bash
# mk.sh key outname : build + shots
cd "${MOTO_WORK:?working folder with motoscripts/ (this folder) and moto/cfg.json}"
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"; S="$MOTO_WORK"
k=$1;n=$2;views=${3:-side,q34,front,rear}
python -I -c "import json;json.dump(json.load(open('moto/cfg.json'))['$k'],open('moto/cfg_$k.json','w'))"
u=$(python -I -c "import json;print(json.load(open('moto/cfg_$k.json'))['uid'])")
"$B" -b --python motoscripts/build.py -- --cfg $S/moto/cfg_$k.json --key $k --src $S/moto/glb/$u.glb --out $S/moto/out/$n.raw.glb $PROBE 2>&1 | grep -E "moto\]|Error|Traceback|line " | grep -v materials
export TANI_MODULES="$S/cars/npm/node_modules"; node motoscripts/opt.mjs moto/out/$n.raw.glb moto/out/$n.glb $OPTARGS
export TANI_MODULES="$S/npm/node_modules"
timeout 110 node motoscripts/studio.mjs $S/moto/shots $S/moto/out $n $views '{"marks":true}'
