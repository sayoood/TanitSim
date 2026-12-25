# Houses

(0.111 parametric buildings in `src/houses.js`: see iteration-111.md. This note only holds the 0.112 section.)

## 0.112

Goal: streets of Little Germany, America and China look less like a game (flat even plaster, identical windows, nothing on the walls).

### Changed
- `public/site-walls-c/n/h.jpg`: 10 layers became 16. Layers 0 to 9 unchanged (re-encoded). New: 10 plasterA (grey-green roughcast), 11 plasterB (cream mineral plaster), 12 block (painted block wall), 13 tileCn (small ceramic tiles), 14 panelCn (rendered concrete), 15 concreteA (precast panels). `WALL.plasterA ... concreteA` in `site-materials.js`. Large blotches of the generated pictures were damped to 40-65 % and the borders made seamless by a cross-fade; height, normal and occlusion come from the colour picture. Files total 13.9 MB (before 7.8 MB).
- `wallMaterial`: weathering in wall metres without new texture reads (splash and damp at the foot, long runs from the eaves, patchy sun fade, algae tint near the ground; roofs and wood excluded); normal strength of the new layers x0.28; `WALL.stain + length` quads = dithered dark water runs below sills (`stains()` in houses.js, colour = wall colour x0.3).
- `glassMaterial`: rooms by day about 40 % darker, nets, drapes (random colour), roller blinds at random height, plants on the sill, glass reflection varies smoothly per pane; lit rooms at night unchanged in strength (curtains glow with the lamp colour).
- `houses.js` (own generator per face, so layouts and the main seed sequence stay): downpipes with clamps, cable runs with drop and meter box, satellite dishes, door plate / bell panel / letter box / lamp, flower boxes (DE), window air conditioners (US), laundry poles with cloth (CN balconies). Colours: less saturated and more varied (DE 11 plaster tones, US brick factor 0.85-1.15 and two block-wall tones, CN beige/pink/grey tones on panel, tile or concrete). All deterministic by `b.seed`.
- Test: `tests/houses112.test.mjs` (same seed, same geometry).

### Assets (Nano Banana 3, `tools/nano112.py`, 2K, $0.0504 each, total $0.30)
Prompt gist: straight-on orthographic real camera photo of a weathered wall, overcast light, real dirt, no game look.
| file | content | sha256 (first 16) |
|---|---|---|
| plaster-a.png | German grey-green roughcast with patches | 5d029b7a7d6a7ac2 |
| plaster-b.png | German cream plaster, rain streaks | 54be26a4c6df62b7 |
| plaster-c.png | American painted block wall | 8a7e37ddfdd133c3 |
| tile-cn.png | Chinese ceramic tile facade | 47598870a7088222 |
| panel-cn.png | Chinese rendered concrete | da90d1f9bc78f8ce |
| concrete-a.png | precast panels | 460140fcc8126cf2 |
Final files: site-walls-c 94323d913d24b00b, -n b5c9c008a964a965, -h aeaf3899b0ae421a. Sources (66 MB) stay in the helper scratch folder, not in the project.

### Numbers
Pictures in `docs/notes-112/houses/` (de, us, cn at hour 14; rain; "low" = US hour 19, which is already dusk; cn at night). Photostat (`photostat.txt` there): whole-frame fine contrast (1 px step) de 6.3 to 6.7, us 7.1 to 6.8, cn 5.3 to 5.6; photo targets 7.5, 8.0, 7.7. The change is small because roads, cars and sky dominate the frame and are not mine.
Frame time p50, 60 frames, base and new alternately, 4 rounds, GPU shared with other jobs (noise 30 to 100 %): best of 4 base/new: de 26.7/22.4, us 31.7/35.2, cn 38.3/31.3 ms. Triangles +1.5 % (de), +0.4 % (us), +6.5 % (cn). The +5 % limit could not be proven; us may be about +10 %. Measure again on a quiet GPU.

### Still looks like a game
- Shop fronts: photographed window displays (idea 3) were not done; shop boards repeat 16 names, awnings have no folds.
- Windows are still identical rectangles in a grid; no open casements, no stickers.
- Roof tiles have no relief at the eaves; no fire escape mesh change, no bicycles; flower boxes are boxes.
- Texture repeat is 4 m for plaster: large patches can be seen to repeat on long walls.
- Whole-frame contrast is still below the photographs.

### 0.112 pass 2 (shops, windows, roofs, long walls, plants)
New files in `public/` (5.0 MB): `house-shops.jpg` (24 displays, 512 x 512 each, f955f9e78493284d), `house-fascia.jpg` (4 grey fascia surfaces, 64892e41a10dd879), `house-plants.png` (4 cut-out window-box strips with alpha, 224973d0ddbadeae).
Made with Nano Banana 3 (`tools/nano112.py`): 24 shop interiors 2K (8 per district: DE bakery, butcher, pharmacy, books, flowers, boutique, hair salon, cafe; US diner, hardware, barber, pizza, laundromat, records, coffee roaster, deli; CN noodles, convenience, pharmacy, hotpot, books, tea, phone repair, fruit), 4 fascias 2K, 4 plant strips 1K on white (keyed out by flood fill), 32 pictures, $1.546. Prompt gist: unretouched documentary photograph, full-frame camera, 35 to 85 mm at f/8, natural colour, sensor grain, real wear, straight on, no reflections, no readable text or brands. All looked at; the hair salon had a white border (cropped 3.5 %); none thrown out.
- Shop windows (`glassMaterial`): pane style 1 carries the district (1.0 de, 1.1 us, 1.2 cn). The shader picks one of the 8 displays by pane id and projects it 0.32 m behind the glass with parallax, mirrored at the edges. Lit at night. Some shops (1 in 13 by seed) have a closed roller shutter (existing ribbed style 4).
- Fascia boards: painted over the photographed surface with `multiply` (scuffs, rust runs, flaking paint); the text stays rendered text in the right language.
- Awnings (US, `awning()`): sag between ribs, folds, dirt per stripe, scalloped valance, side arms.
- Windows: some are walled up (hash by house), and panes now vary: tilted, one casement open (dark opening and sash line), sill objects (bottles, pots). Reflected windows of the opposite street are softer.
- Roofs (DE): rafter ends under the eaves, slipped tiles (lighter or darker patches), snow guard tube on some roofs, TV aerial on half of the chimneys.
- Long walls: the new plaster/tile/concrete layers get a second, rotated scale (one more texture read, only for these layers), mirrored in x for half of the houses (`.25` added to the layer number: the shader reads `fract(tint.w)`), and a larger per-house offset.
- Flower boxes: wooden box plus two crossed layers of the photographed plants (`boards.plants` material, lidar class leaf). Chinese balconies also get boxes and pots.
- Water runs under sills: the ordered dither (visible as dots) is gone. They are now blended quads in their own material (`boards.stains`, black over the wall, alpha from a drawn streak strip, depthWrite off, polygonOffset), one more draw call per chunk. The old `WALL.stain` branch in the wall shader is unused.
- Normal strength of plasterA/B x0.09 (was 0.28), other new layers x0.2.
Limits: displays are one flat picture per window, so a shop looks like a photograph behind glass, not a room. Awnings and plants are still simple. Rafters and aerials are boxes and tubes.
