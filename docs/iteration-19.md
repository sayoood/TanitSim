# TaniWorld 0.19 · Les Vignes

[52 s driving film](../evidence/TaniWorld-valley.mp4) · [Shot times and environments](../evidence/valley-timeline.json) · [Geometry check](../evidence/field-fit.json) · [Recording benchmark](../evidence/continuous-maps1-optics-zone4-76.json)

Start at **Meadow Valley** to see the whole approach. **Les Vignes** starts at station 3,014 m on a left bend. The new start uses the existing 4.94 km circuit. The route pilot reaches **Stone Lane** within 46.5 seconds in the default test. The cultivated banks, farmhouses and estate signs are scenic. The headlands are outside the drivable corridor.

![Same fixed poses in version 18 on the left and version 19 on the right](../evidence/vine-pairs.jpg)

The four pairs use identical fixed poses and weather, with traffic disabled. They show the build before the final 18 cm post shifts, wire endpoints and masonry joint corrections. The film uses the corrected geometry. Its simulated time is stepped offline at 30 frames per second.

## Reference and implementation

The vineyards and warm limestone walls draw on [the Pierres Dorées villages](https://www.beaujolais-tourisme.com/les-villages-des-pierres-dorees.html). The historical [INAO Beaujolais specification](https://extranet.inao.gouv.fr/fichier/pnocdcbeaujolais.pdf#page=5) supplied a scale reference. We chose 2.08–2.22 m between rows in roadway station coordinates and about 0.87–0.92 m between consecutive sites horizontally along a row. Local offsets fan out through bends. Ten parcels have different slopes, headlands and row skew. They occupy part of the existing 950 m rural approach.

Each section of vineyard generates its own slope from road station and lateral offset. The terrain mesh and row placement use the same height function. Actual root penetration is checked against the rendered triangles independently. The terrain shader uses row phase to expose soil under each row with contact shadows and roughened margins. An additional aggregate layer changes the mottling and edge dust of the rural road. Four procedural foliage variants use two bent surfaces per vine, a new transparent canopy atlas, seasonal color changes, wind and snow. The depth and shadow programs use the same wind displacement. The winter state hides the canopy and keeps trunks, canes, posts and wire.

The direction and size of the new curve markers use [Cerema's illustrated guidance](https://www.cerema.fr/fr/system/files?file=documents%2F2021%2F12%2Fpdf_6_mep_signalisation_virages-d.pdf#page=2) as design references. There are 35 cylindrical markers with a 0.2 m diameter and 1.3 m exposed height, plus nine 0.6 m blue boards with white arrows on both faces. The opposite approach sees the opposite arrow. This is a fictional road with simplified markings and traffic rules. Conformance to French road standards is unverified.

## Review and fixes

The first geometry probe found 1,768 coincident vine and trellis centers. Interior posts now stand 18 cm along the row from their nearest vine. Wire endpoints follow post lean. Earlier walls used centerline segment lengths, leaving gaps of up to 6.85 cm on bends. Each segment now spans its offset chord with 16 mm nominal overlap. The left boundaries moved 51 cm away from utilities.

| Final measurement | Result |
|---|---:|
| Rows and vine trunks | 450 and 9,925 |
| Trellis posts and modeled wire | 2,730 and 19,901.36 m |
| Low walls | 676.33 m |
| Minimum planted depth of trunks / posts | 0.105 / 0.210 m |
| Closest trunk and post centers | 0.180 m |
| Missing, floating or entirely buried roots and posts | 0 |
| Arrow faces checked from opposite lane centers | 18 / 18 correct |

The independent reviewer checked all 323 within-run wall joints, both directions of all nine arrows and the two types of rooted geometry. All 102 tests passed. The internal score remains **80/100** including prior native integration evidence, **75/100** with the present run alone. Repeated tree and foliage silhouettes, uniform trellises, flat house façades and the absence of real-world photometric validation remain limitations.

## Throughput

The route pilot drove through the valley in headless Chrome 158 on the RTX 4060. Balanced, 1280 × 720, six optical feeds at 960 × 512 and 10 Hz with front depth and actor IDs. The 76.015 s wall interval included 4,560 physics ticks, 4,566 of 4,566 expected JPEGs and 761 pairs of PNG maps. No mistimed images, contacts or forced traffic stops were logged. Real-time factor was 0.9998×, display mean 59.78 fps, p95 frame interval 29.3 ms and worst 60.1 ms. Peak main JS heap was 237 MiB. The measurement excludes loading, final flush (120 ms), GPU and worker memory, and native inference. This benchmark precedes the final placement fixes to posts, cables and walls.

Run `node tools/field-check.mjs`, `node tools/vineviews.mjs`, `node tools/continuous.mjs 76 4 --lens --maps=1` or `node tools/evidence.mjs --valley` to reproduce the respective checks. The benchmark and media commands overwrite their named output files.
