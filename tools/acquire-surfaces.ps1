$ProgressPreference='SilentlyContinue'
$ErrorActionPreference='Stop'
$folder=Join-Path (Split-Path -Parent $PSScriptRoot) 'references\surfaces'
New-Item -ItemType Directory -Force -Path $folder |Out-Null
$zip=Join-Path $folder 'AsphaltDamageSet001_2K-JPG.zip'
if(!(Test-Path -LiteralPath $zip)){
 Invoke-WebRequest -UseBasicParsing -Uri 'https://ambientcg.com/get?file=AsphaltDamageSet001_2K-JPG.zip' -OutFile $zip -TimeoutSec 85
}
$source=[IO.Compression.ZipFile]::OpenRead($zip)
try{
 foreach($name in @('Color','Opacity','NormalGL','Roughness')){
  $from=$source.GetEntry("AsphaltDamageSet001_2K-JPG_$name.jpg")
  if($from.Length -gt 5242880){throw 'Unexpected file size'}
  [IO.Compression.ZipFileExtensions]::ExtractToFile($from,(Join-Path $folder "damage_$name.jpg"),$true)
 }
}finally{$source.Dispose()}
foreach($id in @('water_manhole_cover','road_damaged_clean')){
 $src=Invoke-RestMethod -Uri "https://api.polyhaven.com/files/$id" -Headers @{'User-Agent'='TaniWorld-LocalResearch/0.11'} -TimeoutSec 20
 foreach($k in @('Diffuse','nor_gl','arm')){
  $remote=$src.$k.'1k'.jpg
  if ($remote.url -notlike 'https://dl.polyhaven.org/file/ph-assets/*'){throw 'Invalid remote'}
  $out=Join-Path $folder ($id+'_'+$k+'.jpg')
  if(!(Test-Path -LiteralPath $out)){
   Invoke-WebRequest -UseBasicParsing -Uri $remote.url -OutFile $out -TimeoutSec 45
  }
  if((Get-Item -LiteralPath $out).Length -ne $remote.size){throw 'File length mismatch'}
  Write-Host $id $k $remote.size
 }
}

$asset=Invoke-RestMethod -Uri "https://api.polyhaven.com/files/water_manhole_cover" -Headers @{'User-Agent'='TaniWorld-LocalResearch/0.11'} -TimeoutSec 20
$gltf=$asset.gltf.'1k'.gltf
foreach($item in @($gltf,$gltf.include.'water_manhole_cover.bin')){
 if ($item.url -notlike 'https://dl.polyhaven.org/file/ph-assets/Models/gltf/*'){throw 'Invalid remote'}
 $out=Join-Path $folder ([IO.Path]::GetFileName($item.url))
 if(!(Test-Path -LiteralPath $out)){
  Invoke-WebRequest -UseBasicParsing -Uri $item.url -OutFile $out -TimeoutSec 45
 }
 if((Get-Item -LiteralPath $out).Length -ne $item.size){throw 'File length mismatch'}
}

