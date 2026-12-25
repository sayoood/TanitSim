# Signs and signals

## 0.112
Cause of the mast in the middle of Little China: `load()` put the far mast `17+2*(arms-2)*2.5` m beyond the end of the arriving road, a fixed number that fell inside every junction wider than that.

What changed
- `src/signals112.js` (new): `signalPlan(net)` computes every mast, pole, head, pedestrian signal and button from the real junction (`j.shape.arms`, `net.pose`, `edges`, lane centres). US, CN and motorway-ramp junctions: mast on the right-hand pavement behind the crosswalk of the opposite exit, arm over the exit lanes, one head per lane at 6.35 m. T junctions without an exit straight ahead: pole at the right kerb with a short arm. Germany: pole at the right kerb behind the stop line, whip mast with a head per lane when two or more lanes arrive. Pedestrian poles stand 0.8 m beyond the crosswalk edge, only where a crosswalk exists.
- Heads (`headKit`): rounded 300 mm chambers with door rims, seams, tunnel visors, backplate with border (DE white, US yellow, US housings black or yellow), CN horizontal head with 400 mm lenses, pole clamps or arm hanger, pedestrian heads with own stand/walk figures and a US hand, yellow button box. One InstancedMesh per kit.
- Lenses: LED dot lattice with bright core, saturated chromaticity (red, amber, blue-green), `toneMapped:false` so colour does not wash to white at any exposure; dark tinted glass with reflection when off; additive halo scaled by darkness. States still come from `signal()`.
- `src/site-signs.js` rewritten: catalogue per country (DE StVO 205 206 306 274 274.1 283 286 267 314 350 310 311 220 237 330.1 333 448 450 625 101 123 133 136, US R1-1 with ALL WAY plate, R1-2 YIELD, R2-1, R6-1, R7-1, D3-1 street blades, W11-2, S1-1, W3-3, guide signs, shield, CN 停 让 limit, no parking, crossing, 慢, street plates with pinyin, town and direction boards, lane-use). Canvases 1024 px (1536 for large boards), light dust, streaks and rare stickers, shaped tray at the back with pole clamps, retroreflection via `reflector` material. Overhead gantry panels: route shield, destinations, one arrow per lane, exit with number ring and distance.
- `src/signage.js` rewritten: country and catalogue type per sign (`type` DE 274, US R2-1 ...), speed values from the lane speed (`speedAt`), mph in the US, announcement 1000 m, beacons 300/200/100 m, town entry and exit (DE), street blades at us/cn junctions, signal ahead (US), crossing signs at unsignalised crosswalks, direction boards with real words. "Klein-Deutschland" and "Tanit Ring Motorway" are gone.
- `src/net-build.js` `sign()`: country from the road district, type number, `ALL WAY` text on US stops; stop and yield signs stand 8 m before the end at zebra arms (they stood in the crosswalk landing).
- Tests: `tests/signs112.test.mjs` (5 tests): every signalised arm has a mast, nothing on a carriageway, crosswalk landing or junction outline (173 footprints), masts more than 12 m from their own arm, signs keep off lanes, ALL WAY, language and country codes.

Assets (all SIL OFL 1.1)
| File | Source | sha256 |
|---|---|---|
| public/sign-din-bold.woff2 | D-DIN Bold, Datto Inc., https://github.com/amcchord/datto-d-din | 9007288706aafe9616f96be4e856fe91722056c40ea579bbfcd95993a6e82e34 |
| public/sign-overpass-bold.woff2 | Overpass 3.0.5 Bold, Red Hat, https://github.com/RedHatOfficial/Overpass | 24b34cbbf0b51920d9fbd38614dda17da4d6a2d01e7e750449298749a6aa81ce |
| public/sign-noto-sc-bold.woff2 | Noto Sans SC variable, wght 700, subset to 19 kB (own characters and Latin with pinyin tones), https://github.com/notofonts/noto-cjk | 8298dc3628f744485031bb3b39eb368b271f95d1c72942f5d36ad24b6ef5147c |
Total 68 kB. Fonts load with `FontFace`; faces repaint when they arrive.

Limits
- First world: heads and mounts (`signal-head.js`, `sign-mounts.js`) already have housings, hinges, visors and an LED lens, so they were not changed; their signs were not redrawn.
- Countdown display for China, tree clearance in front of heads (trees belong to `decor.js`), span-wire US signals, span of the DE Z 332 exit number panel are not done. Z 450 beacons are blue with white bars from memory, not checked against the norm. US stop sign plate has a grey tray behind it.
- Hook for the lead: none needed.

## 0.112 second pass
- China: countdown display beside the first arrow head of every far mast (`remaining()` in `signals112.js`, seven-segment atlas, deterministic from `signal()`), junction box on every mast, cable up the pole and along the arm.
- US stop: octagon tray plus a separate plate tray (no grey rectangle). Gantry boards at night: material darkened to 0.6 and rougher, headlamp-lobe retroreflection kept, white glow gone, text readable. Wet roads reflect the lit lenses; halo of the lenses stays.
- Sight lines: `sightLines(net)` / `clearSight(w)` (called from `site.js` after `signage`) remove trees and lamps within 1.6 m of the lines from 12 and 67 m before the stop line to every head, within 0.55 m of lines to every sign of its approach, and within 2.4 m of any mast or pole. Test in `tests/signs112.test.mjs`. `decor.js` was not touched.
- Wording fixes after the list review: "POP. 12,400" (comma), street blades in mixed case ("2nd Ave"), Chinese pinyin without tone marks and with word breaks (`Heping Jie`), no English words ("Downtown") on German motorway panels, no destination repeated on a gantry.
- First world: not changed in the second pass (see weaknesses in the report): its heads (`signal-head.js`, casting, visors, LED lens) are already modelled, its signs carry no text (speed discs and ice triangle only).

### All sign strings (second world), reviewed
- CN direction  "^中山大道/Zhongshan Dadao / >和平街/Heping Jie"  x1
- CN limit 40 km/h  x16
- CN limit 60 km/h  x8
- CN limit 70 km/h  x2
- CN parking  x16
- CN street  "东街 / Dong Jie"  x1
- CN street  "中山大道 / Zhongshan Dadao"  x5
- CN street  "人民路 / Renmin Lu"  x6
- CN street  "建设路 / Jianshe Lu"  x1
- CN street  "环城连接线 / Huancheng Lianjiexian"  x3
- CN street  "西街 / Xi Jie"  x1
- CN town  "新城 / Xincheng"  x1
- DE announce  "Liberty / 1000 m / 12"  x1
- DE announce  "Tanit Ring / 1000 m / 21"  x1
- DE announce  "Xincheng / 1000 m / 31"  x1
- DE announce  "Xincheng / 1000 m / 32"  x1
- DE beacon 1  x6
- DE beacon 2  x5
- DE beacon 3  x5
- DE chevron  "L"  x16
- DE chevron  "R"  x19
- DE crossing  x3
- DE direction  ">Offroad-Park"  x1
- DE direction  "^Tanit Ring / ^NCAP City"  x1
- DE direction  "^Tanit Ring"  x1
- DE direction  "^Tanitstadt / ^Liberty"  x1
- DE direction  "^Tanitstadt"  x1
- DE exit  "Liberty"  x1
- DE exit  "NCAP City"  x1
- DE exit  "Raststätte"  x1
- DE exit  "Tanit Ring"  x1
- DE exit  "Tanitstadt"  x1
- DE exit  "Xincheng"  x2
- DE gantry  A 88 | Liberty, Tanit Ring | Tanitstadt / Zentrum · Waldpark 200 m (no. 11)  x1
- DE gantry  A 88 | NCAP City, Tanitstadt | Tanit Ring / Rennstrecke 200 m (no. 21)  x1
- DE gantry  A 88 | NCAP City, Tanitstadt | Tanit Ring / Rennstrecke 500 m (no. 21)  x1
- DE gantry  A 88 | Tanit Ring, Tanitstadt | NCAP City / Prüfgelände 200 m (no. 22)  x1
- DE gantry  A 88 | Tanit Ring, Tanitstadt | NCAP City / Prüfgelände 500 m (no. 22)  x1
- DE gantry  A 88 | Tanitstadt, Tanit Ring | Liberty / Zentrum 200 m (no. 12)  x1
- DE gantry  A 88 | Tanitstadt, Tanit Ring | Liberty / Zentrum 500 m (no. 12)  x1
- DE gantry  A 88 | Tanitstadt, Tanit Ring | Raststätte / Tanit Süd 100 m (no. 0)  x1
- DE gantry  A 88 | Tanitstadt, Tanit Ring | Xincheng / Ost 200 m (no. 32)  x1
- DE gantry  A 88 | Tanitstadt, Tanit Ring | Xincheng / Ost 500 m (no. 32)  x1
- DE gantry  A 88 | Tanitstadt, Tanit Ring | Xincheng / Zentrum 200 m (no. 31)  x1
- DE gantry  A 88 | Tanitstadt, Tanit Ring | Xincheng / Zentrum 500 m (no. 31)  x1
- DE limit 130 km/h  x16
- DE limit 30 km/h  x1
- DE limit 50 km/h  x6
- DE limit 70 km/h  x2
- DE limit 80 km/h  x11
- DE motorwayStart  x6
- DE parking  "Parkscheibe / 2 Std."  x18
- DE priority  x10
- DE town  "Tanitstadt / Ortsteil Mitte"  x1
- DE townEnd  "Tanitstadt / Ortsteil Mitte"  x1
- DE yield  x7
- DE zone 30  x6
- US crossing  x12
- US guide  "^Downtown / >Interstate 88"  x1
- US limit 35 mph  x34
- US limit 45 mph  x2
- US signalAhead  x16
- US stop  "ALL WAY"  x12
- US street  "1st Ave"  x1
- US street  "2nd Ave"  x6
- US street  "3rd Ave"  x6
- US street  "4th Ave"  x1
- US street  "Main St"  x9
- US street  "Oak St"  x2
- US street  "Pine St"  x2
- US town  "LIBERTY / CITY LIMIT / POP. 12,400"  x1
