#!/usr/bin/env bash
# C++ sorter -> WebAssembly -> src/real-order-wasm.js (the binary as text, so that every server can deliver it). Needs the Python package ziglang: PY=<python> real/wasm.sh
set -e; cd "$(dirname "$0")"; T="${TMPDIR:-/tmp}/tani-order.wasm"
"${PY:-python}" -m ziglang c++ -std=c++20 -target wasm32-freestanding -O3 -ffast-math -fno-exceptions -fno-rtti -msimd128 -mbulk-memory -nostdlib -Wl,--no-entry -Wl,--export-dynamic -Wl,--export=__heap_base -Wl,--initial-memory=2097152 -Wl,--max-memory=2147483648 cpp/order.cpp -o "$T"
node -e "const fs=require('fs'),b=fs.readFileSync(process.argv[1]);fs.writeFileSync('../src/real-order-wasm.js','// Made by real/wasm.sh from real/cpp/order.cpp: '+b.length+' bytes of WebAssembly with SIMD. Do not edit.\nexport default \''+b.toString('base64')+'\'\n');console.log(b.length,'bytes')" "$T"
