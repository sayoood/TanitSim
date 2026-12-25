$ProgressPreference='SilentlyContinue'
$ErrorActionPreference='Stop'
$materials=Join-Path $PSScriptRoot '..\references\materials'
New-Item -ItemType Directory -Force -Path $materials | Out-Null
foreach($id in @('leafy_grass','concrete_wall_005','concrete_wall_009','concrete_wall_003','gravel_road','rocky_terrain_02','tree_bark_03','jolcham_oak_bark_01','sparse_grass','forrest_ground_01')){
 try{
  $source=Invoke-RestMethod -Uri "https://api.polyhaven.com/files/$id" -Headers @{'User-Agent'='TaniWorld-LocalResearch/0.7'} -TimeoutSec 20
  foreach($label in @('Diffuse')){
   $file=$source.$label.'2k'.jpg
   if($null -eq $file){Write-Host $id $label 'not found';continue}
   if($file.url -notlike 'https://dl.polyhaven.org/file/ph-assets/Textures/*'){throw 'Unexpected file host'}
   $out=Join-Path $materials ($id+'_'+$label+'.jpg')
   if(!(Test-Path -LiteralPath $out)){
    Invoke-WebRequest -UseBasicParsing -Uri $file.url -OutFile $out -TimeoutSec 45
   }
   if((Get-Item -LiteralPath $out).Length -ne $file.size){throw 'File length mismatch'}
   Write-Host $id $label $file.size
  }
 }catch{Write-Host $id $_.Exception.Message}
}


