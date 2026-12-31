#!/bin/sh
# Builds the one real model two ways: for the test runs (ions.so) and for the control room (web/src/physics/ions.wasm.ts).
# The same maths flags go to both, so the same seed gives the same digits. That is tested in web/test/real.test.ts.
set -e; cd "$(dirname "$0")"
SAME="-O3 -ffp-contract=off -fno-math-errno -Wno-pass-failed"
clang $SAME -march=native -shared -fPIC -fvisibility=hidden ions.c -o ions.so -lm
clang $SAME -ffast-math -march=native -shared -fPIC -fvisibility=hidden tip.c -o tip.so -lm   # step 6, the tipping engine
[ "$1" = web ] || exit 0
clang $SAME --target=wasm32 -msimd128 -nostdlib -Wl,--no-entry -Wl,--export-memory -Wl,--initial-memory=16777216 ions.c -o ions.wasm
printf '// Made by model/build.sh from model/ions.c. Do not edit.\nexport const WASM = "%s"\n' "$(base64 -w0 ions.wasm)" > ../web/src/physics/ions.wasm.ts
rm ions.wasm
