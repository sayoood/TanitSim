# Hall 5: one round of the comparison, three trainings of the looking brain side by side, then the test in nine vehicles.
#   powershell -File gym/tools/truck-train.ps1 -Out <folder> -Car <widened brain of the car> -Python <python.exe> -Seed 1 [-Million 60] [-Threads 2] [-Kinds morph,plain,scratch] [-More 'sharp=1']
# morph: from the car to the truck in small steps, starting with the brain of the car; free: the same without the anchor; plain: the same brain, the road train from the first moment; scratch: the road train, starting from nothing
# anchor: how much the brain is held near the brain of the car. The hold is full in the car and falls to nothing in the road train. hold: million decisions in which only the critic learns
param([Parameter(Mandatory)][string]$Out, [Parameter(Mandatory)][string]$Car, [int]$Seed = 1, [double]$Million = 60, [int]$Threads = 2, [string]$Kinds = 'morph,plain,scratch', [string]$More = '', [string]$Python = 'python', [string]$Tag = '')
$here = Split-Path -Parent $MyInvocation.MyCommand.Path; $Car = (Resolve-Path $Car).Path; New-Item -ItemType Directory -Force $Out | Out-Null; Set-Location $Out
$exe = "truck-look$Tag-$Seed.exe"; Copy-Item (Join-Path $here '..\bin\truck-look.exe') $exe -Force      # an own copy, so that the program can be built again meanwhile
$base = "envs=1056 steps=64 epochs=2 threads=$Threads million=$Million gamma=.995 price=.05 price0=.5 price1=.8 lrtop=1e-3 kl=.012 lrend=6e-5 focus=.4 lasting=2 gomax=.4 pick=.01 fine=4 seed=$Seed print=60 $More"
$how = @{ morph = "morph=1 anchor=.1 hold=1.5 restd=.3 resume=$Car"; free = "morph=1 hold=1.5 restd=.3 resume=$Car"; plain = "veh=16 hold=1.5 restd=.3 resume=$Car"; scratch = 'veh=16' }
$ps = foreach ($k in $Kinds.Split(',')) { $n = "$k$Tag-$Seed"; $p = Start-Process ".\$exe" -ArgumentList "train $n.bin log=$n.jsonl $($how[$k]) $base" -NoNewWindow -PassThru -RedirectStandardOutput "$n.txt"; $null = $p.Handle; $p }
foreach ($p in $ps) { $p.WaitForExit() }
$list = @($Kinds.Split(',') | ForEach-Object { "$_$Tag-$Seed=$_$Tag-$Seed.bin" }); & $Python (Join-Path $here 'truck-eval.py') --exe ".\$exe" --out "ev$Tag-$Seed" --veh '0,4,8,12,16,17,18,19,20' --tries 2 $(if ($More) { '--more', $More }) @list
