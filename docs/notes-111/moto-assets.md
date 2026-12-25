# Moto 0.111: asset register
Source: Objaverse 1.0 (Hugging Face `allenai/objaverse`, Sketchfab uploads). Only entries whose metadata licence is `by` (CC-BY 4.0) are used; no game rips, no nc/nd/sa.
Credit line to show in the product: "3D vehicle and helmet models via Objaverse / Sketchfab, licensed CC-BY 4.0 by the authors listed in docs/notes-111/moto-assets.md".
Downloaded unauthenticated with User-Agent asset-fetch/1.0, rebuilt with Blender 5.2 (orientation, scale, axle and steering split, empties, material classes) and meshoptimizer (weld, simplify, quantise). The sha256 is the first 16 hex digits of the shipped file.
Logos: separate logo meshes were dropped (Vespa); brand marks in the NR750 texture atlas were painted out; the CB750 and e-scooter carry none.

| file | model | author | licence | source | id | size | tris | sha256 (16) |
|---|---|---|---|---|---|---|---|---|
| moto-naked.glb | Honda CB 750 F Super Sport 1970 | Alex.Ka. | CC-BY 4.0 | https://sketchfab.com/3d-models/f121301624174b179ca4d50158797b03 | objaverse f121301624174b179ca4d50158797b03 | 1.23 MB | 36.9k | 57fad829d0a70296 |
| moto-sport.glb | Honda NR750 1994 | Comrade1280 | CC-BY 4.0 | https://sketchfab.com/3d-models/89a79e0a3c334b23830561961f9644c8 | objaverse 89a79e0a3c334b23830561961f9644c8 | 1.43 MB | 38.1k | a2b3d11b0396f47a |
| moto-scooter.glb | Vespa SS180 v091 | graphix | CC-BY 4.0 | https://sketchfab.com/3d-models/eada9dfb586b4f638282935c0eacc963 | objaverse eada9dfb586b4f638282935c0eacc963 | 0.94 MB | 37.8k | cb426b0535afbca5 |
| moto-escooter.glb | Delivery Electric Scooter | Neakster | CC-BY 4.0 | https://sketchfab.com/3d-models/65e88714036047dfbab7ef981e670b63 | objaverse 65e88714036047dfbab7ef981e670b63 | 1.39 MB | 38.4k | 23bf5d9fa57a87b3 |
| helmet-moto.glb | Elementza Bike Helmet | BasedOptimal | CC-BY 4.0 | https://sketchfab.com/3d-models/02cc6c3b10d14048b06a518bb6870c40 | objaverse 02cc6c3b10d14048b06a518bb6870c40 | 0.17 MB | 9.0k | 8f6ce31a7bb6bbea |
| helmet-bike.glb | Cycle Helmet | markchester | CC-BY 4.0 | https://sketchfab.com/3d-models/f46c25c369f547a8aac0a2907fd12ca2 | objaverse f46c25c369f547a8aac0a2907fd12ca2 | 0.19 MB | 9.9k | 66316337bcc03ae2 |

Not a source but changed: bike-city.glb (f22dd53851fa4d16) and bike-race.glb (da92082be7e63e69), pedal positions fixed (see moto.md).

## Rejected
- Harley Davidson Breakout (FWSean, CC-BY, objaverse 7d446ec9135c4e35892714d117b37268): looked fine but has alpha-card squares in the wheels; not finished, no cruiser shipped.
- Candidates with nc/nd/sa licences, game rips and toy-like models were skipped at listing time.
