# Road surfaces, vehicle tracks and display stalls

The [52-second road film](../evidence/TaniWorld-pavement.mp4) comes from WebGL. It advances the fixed simulation clock twice per movie frame and encodes H.264 at 1600 × 900, 30 fps. It shows the new materials and tracks. Use the independent wall-clock capture logs below for throughput.

| Start (s) | Camera | What to inspect |
|---:|---|---|
| 0 | Front | Longitudinal repairs, cast lid, abraded lane paint |
| 5 | Drone | Short patched stretches and concrete barriers at East Works |
| 10 | Front | Bridge formwork and joints on Palm Promenade |
| 16 | Cabin | Reflected light in the underpass |
| 22 | Front | Aggregate and paint at expressway speed |
| 27 | Front | Unmarked, narrow carriageway at Stone Lane |
| 32 | Drone | Vehicles negotiating the turn across earlier snow tracks |
| 40 | Front | Wet road and skywalk |
| 46 | Drone | Canal Passage at dusk in rain |

## What changes in the image

The [FHWA pavement distress guide](https://infopave.fhwa.dot.gov/InfoPave_Repository/Reports/C20/C20_30/05001.pdf#page=13) distinguishes longitudinal cracks, block and fatigue patterns, sealed joints and patches. These fail in different places and at different scales. The asphalt shader combines metric surface coordinates and world-space noise, wheel corridors, seam repair, coarse and fine damage masks, weather and light response. Painted geometry has an independent wear function. The material work runs in the existing road pass. It adds texture reads and arithmetic. Utilities and bridge structure add geometry.

The sources include [Poly Haven's damaged road](https://polyhaven.com/a/road_damaged_clean), [ambientCG's asphalt damage scan](https://ambientcg.com/view?id=AsphaltDamageSet001) and a [cast lid and frame](https://polyhaven.com/a/water_manhole_cover). See the [asset register](assets.md) for preparation. The 52 covers keep their original plan size. Their depth is halved for bedding in the existing flat surface. The lid peaks roughly 6.4 mm above the nominal asphalt. Drains have open slots over a dark backing. These features are visual. The vehicle model still assumes a smooth road.

[Central Boulevard at the same pose, previous version above](../evidence/paving-v10-v11.jpg) · [Lid close-up](../evidence/detail-0.jpg) · [Bridge inspection](../evidence/detail-4.jpg). Some close-ups use inspection views outside the standard camera rig. The bridge now has concrete texture, underside structure, lights and service details. At Orchard Circle a centerline transition now tapers to a single line and paint continues at the north seam.

The [paired measurements](../evidence/pavement-stats.json) check the same simulation time, weather and pose at 15 samples. For selected images, FFmpeg resizes to 810 × 384 and extracts an 8-bit grayscale crop at (315, 302), 180 × 66. The mean absolute intensity difference between horizontal or vertical neighbors describes small-scale variation. Standard deviation across the means of 12 × 11 tiles measures broader contrast.

| Camera view | Neighbor difference before | After |
|---|---:|---:|
| Central Boulevard | 0.36 | 0.90 |
| East Works | 0.44 | 0.99 |
| Market Crossing | 0.47 | 1.24 |

Central mean intensity rose from 81.2 to 86.7. Tile deviation increased from 1.68 to 2.77. A crop from the user's real-road reference at second 7 gave 122.7 and 1.72 for mean intensity and neighbor difference. The road in the simulation is still darker and smoother in this view. The camera, light, compression, shadows and road surfaces differ. These figures help tune rendering and do not measure transfer to real driving. The private footage stays out of the deliverable.

## Recording tracks

When snow is present, each 10 Hz row stores up to 18 nearby vehicle IDs, approximate rear-axle positions in centimeters, yaw in milliradians and half track in centimeters. The ego always gets a slot. Elevated vehicles are excluded. History spans six seconds. The browser rebuilds the two wheel paths per vehicle and breaks them at discontinuities. A lazily allocated 1024² texture covers a 100 m square. Its origin snaps to texels and the imprint fades toward its edges. Older general lane wear remains underneath. A stamp reduces visible snow. It does not simulate displaced slush, grip or gradual snowfall.

The start of each clip includes recent rows. Later samples carry only additions. The [12-second winter recording](../evidence/TaniWorld-tracks.zip) starts at tick 811 and ends at 1531. It stores 242 front and rear camera JPEGs, 241 state samples and 181 track rows. Track payloads take 43,199 JSON bytes in a 31,316,327-byte archive before accounting for field names and compression. [All 241 random seeks](../evidence/snow-audit.json) reproduced the original track histories. Six texture redraws matched byte for byte. At most nine pixels per image differed by one green-channel code in full redraws. At the six probes, removing the track texture changed between 12,117 and 39,460 green values by over five codes. Compare [tracks enabled](../evidence/snow-1297.jpg) and [the same state with tracks disabled](../evidence/snow-no-trails.jpg).

## Live performance

Chrome 158, RTX 4060 via ANGLE D3D11, Balanced, 1280 × 720 display, route pilot, 960 × 512 JPEGs at 10 Hz per camera. Cameras and renderer were warmed before measurement. Timing excludes initial load and final flush. Native REFe inference was off. The heap column covers sampled browser main-thread JS, excluding encoder worker and GPU. A real-time factor of 1 means one simulated second per wall second.

| Run | Images / expected | Display fps | Real-time factor | p95 / max interval (ms) | >50 ms | Peak heap (MiB) |
|---|---:|---:|---:|---:|---:|---:|
| [6 optical, 92 s](../evidence/continuous-optics-zone8-92.json) | 5502 / 5502 | 59.12 | 0.99599 | 33.4 / 388.7 | 5 | 217 |
| [6 optical, 93 s](../evidence/continuous-optics-zone8-93.json) | 5568 / 5568 | 59.17 | 0.99656 | 32.5 / 386.3 | 3 | 215 |
| [6 optical, 94 s after warm-up fix](../evidence/continuous-optics-zone8-94.json) | 5646 / 5646 | 59.86 | 0.99978 | 32.0 / 46.1 | 0 | 217 |
| [4 calibrated, winter, 61 s](../evidence/continuous-snow-calibrated-zone9-61.json) | 2444 / 2444 | 59.79 | 0.99973 | 26.2 / 191.1 | 1 | 215 |
| [4 calibrated, winter, 62 s with bus shaders primed](../evidence/continuous-snow-calibrated-zone9-62.json) | 2484 / 2484 | 59.79 | 0.99979 | 27.6 / 47.2 | 0 | 218 |

All counts use the simulated clock including the first frame. No timestamp errors or contacts were observed. The animation clock caps elapsed input at 200 ms, so severe stalls lose wall time. The 94 s test wrote 578,084,412 bytes in nine segments. Frame buffer backlog peaked at 11.25 MiB, down from 54.375 MiB in the second test. Final flush took 176 ms. The first winter run wrote 317,334,384 bytes in five segments.

A [synchronous diagnostic](../evidence/route-warmup.json) forced completion by reading a pixel. At tick 3434 the first display and HDR camera draws compiled four new shader programs and took 257 and 236 ms. At tick 4133 two more programs appeared and the passes took 208 and 168 ms. Small startup meshes now exercise those materials for both targets before driving. At the same positions, zero programs appeared, with 9.6 / 9.2 and 43.6 / 24.2 ms respectively. The latter still needs texture uploads. Startup in a fresh headless browser took about 16 seconds. These timings depend on driver cache and residency. The diagnostic serializes the GPU and measures different work than a normal display interval.


A separate [winter probe](../evidence/winter-warmup.json) recreated the 191 ms stall at tick 3048. A bus coming into range compiled three additional programs for destination panels, glass and trim. Two extra warm-up draws removed these compilations at that tick. The synchronized passes took 43.3 and 11.9 ms. In the 62 s repeat the actual interval at tick 3048 was 43.4 ms. That run loaded in about 17 seconds and took 317 ms to flush. Other shaders can still appear during driving. The repeat's 95th percentile also increased by 1.4 ms. Averages across short runs do not establish hard real-time guarantees.

All 57 automated checks passed. The main rendering limitations are the unfinished cross-street approaches, repeated storefronts, approximated light bounce, specular highlights on iron and the lack of displacement and water depth. Traffic collision fidelity is a separate concern. See the [review](review.md) for the discrepancy between the nominal roundabout envelope and the rendered body.

