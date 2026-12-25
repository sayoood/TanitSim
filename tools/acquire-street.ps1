$ProgressPreference='SilentlyContinue'
$ErrorActionPreference='Stop'
$materials=Join-Path $PSScriptRoot '..\references\materials'
New-Item -ItemType Directory -Force -Path $materials | Out-Null
foreach($id in @('asphalt_07','asphalt_01','concrete_pavement')){
 $source=Invoke-RestMethod -Uri "https://api.polyhaven.com/files/$id" -Headers @{'User-Agent'='TaniWorld-LocalResearch/0.23'} -TimeoutSec 20
 foreach($label in @('Diffuse','nor_gl','Rough')){
  $file=$source.$label.'2k'.jpg
  if($null -eq $file){Write-Host $id $label 'not found';continue}
  if($file.url -notlike 'https://dl.polyhaven.org/file/ph-assets/Textures/*'){throw 'Unexpected file host'}
  $out=Join-Path $materials ($id+'_'+$label+'.jpg')
  if(!(Test-Path -LiteralPath $out)){
   Invoke-WebRequest -UseBasicParsing -Uri $file.url -OutFile $out -TimeoutSec 45
  }
  if((Get-Item -LiteralPath $out).Length -ne $file.size){throw 'File length mismatch'}
  if($file.md5 -and (Get-FileHash -LiteralPath $out -Algorithm MD5).Hash -ne $file.md5){throw 'Asset integrity check failed'}
  Write-Host $id $label $file.size (Get-FileHash -LiteralPath $out).Hash
 }
}
