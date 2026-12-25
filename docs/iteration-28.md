# Streets in autumn, at night and in snow

[Watch six driving sequences](../evidence/TaniWorld-seasons.mp4) · [Compare thirteen pairs of views](../evidence/TaniWorld-season-pairs.mp4)

The Barcelona and Paris drive and two winter references supplied with the project informed this pass. The aim was to reproduce observed street structure, the distribution of light and road wear while the car moves. Reference pixels, logos and video controls are absent from the new assets. Earlier [scan and road surface work](iteration-23.md) remains in use.

## Matching viewpoints

| Reference cue | Changes tested | Earlier view | Updated view |
| --- | --- | --- | --- |
| Overhanging plane trees, parking signs and grouped bins | Three branching forms with tapered forks. Foliage and shadows thin with season. Instances share trunk and street furniture geometry. | [Market](../evidence/light-26-market.jpg) | [Market](../evidence/light-28-market.jpg) |
| Ice warning on open motorway | Paired language and pictogram plates along the route, horizon haze and cloud variation | [Ice](../evidence/light-26-ice.jpg) | [Ice](../evidence/light-28-ice.jpg) |
| Amber street lamps, cooler headlights | Distance and direction attenuate light on pavement and trunks. Urban sky tint fades toward open country. | [Crossing](../evidence/light-26-crossing.jpg) | [Crossing](../evidence/light-28-crossing.jpg) |
| Snow-covered road with exposed wheel paths | Lane-relative melt and a wandering secondary rut, subdued markings, six seconds of tracked tire positions on moving sequences | [Vineyard](../evidence/light-26-powder.jpg) | [Vineyard](../evidence/light-28-powder.jpg) |
| Snow on city sidewalks | More coverage over paving, utility covers and distant foliage. Winter clips the near leaves before rasterization. | [City](../evidence/light-26-snow.jpg) | [City](../evidence/light-28-snow.jpg) |

The two [previous](../evidence/light-26.json) and [updated](../evidence/light-28.json) browser studies used matching poses and conditions across fourteen scenes. Still tests omit driven tire history. The [motion log](../evidence/seasonal-motion.json) accompanies 600 browser frames at 1280 × 800, including a caption strip. Each frame advances three fixed simulation ticks. The six five-second clips showed no contacts or emergency clamps. Video playback speed comes from the simulation clock.

## Tone check

The local sampling tool scaled each image to 400 × 224 and measured encoded RGB with luma weights 0.2126, 0.7152 and 0.0722. The interior covers x 17–382, y 26–187. A small near-road patch spans x 155–244, y 168–187. The reference camera and street differ from the simulator. The figures indicate brightness direction only.

| Scene | Previous median | Updated median | Reference median |
| --- | ---: | ---: | ---: |
| Market | 88 | 71 | 67 |
| Night crossing | 48 | 47 | 36 |
| Country snow | 143 | 200 | 174 |
| City snow | 120 | 176 | 160 |

The night patch changed from RGB 104, 103, 107 to 100, 87, 69 against 77, 70, 44. Snow now overshoots the reference across the frame while the city pavement stays darker than the near-road reference patch. [Reference measurements](../evidence/reference-tones.json) · [Browser measurements](../evidence/render-tones.json)

## Rendering cost

The first sequential run showed substantial variability. The [second test](../evidence/alternating-views.json) interleaved two browser tabs in AB, BA, BA, AB order using one Chrome session. Each group warmed 18 frames then timed 90, for 360 measured frames per build per view. The camera used Balanced at 1600 × 900. Readback occurred every sixth frame. JPEG, recording and REFe were excluded.

| Front view | Previous fps | Updated fps | Updated p95 of six-frame means |
| --- | ---: | ---: | ---: |
| Autumn | 128.13 | 122.86 | 10.62 ms |
| Clear motorway | 237.06 | 234.41 | 5.40 ms |
| Avenue at night | 135.00 | 127.17 | 9.68 ms |
| Snow in town | 139.67 | 128.05 | 9.22 ms |

Throughput declined 1.1–8.3% in this alternating sample. These short batches do not measure sustained four-camera performance. Reproduction tools are `tools/light-study.mjs`, `tools/alternating-views.mjs`, `tools/season-pairs.mjs` and `tools/seasonal-film.mjs`. Earlier-build comparisons use the development snapshot.

## Review

Review identified bright branches in rainy scenes and winter leaves that looked detached. The revision bounded light on bark, reduced distant foliage and removed near winter leaf cards. Repeated facades, visibly simple distant structures, uneven snow tone and the limited variety of road users remain apparent. A rail tram and the motorcycle traffic seen in the references remain future work. The photographs give useful targets but these measurements establish neither photorealism nor calibrated camera response.
