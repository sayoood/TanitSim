$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$folder=Join-Path $PSScriptRoot '..\references\mint'
New-Item -ItemType Directory -Force -Path $folder | Out-Null
$ids=@('man-in-shorts','indian-businessman-in-suit','chinese-man-in-casual-clothes','female-office-worker','man-in-jeans')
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
