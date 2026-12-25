#!/bin/sh
# PY=<python with ziglang> OUT=<folder> sh gym/look/build.sh   ->  OUT/look.dll for gym/look/world.py (set LOOK_DLL)
cd "$(dirname "$0")" && $PY -m ziglang c++ -std=c++20 -O3 -ffast-math -march=alderlake -shared -Wno-nan-infinity-disabled -Wno-deprecated-enum-float-conversion -Wno-deprecated-anon-enum-enum-conversion look_api.cpp -o "$OUT/look.dll"
