# Hall 5: builds the training programs and the engine for the browser, the compilers side by side. Run from anywhere:
#   powershell -File gym/tools/truck-build.ps1 [-Python <python with ziglang>] [-What look,car,wasm,plain,wasmplain]
# look: truck-look.exe, car: truck-car.exe, wasm: truck-engine.wasm and truck-engine-base.wasm for the browser (all with -DHALL5)
# plain: tanitlook.exe and tanitcar.exe, wasmplain: the browser engine of hall 4, all without the switch, to prove that halls 1 to 4 stay the same
param([string]$Python = 'C:\work\venv\Scripts\python.exe', [string]$What = 'look')
$root = Split-Path (Split-Path (Split-Path $MyInvocation.MyCommand.Path)); $src = Join-Path $root 'gym\engine'; $bin = Join-Path $root 'gym\bin'; New-Item -ItemType Directory -Force $bin | Out-Null
$flags = '-std=c++20 -O3 -ffast-math -fno-exceptions -fno-rtti -Wno-deprecated-enum-float-conversion -Wno-deprecated-anon-enum-enum-conversion -Wno-nan-infinity-disabled'
$native = '-march=native -DW=8 -lpsapi'; $web = '-target wasm32-freestanding -DW=4 -nostdlib -Wl,--no-entry -Wl,--export-dynamic -Wl,--import-memory -Wl,-z,stack-size=1048576 -Wl,--strip-all'
$fast = '-mcpu=generic+simd128+relaxed_simd+bulk_memory'; $base = '-mcpu=generic+simd128+bulk_memory'
$jobs = @(); foreach ($w in $What.Split(',')) { switch ($w) {
  'look' { $jobs += , @('lookmain.cpp', 'truck-look.exe', "$native -DHALL5") }
  'car' { $jobs += , @('carmain.cpp', 'truck-car.exe', "$native -DHALL5") }
  'plain' { $jobs += , @('lookmain.cpp', 'tanitlook.exe', $native); $jobs += , @('carmain.cpp', 'tanitcar.exe', $native) }
  'wasm' { $jobs += , @('lookwasm.cpp', 'truck-engine.wasm', "$web $fast -DHALL5"); $jobs += , @('lookwasm.cpp', 'truck-engine-base.wasm', "$web $base -DHALL5") }
  'wasmplain' { $jobs += , @('lookwasm.cpp', 'tanitlook.wasm', "$web $fast"); $jobs += , @('lookwasm.cpp', 'tanitlook-base.wasm', "$web $base") } } }
$run = foreach ($j in $jobs) { $log = Join-Path $bin ($j[1] + '.log'); $out = Join-Path $bin $j[1]; $p = Start-Process -FilePath $Python -ArgumentList "-m ziglang c++ $flags $($j[0]) $($j[2]) -o `"$out`"" -WorkingDirectory $src -NoNewWindow -PassThru -RedirectStandardError $log; $null = $p.Handle; [pscustomobject]@{ p = $p; name = $j[1]; log = $log } }
$bad = 0; foreach ($r in $run) { $r.p.WaitForExit(); "{0}: exit {1}" -f $r.name, $r.p.ExitCode; if ($r.p.ExitCode) { $bad = 1; Get-Content $r.log | Select-String 'error' -Context 0, 2 | Select-Object -First 14 | ForEach-Object { $s = "$_"; $s.Substring(0, [Math]::Min(600, $s.Length)) } } }
exit $bad
