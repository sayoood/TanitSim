# Builds the five tasks in C++ and Blood as WebAssembly (and with "native" also as Windows libraries).
# ZIG = zig program (its Clang 22 is used), RES = folder with Clang's "include", BLOOD = blood program,
# BLOOD_CC / BLOOD_WASM_LD = real programs (no .cmd files) for clang and wasm-ld, see windows/wrap.c
cd "$(dirname "$0")"; : "${ZIG:?}" "${RES:?}"; mkdir -p out
CC="$ZIG clang --no-default-config -resource-dir $RES -std=c++20 -O3 -ffunction-sections -fno-exceptions -fno-rtti -ffreestanding"
CHECK="-ffp-contract=off -fsanitize=signed-integer-overflow,unsigned-integer-overflow,shift,integer-divide-by-zero -fsanitize-trap=all"
wasm(){ o=$1; shift; $CC -target wasm32-unknown-unknown -msimd128 -mbulk-memory -mmutable-globals -msign-ext -mnontrapping-fptoint "$@" -c kern.cpp -o out/$o.o && $ZIG wasm-ld --no-entry --export-dynamic --export=__heap_base --initial-memory=268435456 -z stack-size=1048576 --strip-all out/$o.o -o out/$o.wasm; }
wasm cpp -ffp-contract=off; wasm cpp_lto -ffp-contract=off -flto=thin; wasm cppfast -ffast-math; wasm cppchk $CHECK
# -target ...-msvc needs only link files: windows/import-libs.py and windows/start.c make them, or Microsoft's build tools bring them (LIB)
dll(){ o=$1; shift; $CC -target x86_64-pc-windows-msvc -march=x86-64-v3 -fno-stack-protector "$@" -c kern.cpp -o out/$o.obj && $ZIG lld-link -dll -noentry -nodefaultlib -opt:ref out/$o.obj $(for f in k_order k_terrain k_terrain2 k_cars k_policy k_policy4 k_policy8 k_contacts; do echo -export:$f; done) vcruntime.lib -out:out/$o.dll; }
if [ "$1" = native ]; then dll cpp -ffp-contract=off; dll cppfast -ffast-math; dll cppchk $CHECK; fi
[ -n "$BLOOD" ] || exit 0
cd blood; for l in thin full; do "$BLOOD" build kern --target wasm32-unknown-unknown --emit cdylib --lto $l -o ../out/blood_$l.wasm; done
[ "$1" = native ] && "$BLOOD" build kern --emit cdylib -o ../out/blood.dll; exit 0
