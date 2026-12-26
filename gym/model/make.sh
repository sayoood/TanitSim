#!/bin/sh
# model files for the engine: g1.bin (arrays), g1.json (geometry, names, rest posture of the engine).  ROBOTS=<unitree_ros/robots> OUT=<folder> PY=<python with mujoco, ziglang>
set -e
cd "$(dirname "$0")"; $PY build_model.py --robots "$ROBOTS" --out "$OUT/model" ${PNG:+--png "$PNG"}; cd ../engine; $PY -m ziglang c++ -std=c++20 -O2 -ffast-math -march=${ARCH:-alderlake} -DW=8 -w info.cpp -o "$OUT/info.exe"; "$OUT/info.exe" "$OUT/model/g1.bin" > "$OUT/info.json"
$PY -c "import json,sys;a=json.load(open(sys.argv[1]));b=json.load(open(sys.argv[2]));b.update(a);json.dump(b,open(sys.argv[2],'w'),indent=1)" "$OUT/info.json" "$OUT/model/g1.json"
