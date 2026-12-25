param([switch]$ExtendedOnly)
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$folder=Join-Path $PSScriptRoot '..\references\mint'
New-Item -ItemType Directory -Force -Path $folder | Out-Null
$core=@('realistic-modern-car','black-car','luxury-station-wagon','white-delivery-van','cream-hatchback-car','brown-hatchback-car','walking-pedestrian-woman','walking-pedestrian-man','cyclist-riding-road-bike')
$extra=@('mini-excavator','dump-truck','land-surveyor','female-construction-worker','city-transit-bus','european-house','italian-stone-farmhouse','red-brick-cottage','old-farmhouse','electric-city-bus','date-palm-tree','palm-tree','boxwood-hedge-section','round-green-bush','green-garden-bush','boxwood-topiary-ball')
$ids=if($ExtendedOnly){$extra}else{$core+$extra}
foreach($slug in $ids){
 $file=Join-Path $folder ($slug+'.glb')
 if(Test-Path -LiteralPath $file){continue}
 try{
  $source='https://mint.gg/free-3d-models/'
  $listing=(Invoke-WebRequest -UseBasicParsing -Uri ($source+$slug) -TimeoutSec 30).Content
  $uri=$source+'download/'+$slug+'.glb'
  if(!$listing.Contains('CC0') -or !$listing.Contains($uri)){throw 'License or asset path not verified'}
  Invoke-WebRequest -UseBasicParsing -Uri $uri -OutFile $file -TimeoutSec 55
  $bytes=[System.IO.File]::ReadAllBytes($file)
  if([BitConverter]::ToUInt32($bytes,0) -ne 0x46546c67 -or [BitConverter]::ToUInt32($bytes,8) -ne $bytes.Length){throw 'GLB validation failed'}
  Write-Host $slug $bytes.Length
 }catch{Write-Host $slug $_.Exception.Message}
}
