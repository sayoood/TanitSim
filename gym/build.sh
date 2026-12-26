#!/bin/sh
# Builds the TanitGym engine. Needs only Python with the package "ziglang" (a complete C++ compiler, about 90 MB, no installation).
#   PY=<python> OUT=<folder> sh gym/build.sh [native|wasm|python|all]
set -e
cd "$(dirname "$0")/engine"
PY=${PY:-python}; OUT=${OUT:-../bin}; mkdir -p "$OUT"; F="-std=c++20 -O3 -ffast-math -fno-exceptions -fno-rtti -Wno-deprecated-enum-float-conversion -Wno-deprecated-anon-enum-enum-conversion -Wno-nan-infinity-disabled"
W=${1:-all}
if [ "$W" = python ]; then $PY -m ziglang c++ $F -march=${ARCH:-alderlake} -DW=8 -shared api.cpp -o "../python/tanitgym.dll"; rm -f ../python/*.pdb ../python/*.lib; exit; fi
if [ "$W" != wasm ]; then $PY -m ziglang c++ $F -march=${ARCH:-alderlake} -DW=8 main.cpp -lpsapi -o "$OUT/tanitgym.exe"; $PY -m ziglang c++ $F -march=${ARCH:-alderlake} -DW=8 carmain.cpp -lpsapi -o "$OUT/tanitcar.exe"; $PY -m ziglang c++ $F -march=${ARCH:-alderlake} -DW=8 -DSERVICE carmain.cpp -lpsapi -o "$OUT/tanitcharge.exe"; $PY -m ziglang c++ $F -march=${ARCH:-alderlake} -DW=8 lookmain.cpp -lpsapi -o "$OUT/tanitlook.exe"
# hall 5, the truck: the sources of hall 4 with other cabs and vehicles (-DHALL5); gym/tools/truck-build.ps1 builds the same on Windows without a shell
$PY -m ziglang c++ $F -march=${ARCH:-alderlake} -DW=8 -DHALL5 carmain.cpp -lpsapi -o "$OUT/truck-car.exe"; $PY -m ziglang c++ $F -march=${ARCH:-alderlake} -DW=8 -DHALL5 lookmain.cpp -lpsapi -o "$OUT/truck-look.exe"; fi
if [ "$W" != native ]; then
# halls 2 and 3 (car): the same two versions
for R in "+relaxed_simd:" ":-base"; do $PY -m ziglang c++ $F -target wasm32-freestanding -mcpu=generic+simd128${R%%:*}+bulk_memory -DW=${WW:-4} -nostdlib -Wl,--no-entry -Wl,--export-dynamic -Wl,--import-memory -Wl,-z,stack-size=1048576 -Wl,--strip-all carwasm.cpp -o "$OUT/tanitcar${R#*:}.wasm"; done
# hall 3, the integration hall: the same source with flap, plug and battery (-DSERVICE)
for R in "+relaxed_simd:" ":-base"; do $PY -m ziglang c++ $F -target wasm32-freestanding -mcpu=generic+simd128${R%%:*}+bulk_memory -DW=${WW:-4} -DSERVICE -nostdlib -Wl,--no-entry -Wl,--export-dynamic -Wl,--import-memory -Wl,-z,stack-size=1048576 -Wl,--strip-all carwasm.cpp -o "$OUT/tanitcharge${R#*:}.wasm"; done
$PY -m ziglang c++ $F -target wasm32-freestanding -mcpu=generic+simd128+relaxed_simd+bulk_memory -DW=${WW:-4} -nostdlib -Wl,--no-entry -Wl,--export-dynamic -Wl,--import-memory -Wl,-z,stack-size=1048576 -Wl,--strip-all wasm.cpp -o "$OUT/tanitgym.wasm"
# hall 4: the looking brain and the body together
for R in "+relaxed_simd:" ":-base"; do $PY -m ziglang c++ $F -target wasm32-freestanding -mcpu=generic+simd128${R%%:*}+bulk_memory -DW=${WW:-4} -nostdlib -Wl,--no-entry -Wl,--export-dynamic -Wl,--import-memory -Wl,-z,stack-size=1048576 -Wl,--strip-all lookwasm.cpp -o "$OUT/tanitlook${R#*:}.wasm"; done
for R in "+relaxed_simd:" ":-base"; do $PY -m ziglang c++ $F -target wasm32-freestanding -mcpu=generic+simd128${R%%:*}+bulk_memory -DW=${WW:-4} -DHALL5 -nostdlib -Wl,--no-entry -Wl,--export-dynamic -Wl,--import-memory -Wl,-z,stack-size=1048576 -Wl,--strip-all lookwasm.cpp -o "$OUT/truck-engine${R#*:}.wasm"; done
# the same without "relaxed" SIMD, for browsers that do not know it
$PY -m ziglang c++ $F -target wasm32-freestanding -mcpu=generic+simd128+bulk_memory -DW=${WW:-4} -nostdlib -Wl,--no-entry -Wl,--export-dynamic -Wl,--import-memory -Wl,-z,stack-size=1048576 -Wl,--strip-all wasm.cpp -o "$OUT/tanitgym-base.wasm"; fi
