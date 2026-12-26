#!/bin/sh
# Everything that depends on the shape of the driver place, in the right order. After this the policies must be trained again.
#   ROBOTS=<unitree_ros/robots> OUT=<work folder> PY=<python> BLENDER=<blender> sh gym/model/make-all.sh
set -e
cd "$(dirname "$0")/../.."; BLENDER=${BLENDER:-"/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"}
sh gym/model/make.sh > "$OUT/make.txt"; tail -3 "$OUT/make.txt"
$PY gym/model/pose.py "$ROBOTS" "$OUT/model/g1.json" "$OUT/model/pose.json"
$PY gym/model/robot_mesh.py --robots "$ROBOTS" --out public/gym-g1.glb
"$BLENDER" --background --python gym/model/driver_place.py -- "$OUT/model/g1.json" public/gym-place.glb 2>&1 | grep -E "^part|^low|^file|Error" 
$PY gym/model/bake_ao.py "$OUT/model/g1.json" "$OUT/model/pose.json" public/gym-g1.glb public/gym-place.glb public/gym-shadow.png
node --import ./tools/test-scene.mjs gym/tools/pack-model.mjs "$OUT/model/g1.json" "$OUT/model/drives-list.json" public/gym-model.js
cp "$OUT/model/g1.bin" public/gym-g1.bin; cp "$OUT/model/drives.bin" public/gym-drives.bin
