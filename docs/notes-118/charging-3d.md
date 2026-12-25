# Charging task: 3D parts (hall 3, service task)

The robot (G1, 1.32 m) leaves the car, closes the door, opens the charging flap in the front left fender, takes the plug from the station, plugs it in, watches the display, unplugs, puts the plug back, closes the flap.
This note describes the models, the numbers for the physics (`gym/model/charge_parts.json`), the pictures (`evidence/gym118/`) and what is not yet good.
Axes as in the rig: x forward, y left, z up, metres, car at 78 %. Nothing in the existing files was changed.

## 1. Files

| File | Content | Size |
|---|---|---|
| `public/charge-flap.glb` | fender patch with hole, flap, recess, socket (groups `fender`, `flap`, `recess`, `socket`) | 0.68 MB |
| `public/charge-station.glb` | station, plug, parking place (groups `station`, `plug`, `parking`) | 0.73 MB |
| `public/charge-shadow.png` | floor shadow of station and bollard, 256 x 256, x .70..1.95, y .45..1.70, all channels equal | 35 KB |
| `gym/model/charge_params.py` | all numbers (one place), fit of the fender skin, the rule that selects the triangles of the fender | |
| `gym/model/charge_visual.py` | Blender script, builds everything (needs `public/look-rig.glb`, measures the fender from it) | |
| `gym/model/charge_bake.py` | ambient occlusion per vertex, normals of the paint, writes the two glb | |
| `gym/model/charge_check.py` | writes `charge_parts.json` and checks the numbers (exit code 1 if a check fails) | |
| `gym/model/charge_render.py`, `charge_shots.py` | pictures (Cycles, CPU), they read the finished files in `public/` | |
| `gym/model/charge_parts.json` | physics: poses, shapes, masses, checks | 28 KB |

Rebuild (repeatable, about 1.5 minutes):
```
blender -b --python gym/model/charge_visual.py -- public/look-rig.glb RAW.glb
python gym/model/charge_bake.py RAW.glb public/look-rig.glb public/charge-flap.glb public/charge-station.glb --shadow public/charge-shadow.png
python gym/model/charge_check.py RAW.glb public/charge-flap.glb public/charge-station.glb public/look-rig.glb gym/model/charge_parts.json
```
If `look-rig.glb` is baked again, run all three again: the patch of the fender is cut from the triangles of that file.

Triangles: near 56,100 (fender 6.9k, flap 9.6k, recess 5.5k, socket 5.2k, plug 13.3k, station 13.1k, parking 2.5k), light version (`low_` nodes) 4,120 for everything.
The files hold both. Format as `gym-rig.glb`: `KHR_mesh_quantization`, normals 16 bit on `*paint/*steel/*glass/*black/*alu/*chrome/*logo`, 8 bit on the rest, attribute `_AO`.

## 2. The fender: how the cut-out works

The front left fender of the rig is a smooth skin of 3 cm triangles. The flap lies above the wheel arch, behind the wheel and 0.15 m in front of the door line (x .75 to .87, z .65 to .76; the badge stays). Why there: the rear quarter does not exist in the rig,
and the strip between door and arch is only 14 cm wide. The skin there is curved (it falls by 22 mm over the height of the flap), so the flap and the hinge follow the skin (axis tilted 15 degrees).

* **Page: drop the triangles of `car-paint`** (and of `low_car-paint`) whose x-z bounding box overlaps `fender_remove.rect_xz` = [0.7496, 0.8704, 0.6516, 0.7584] and whose centre has y > 0.38 (outer and inner skin, 457 triangles in the near file).
  `fender-paint` (`low_fender-paint`) is cut from exactly these triangles, finer, with the hole (rounded rectangle 116.8 x 102.8 mm, radius 18.4 mm, panel 3 mm thick, rim bevel 0.9 mm), so it fits to them without a gap.
* The patch has the normals of the rig at every point (taken over from `car-paint` by barycentric lookup), so patch and panel shade alike. The skin of the flap has them too.
* Measured: the flat triangles of the rig and my polynomial differ by 0.3 mm rms, 1.1 mm at most inside the flap; the flap, the ledge and the patch all follow the triangles themselves.

## 3. Flap, recess, socket (all in rig axes, flap closed)

| Part | Numbers |
|---|---|
| Flap | 112 x 98 mm, corner radius 16 mm, 5 mm thick (skin 3.2 + liner 1.8), gap 2.4 mm, finger dimple of 1.4 mm at the rear edge (x .765, z .705). Mass 0.085 kg |
| Hinge | vertical-ish pin near the front edge: point (0.863, 0.4721, 0.660), up direction (0, -0.266, 0.964), 3 mm under the best line through the skin. **Positive angle about `axis_down` (0, 0.266, -0.964) opens**: the rear edge moves out. Range 0 to 120 degrees, nominal 110, detent 105 (0.02 N m), friction 0.003 N m, a spring lifts the flap 16 degrees after the push-latch lets go |
| Latch | push-push at the dimple: press 4 mm into the car (6 N) to release, closes below 3 degrees, holds 4 N |
| Fingertip | push point = pull point (0.7645, 0.4637, 0.705); push along `-skin normal`, then hook behind the rear edge and pull out along the skin normal (3 N) |
| Recess | ledge 9.5 mm under the skin (rubber seal bead 4.2 mm thick sits on it, the flap lies on it when closed), well 94 x 90 mm, back plate at y = 0.4257, drain stub at the lowest point |
| Socket | CCS2 inlet. Origin (the axis of the round part) **(0.810, 0.4397, 0.7154)**, insertion direction **(0, -1, 0)**, collar face 26 mm under the skin. Round part: bore radius 22.6 mm, collar outer 27.2 mm; two DC parts: bore radius 10 mm at (+-16.5, -34.5) mm; 7 small pins (radius 2.25 mm) + 2 DC pins (2.75 mm), bore 47 mm deep, pin tips 18.5 mm from the face. Keeper for the hook on top of the collar. Light ring (`socket-light`) round the collar on the back plate |

Fit plug / socket (numbers of `charge_check.py`, all pass): round shroud 21.5 mm in bore 22.6 mm (1.1 mm), DC shrouds 0.8 mm, pins in holes 0.85 mm, pin length in hole reserve 1.5 mm, nose 45 mm in a bore of 47 mm (2 mm reserve),
head covers the collar outline, grip 33.0 to 36.3 mm thick, free grip length 120 mm. Plug seated: nearest distance of the nose to the socket 0.7 mm, to the open flap 19 mm; open flap (110 and 120 degrees) to the door open 68 degrees: 185 mm.

## 4. Plug (node prefix `plug-`, own frame)

Frame: origin in the middle of the grip, +x = direction of insertion (nose), z = side of the release button (up when it is in the socket), y sideways. `charge_parts.json` -> `plug.poses`: `seated` (origin (0.810, 0.5697, 0.7154), x axis = -y), `before_insertion_10cm`, `in_holder`.

* Grip x -0.060 to +0.060 (free length 120 mm), diameter 33.0 to 36.3 mm, rubber with ridges every 6 mm. Head x .060 to .130 (the stop for the fingers), outline = collar + 2 mm. Nose x .130 to .175 (45 mm): round part radius 21.5 mm and two DC parts radius 9.2 mm, holes for the pins (radius 3.1 / 3.6 mm, 30 mm deep).
* Release button (teal, `plug-button`) at (0.042, 0, 0.0215), lever with hook above the head (x .060 to .1415) that closes behind the keeper of the socket. Strain relief to x = -0.1445, clamp ring to -0.150 = cable attach point.
* Mass 0.62 kg (with 0.3 m of cable), centre of mass (-0.020, 0, -0.004). Contact shapes: grip capsule, head box, three nose capsules, boot capsule, button box.
* Hand frame = plug frame: fingers close round the x axis, the thumb rests on the button (z side).

## 5. Station (node prefix `station-`, rig axes, already in place)

Own frame L: origin on the floor in the middle at (1.2564, 1.1526), +x = front towards the robot = (-0.819, -0.574, 0) (yaw -145 degrees), +y sideways, z up. Housing 340 x 220 x 1200 mm (1.37 m with the arm), base plate with 4 bolts, dark skirt, two vent fields on each side, front glass with the display opening, holder with collar and bores like the socket (no pins).

| Part | Numbers |
|---|---|
| Holder | plug grip centre (1.0558, 1.0121, 0.84); insertion direction (0.819, 0.574, 0) = into the station; collar face centre (1.1622, 1.0866, 0.84); depth 45 mm |
| Display `station-display` | flat quad, **uv 0..1, u to the right as the robot sees it, v up**, centre (1.1691, 1.0915, 1.000), 200 x 125 mm, normal (-0.819, -0.574, 0). Suggested texture 640 x 400 (example: `evidence/gym118/display-texture.png`) |
| Status light `station-status_led` | bar 190 x 8.5 mm at z 1.122; page sets the colour: white ready, blue connected, green charging, green steady full, red error |
| Cable lift | gooseneck arm from the foot (x_L -0.075) over the top (z 1.36) to the tip, bell with a rubber mouth. Tip of the cable (point A) **(1.0722, 0.7184, 1.224)**, the cable leaves downwards |
| Lettering | symbol + `TaniWorld` over the glass, `DC 150 kW`, `CCS 2` on the dark insert (no real brand) |
| Extra | bollard (radius 42 mm, 0.55 m) at (1.40, 0.90) on the car side, two wheel stops under the front wheels, lines of the bay, charge symbol on the floor at (1.835, -0.30) |

### Standing places
`standing_places.flap_and_station`: chest above **(0.810, 0.840)**; yaw -90 degrees to the flap, **+35 degrees to the station: one place for both** (turn on the spot by 125 degrees).
Chest to handle, horizontal: flap dimple 0.378 m (z 0.705), plug seated 0.270 m (z 0.715), plug in holder 0.300 m (z 0.84). Suggested start of the walk after closing the door: (0.15, 0.97), way (0.15,0.97) -> (0.55,0.97) -> (0.81,0.90) -> (0.81,0.84).
Free way: 0.375 m on both sides of the line from the door to x = 0.55 is free (car 0.41, open flap 0.53, station 0.56). At the place the open flap is 0.28 m and the station 0.27 m from the chest point.

## 6. The cable (not a mesh)

Draw a tube of **radius 13 mm** (`rubber`, black, roughness 0.85) along a curve between
* point A, tip of the arm: (1.0722, 0.7184, 1.224), the cable leaves downwards,
* point B, rear end of the plug (plug frame (-0.150, 0, 0), where the clamp ends); with the plug in the holder it is (0.9329, 0.9261, 0.84); the cable leaves the plug along -x of the plug frame.

`station.cable` has a Bezier (`bezier.p0..p3`, smallest bend radius 0.07 m = 5.4 cable radii) and a ready polyline `hint_polyline` for the plug in the holder. Take it as the shape for a taut cable, let it sag (catenary) as the plug comes nearer.
Recommended length 0.91 m (straight A to B: 0.46 m with the plug in the holder, 0.57 m seated, 0.58 m 10 cm before insertion). The arm carries about 85 percent of the weight, the robot feels about 0.1 kg.

## 7. Light ring, display, AO

* **Light ring**: node `socket-light` (separate material `light`). Set the emissive colour of the material: ready white (1,1,1), connected blue (0.2,0.4,1), charging green (0.1,1,0.4) pulsing, full green steady.
* **Display**: draw a canvas texture (percent, power, time, energy) on `station-display`.
* **AO**: `_AO` has two channels: R = flap closed, G = flap open 110 degrees (groups `fender`, `flap`, `recess`, `socket`; the others have the same value in both). Mix with the angle as the door does. The plug is baked alone in its own frame.
* **Light version**: nodes `low_*` (no pins, no ring details, fewer parts: 4,120 triangles in all). `low_fender-paint` is made from `low_car-paint` with the same rule as above.

## 8. Materials (names as in the nodes)

`paint` (body colour of the rig), `body_paint` (white of the station), `dark_paint`, `glass`, `display`, `status_led`, `light`, `plastic`, `black`, `rubber`, `rubber_grip`, `steel`, `alu`, `logo`, `contact_alu`, `button`, `line_paint`, `symbol_paint`, `stop_paint`, `stop_black`.
Objects are `group-material`, e.g. `flap-paint`, `recess-rubber` (all parts of one material in a group are joined: `recess-rubber` holds seal and drain, `flap-steel` the hinge knuckles and the catch).

## 9. Pictures (`evidence/gym118/`, 1760 x 1100, Cycles, made from the finished files in `public/`)

`overview`, `flap_closed`, `flap_open`, `plug_hand` (plug 10 cm before the socket, seen from the eyes of the robot), `plug_inserted` (ring green), `display`, `station`, `holder`, `parking`; `display-texture.png` is the image on the display.

## 10. Honest points

* The patch only fits to the triangles of the current `look-rig.glb`; after a new bake of the rig everything must be built again (3 commands above).
* In the closed picture (`flap_closed.png`) small light slivers of the hinge parts still show at the front edge of the flap (the skin is curved, the pin is straight). Not solved; hidden at normal distance.
* `flap_open.png`, `plug_inserted.png`, `plug_hand.png` were rendered one build before the last hinge change (pin 1.2 mm deeper): the difference is not visible.
* At the hinge corner flap and rim of the hole come within 0.1 to 0.3 mm (0.09 mm at 60 and 120 degrees) for opening angles over 5 degrees (distance of sampled points, penetration is not measured by it); give the contact pair flap / fender a margin of 1 mm in the physics.
* The housing of the socket is not watertight in the file, so the test "plug points inside the housing" was not run; the distances of the surfaces (0.7 mm at the nose) were.
* The arm of the station reaches over the standing place at a height of 1.22 to 1.36 m; the tip is 0.28 m from the chest point sideways. The robot head is up to 1.32 m: check that the camera of the robot does not look into the bell.
* The wheel hub of the Q4 in `look-rig.glb` shows the four rings of a real car brand (from the original model); not touched, but it is in the pictures.
* No picture with the robot: there is no posed robot file, so the pictures show the plug at the distance of the hand.
* Pictures are Cycles, the page will look different (no global light); the vertex AO is coarse in small details (pins, hinge).
* Sources and licences: everything is modelled by script, no foreign asset, no texture file. The letters are made with the font that is built into Blender (Bitstream Vera / DejaVu family, free licence), the symbol of TaniWorld is the same polygons as `cabin_fine.py`. Sizes of CCS2 follow IEC 62196-3 only roughly (scaled by 0.78, simplified outline), they are not meant to be exact.
