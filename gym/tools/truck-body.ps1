# Hall 5: hands and feet practise in live traffic, in the driver places between car and truck. Then every result is tested in five cabs.
#   powershell -File gym/tools/truck-body.ps1 -Out <folder> -Cabs <folder of truck-family.py> -Look <looking brain> [-Seconds 900 | -Iters 2000] [-Threads 3] [-Set 'name:keys|name:keys']
# morph=1: from the seat of the car to the seat of the truck in eight steps; cab=8: the seat of the truck from the first moment. still=1: the scales of the inputs stay those of the car
# anchor, bc, teacher: hold near the hands and feet of the car driver, full in the car, none in the truck; anchor is the power with which it falls in between. Without the hold the skill of the car suffers; bc=2 or anchor=1 hold the truck back. {body} stands for the file of the car driver
# late: the seat of the truck is reached after this share of the practice at the latest. With .5 the forces of a real truck were not learned well enough
# Iters: a fixed amount of practice (one step is 1152 robots x 24 decisions of 0.02 s) instead of a fixed time: every seed gets the same, whatever else the computer does
# mix: share of the drives in which another vehicle of the family answers to the same wheel and pedals
param([Parameter(Mandatory)][string]$Out, [Parameter(Mandatory)][string]$Cabs, [Parameter(Mandatory)][string]$Look, [string]$Body = '', [int]$Seconds = 900, [int]$Iters = 0, [int]$Threads = 3, [int]$Seed = 1,
  [string]$Set = 'morph:morph=1 still=1 late=.35 anchor=3 bc=.5 teacher={body}|plain:cab=8 still=1', [string]$Test = '0,2,4,6,8', [string]$Common = 'envs=1152 parts=36 horizon=75 stagger=1 mix=.6 epochs=1 std=.22 stdend=.1 lr=4e-5 kl=.012 print=20 iters=1000000')
$here = Split-Path -Parent $MyInvocation.MyCommand.Path; if (-not $Body) { $Body = Join-Path $here '..\..\public\look-body.bin' }; $Body = (Resolve-Path $Body).Path; New-Item -ItemType Directory -Force $Out | Out-Null; Set-Location $Out
$exe = "truck-car-$Seed.exe"; Copy-Item (Join-Path $here '..\bin\truck-car.exe') $exe -Force; $place = "$Cabs\cab-0\car.bin $Cabs\cab-0\plans.bin"; $live = "cabs=$Cabs look=$Look only=2"
$end = if ($Iters) { "iters=$Iters" } else { "seconds=$Seconds" }; $names = @(); $ps = foreach ($s in $Set.Split('|')) { $n, $k = $s.Split(':', 2); $k = $k.Replace('{body}', $Body); $n = "$n-$Seed"; $names += $n; $from = if ($k -match 'fresh=1') { '' } else { "resume=$Body" }
  $p = Start-Process ".\$exe" -ArgumentList "train $place $n.bin $live $from $k $Common threads=$Threads $end seed=$Seed log=$n.jsonl" -NoNewWindow -PassThru -RedirectStandardOutput "$n.txt"; $null = $p.Handle; $p }
foreach ($p in $ps) { $p.WaitForExit() }
# drives of 75 s: a truck often reaches the turn itself only after half a minute. With the 25 s of hall 4 the robot never practised the large movements of the wheel and lost it there
# test: 1056 drives of 75 s in every cab, without trying things out. Three tests side by side
$jobs = foreach ($n in $names) { foreach ($c in $Test.Split(',')) { , @($n, $c) } }; $run = @(); foreach ($j in $jobs) { while (@($run | Where-Object { -not $_.p.HasExited }).Count -ge 3) { Start-Sleep -Milliseconds 300 }
  $f = "ev-$($j[0])-$($j[1])"; $p = Start-Process ".\$exe" -ArgumentList "eval $place - $live resume=$($j[0]).bin cab=$($j[1]) envs=1056 parts=22 horizon=75 threads=2 seed=77" -NoNewWindow -PassThru -RedirectStandardOutput "$f.txt"; $null = $p.Handle; $run += [pscustomobject]@{ p = $p; f = $f } }
foreach ($r in $run) { $r.p.WaitForExit(); '{0,-14} {1}' -f $r.f, (Get-Content "$($r.f).txt" -TotalCount 1) }
exit 0
