$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$folder=Join-Path $PSScriptRoot '..\references\props'
New-Item -ItemType Directory -Force -Path $folder | Out-Null
$ids=@('concrete_road_barrier_02','fire_hydrant','modular_chainlink_fence','modular_electricity_poles','painted_wooden_bench','power_box_01','shrub_01','shrub_03','street_lamp_02','grass_medium_01','planter_box_02','rock_07','tree_small_02')
function Save-PolyHavenAsset([string]$root,[string]$name,$remote){
 if ($remote.url -notlike 'https://dl.polyhaven.org/file/ph-assets/Models/*' -or $name -notmatch '^(textures/)?[A-Za-z0-9_-]+\.(jpg|png|gltf|bin)$'){throw "Unexpected asset path $name"}
 $to=Join-Path $root $name
 if ((Test-Path -LiteralPath $to) -and (Get-Item -LiteralPath $to).Length -eq $remote.size){return}
 Invoke-WebRequest -Uri $remote.url -OutFile $to -TimeoutSec 90
 if ((Get-Item -LiteralPath $to).Length -ne $remote.size){throw "Incomplete transfer $name"}
}
foreach($id in $ids){
 try{
 $src=Invoke-RestMethod -Uri "https://api.polyhaven.com/files/$id" -Headers @{'User-Agent'='TaniWorld-LocalResearch/0.1'} -TimeoutSec 15
 $pkg=$src.gltf.'1k'.gltf
 $root=Join-Path $folder $id
 New-Item -ItemType Directory -Force -Path (Join-Path $root 'textures') | Out-Null
 Save-PolyHavenAsset $root "$id.gltf" $pkg
 foreach($entry in $pkg.include.psobject.Properties){Save-PolyHavenAsset $root $entry.Name $entry.Value}
 Write-Host "Acquired $id"
 }catch{Write-Host $id $_.Exception.Message}
}

