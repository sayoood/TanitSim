# Map and scenario exchange: OpenDRIVE 1.9.0 and OpenSCENARIO XML 1.4.0 (TaniWorld 0.113)

Files: `src/arcmap.js` (new), `src/xodr.js`, `src/osc.js`, `src/story.js` (condition `signal`, `exportHints`), `src/scenario-ui.js` (version choice, list of not understood items), `tests/standards113.test.mjs`, `tools/standards113/` (esmini geometry check). One line changed in `tests/scenario111.test.mjs`: the 1.7 tests now ask for `version:'1.7'`, because the default is now 1.9.

## 1. What changed between the versions (only what matters to us)
Sources: ASAM spec pages "Backward compatibility" and "Revision history" (links in section 6), and a diff of the public XSD files.

OpenDRIVE 1.7 -> 1.8
* Deprecated: `poly3` (use `paramPoly3`), `level` and `type` of the centre lane, junction `connection type="virtual"`, `access/restriction`, junction `predecessor/successor`.
* New: junction types `crossing`, `virtual` with `mainRoad/sStart/sEnd/orientation`, junction `boundary`, `elevationGrid`, `crossPath`, `priority` with required `high/low`; `crossSectionSurface` (lateral profile); object `skeleton`; signal `length`, signal semantics, boards and variable message signs; lane attributes `roadWorks`, `advisory`, `direction`, `dynamicLaneType/Direction`; lane type `shared`, object type `roadSurface`, mark colour `black`; header `license`, `defaultRegulations`.

OpenDRIVE 1.8.1 -> 1.9 (compatible)
* Lane layers: a road may have a second `<lanes layer="temporary">` (road works) with higher priority, `laneSection@length`, lane links with `layer`/`fromLayer`/`toLayer`. ASAM says: do not combine 1.9 files that use layers with scenarios of OpenSCENARIO 1.3.1 or older.
* `temporary` and `invalidated` on objects, signals and signs; `curveLocal` object outlines; `repeat` with `bT/cT/dT`; semantics `vehicle/person/animal`; CRG `xOffset/yOffset`.

OpenSCENARIO XML 1.2 -> 1.3 -> 1.3.1 -> 1.4
* 1.3: corrections in the XSD (XOR choices now need exactly one element) and corrected position calculations; migration script 1.2 -> 1.3. 1.3.1: only rules, same schema.
* 1.4 (compatible with 1.3.1): `VehicleCategory` renamed `motorbike` -> `motorcycle`, `truck` -> `heavyTruck` (more categories: micromobilityDevice, standupScooter, workMachine, aircraft, watercraft; wheelchair moved from pedestrian to vehicle), `Role` renames (`fire` -> `fireBrigade`, `roadAssistance` -> `roadsideAssistance`), lane layers (`layer` on LanePosition and lane change targets, `PreferredLaneLayerAction`), traffic signal `Phase@semantics`, `Vertex/Motion`, `ClothoidSpline`, traffic distributions and `TrafficAreaAction`, trailers (`ConnectTrailerAction`), monitors, `Properties` optional, `Act/StartTrigger` optional. ASAM also ships a strict XSD (no deprecated items) and `migration1_3to1_4.xslt`.
* Deprecated since 1.2 and still in 1.4: `ReachPositionCondition` (use `DistanceCondition`), `FollowTrajectoryAction/Trajectory` (use `TrajectoryRef`), `Pedestrian@model`, `Clothoid@curvatureDot` (use `curvaturePrime`), `Sun@intensity` (use `illuminance`).

## 2. What we export
OpenDRIVE: `writeXodr(source,{version:'1.9'|'1.8'|'1.7'})`, default 1.9. Header `revMinor` is the version. From 1.8 on: no `poly3` (written as the equal `paramPoly3 pRange="arcLength"`), centre lane without `type` and `level`, lane type `shared`, object type `roadSurface` and colour `black` allowed (older versions get the nearest value, the original is kept in `userData taniLane/taniObject`). Everything else is the same as in 1.7, because the 1.9 schema accepts it. Not written because we have no data: layers, junction boundary/priority, semantics, boards, `crossSectionSurface`.

OpenSCENARIO: `writeOsc1(model,{version:'1.4'|'1.3'|'1.2'})`, default 1.4 (`1.3` also stands for 1.3.1, same revMinor 3). All versions are written without the deprecated items listed above (strict style). Only version dependent: `revMinor` and the vehicle categories (`motorbike/truck` up to 1.3, `motorcycle/heavyTruck` in 1.4). `reachPosition` and `inLane` conditions become `DistanceCondition` (`lessOrEqual` tolerance); after one round trip they are normal `distance` conditions with the same behaviour. New in the export: traffic signal state action and condition (`signal`), environment action.

True arc length (follow-up of 22 Dec): `net.js` walks a `paramPoly3` with the parameter p = s/length, other tools measure s along the curve. `src/arcmap.js` builds per road a monotone table (cubic Hermite on 25 cm cells with the exact speed, error far below a micrometre) and `writeXodr` writes everything in true arc length: geometry `s` and `length`, road length, types, elevation, superelevation, lane offset, lane sections, widths, road marks, objects, signals, bridge range. Polynomials whose values change by more than 2 mm through the mapping (elevation, lane offset, widths on curved connectors) are cut into cubic Hermite pieces with an error below 0.5 mm; constant ones and ones on straight, arc or spiral geometry only shift. `poly3` and `arcLength` paramPoly3 are written as `paramPoly3 pRange="normalized"` when their length changes. Import maps back. Our own files carry `userData taniArc` (original geometry, resampled lists, exact object and signal s), so ring -> file -> ring is exact and the second export is the same text (the ring file grows from 857 KB to 1012 KB). Foreign files have no such data: they are read with their declared geometry lengths, and file -> import -> export gives the same geometry lengths and object positions within 2 mm (test). Scenarios: `writeOsc1(model,{maps:roadMaps(source)})` writes the s of lane and road positions in the same true arc length, `parseOsc1(text,{maps})` reads them back; the editor passes the maps of its current map.

Motions that other tools do not do by themselves (`exportHints`, option `hints` of `writeOsc1`): our engine moves a pedestrian or bicycle that stands off any lane straight along its heading, and turns the ego by its `turn` setting; esmini keeps such an entity on its lane. With `hints` the export adds events `tani_straight_<name>` (follow a trajectory along the heading) and `tani_route_<name>` (route over the lanes of the turn). The reader skips them. Without `hints` nothing is added.

Interface: the Save menu of the scenario editor has one list "Newest: OpenDRIVE 1.9, OpenSCENARIO 1.4 / 1.8 + 1.3 / 1.7 + 1.2". After opening a file, everything that was not understood or not simulated is listed in the editor problem list as "Not simulated or not understood: ...". The Source tab check shows the same notes.

## 3. What we import and how it is reported
`parseXodr` reads 1.x of any minor number (files newer than 1.9 are read like 1.9 with a warning); `source.info.version` (not enumerable) tells the version. `parseOsc1` reads 1.0 to 1.4, `model.info.version` too. Each construct that is not simulated is named in `warnings` (OpenDRIVE: with the number of places); nothing is dropped silently.

| Feature | Status |
|---|---|
| OpenDRIVE line, arc, spiral, paramPoly3, elevation, superelevation, laneOffset, lane widths/borders, road marks, lane speed/height/material, links, junction connections, direct junctions, signals, objects | supported (read and written) |
| `poly3` | read, converted to an equal `paramPoly3` (length is arc length, so the end of the local x axis is solved numerically) |
| object `repeat` with `distance>0` | read, expanded to single objects (max 2000 per row) |
| 1.9 temporary lane layer, `laneSection@length`, layer links | read, not simulated (the permanent layer is the road), named |
| `repeat distance=0` (continuous wall or guard rail), outlines, `curveLocal`, `skeleton`, object markings, borders, material, parking space | read, not built, named |
| lane validity of objects and signals, signal dependency, reference, semantics, boards, VMS, groups, `temporary`, `invalidated` | read, not simulated, named |
| junction `boundary`, `elevationGrid`, `crossPath`, `priority`, type `crossing`, junction groups, virtual connections | read (connections as normal ones), not simulated, named |
| `crossSectionSurface`, lateral `shape`, CRG, tunnels, bridges, railroad, geoReference, lane access/rule/direction/advisory/roadWorks/dynamic lanes, left hand traffic | not simulated, named |
| OSC entities (Vehicle, Pedestrian, MiscObject), all vehicle categories of 1.4 | supported; unknown categories become cars with a note |
| OSC catalog references | catalog files are not read: entity becomes a default car, pedestrian or object, named |
| OSC parameters (also declared in story, act, group; `${}` expressions, also inside declarations) | supported, scopes are flattened |
| Speed, lane change, lane offset, longitudinal distance, visibility, teleport, light, follow trajectory (polyline, clothoid, clothoid spline sampled each metre), assign route, environment action, traffic signal state action, add/delete entity | supported |
| Conditions: simulation time, storyboard element state (event; maneuver, group, action, act, story are mapped to the first or last event, noted), TTC, headway, distance, relative distance, reach position, speed, stand still, collision, traveled distance, acceleration, traffic signal | supported |
| ParameterCondition/VariableCondition/Action, relative speed, angle, end of road, offroad, time of day, traffic signal controllers, Nurbs, speed profile, controllers beyond the name, trailers, traffic swarm/source/sink/area, lane layers (`layer`, `PreferredLaneLayerAction`), `Vertex/Motion`, parameter value distributions, GeoPosition/TrajectoryPosition/RoutePosition | not supported, named (a condition becomes "always true", with the note) |
| Traffic signal action | the state is stored in the story status only; no light switches in the 3D world |

## 4. Validation (done on 22 Dec 2026)
Tools: ASAM XSDs downloaded from the public spec pages without any login or terms dialog (OpenDRIVE 1.8.1 and 1.9.0 `xsd_schema_files.zip`, OpenSCENARIO 1.4.0 `Schema.zip` with the strict XSD), python `xmlschema` 4.3 (XSD 1.1, assertions are checked), esmini v3.13.0 (MPL-2.0 binary from GitHub: OpenSCENARIO player and OpenDRIVE road manager library). All downloads are scratch data and were deleted at the end. The XSDs are not copied into the project. Tests that need them are skipped unless `TANI_VALIDATOR_VENV`, `TANI_XSD_OD19`, `TANI_XSD_OSC14` are set (see the head of `tests/standards113.test.mjs`).

(a) Schema
* Ring (394 roads, 750 KB) in 1.9 against the 1.9.0 XSD: 0 errors. In 1.8 against the 1.8.1 XSD and the 1.9 XSD: 0 errors. In 1.7 against the 1.7 XSD of the `scenariogeneration` package: 0 errors. A deliberately broken file is rejected (so the validator really checks).
* OpenSCENARIO: nine test scenarios (one free scenario with all action types, signal, environment and trajectories, plus eight NCAP) in 1.4 and 1.3 against the 1.4.0 XSD and the 1.3.1 XSD: 0 errors; 1.4 also against the strict XSD: 0 errors. 1.2 files against the 1.2 XSD of `scenariogeneration`: 0 errors except the two known faults of that copy (`LightType`, `AppearanceAction`, as in 0.111).

(b) Independent implementation esmini 3.13.0
* Geometry of foreign files: our reader and esmini's road manager read the same file; reference line and lane centre points compared in x/y. 42 files (lists below): 22138 points, 36 files below 0.1 mm, 40 below 25 mm. Exceptions: `Ex_Poly3` (esmini reads poly3 with another length rule, up to 9.4 m apart; our reading closes the gap between the geometries, `checkNet` finds no jump), `UC_ParamPoly3` 135 mm. `UC_T_Junction`: esmini stops loading (a signal lies behind the road end).
* Geometry of our own exports (ring, 394 roads), same `s` in esmini and in our source (`tools/standards113/geoq.mjs` + `geocmp.py`; the truth for the reference line is an independent 2 cm polyline integration):
  * **Before the arc length mapping:** 216 of 394 roads differed by more than 25 mm, worst 69.5 m (road 393; its end differed only by 9 mm, the error is in the middle, up to 82 m), up to 1.5 m on 34 m connectors. The shape of the curves was already the same (largest distance from an esmini point to our curve 28.9 mm). Cause: `net.js planPoint` uses p = s/length for a `paramPoly3`, esmini and the standard use the real arc length.
  * **After:** 11761 points (11556 on and beside the reference line at 0 and +-1.8 m, 123 objects, 82 signals). **0 of 394 roads above 25 mm, 2 roads above 1 mm, worst 23.4 mm (road 393, 1.8 m beside the line; esmini's own spiral and arc precision), objects at most 0.38 mm, signals at most 0.34 mm.** The 1.7, 1.8 and 1.9 files give the same numbers.
  * The renderer and `net.js` are unchanged; only the file and the OpenSCENARIO positions are mapped.
* Scenarios: all 57 NCAP scenarios that the light simulation can build run in esmini on our 1.9 map (OpenSCENARIO 1.4, maps and hints on). Our simulation has a collision in 52 of them; esmini has its first collision within 0.2 s of ours in 22 (without the fix below: 13).
  * Why esmini saw no collision in **CPNA-25, CBNA, CCFtap, CMFtap**: not the s mapping (same result before and after it). (1) CPNA-25 and CBNA: the pedestrian and the bicycle stand 6 to 8 m beside the lane and have a speed but no event. Our engine moves them straight along their heading; esmini's default controller keeps an entity at its lateral offset along the lane, so it walked along the road, not across. (2) CCFtap and CMFtap: the ego turns left because of its `turn` setting, which the standard file has no place for (it only travels in a property); esmini drives straight over the junction. Fix in our export: the new `hints` option writes a trajectory for the first kind and a route for the second. Result: first collision in esmini at 3.88 (ours 4.00), 3.88 (4.00), 3.81 (3.97) and 3.86 (3.99) s.
  * Remaining differences (not investigated, 30 scenarios): esmini sees no collision in CCRb, CCFhol, CMRb, CPTAfs/fo/ns/no, CBTAfs/fo, the four SfS launch scenarios, CPMRCm, CBDA, ELK-*, ACC-cutin, US-LVD (our controllers `aeb`, `elk`, launches and braking events have no equivalent in the file or need other events); 8 are more than 0.2 s apart (CPNCO-50 0.87 s, CBNAO-50 2.04 s, CBNAO-LS 2.7 s, CPMRCs 0.63 s, CPMFC 0.45 s, CBTAno 0.23 s, ACC-cutout 0.36 s, ACC-CCRb 1.43 s).
  * Before the follow-up, ten scenarios in 1.2, 1.3 and 1.4 gave identical results in all three versions.
* Second library: none. Installing other packages (libOpenDRIVE, pyxodr) was blocked by the tool permission, so only esmini and the XSD validation are independent. This is not a two-library comparison.

(c) Third-party files (none crashes the reader)
* OpenDRIVE: 42 files (ASAM 1.9.0 examples and use cases: versions 1.5, 1.8, 1.9; ASAM OpenSCENARIO 1.4 databases: 1.6 and 1.8). All parse and compile. `checkNet` complaints: `Ex_Lane_MultiLaneLayer` (single road that links to a missing road), `UC_T_Junction` (road 6 length differs from its geometry), `Ex_Poly3` before the poly3 fix (jump, now none).
* OpenSCENARIO: 54 files: 17 ASAM 1.4 examples (3 of them catalogs), 6 ASAM migration examples (1.2 and 1.3), 25 esmini files (versions 1.0 to 1.4). 45 are read. 9 are not scenarios (3 catalogs, 2 catalog examples, 1 traffic signal phase snippet, 3 parameter value distributions): refused with that reason. Of the 45 read, 44 export again; the exception `EndofTrafficJamNeighboringLaneOccupied` names an entity `name_in_global_scope` that does not exist in the file.

(d) Round trip: ring -> 1.7, 1.8, 1.9 -> import -> same source (0 differences) -> export again: identical text in all three (test). Nine scenarios x three OSC versions: export -> import -> export identical text, 27 of 27 (test).

### OpenDRIVE files (version in header, roads and junctions, esmini worst difference in mm on the same file, check result)
| file | version | roads / junctions | esmini worst mm | check |
|---|---|---|---|---|
| Ex_Bidirectional_Junction.xodr | v1.8 | 6r 1j | 0.00 | ok |
| Ex_Camber_Straight_Profile.xodr | v1.8 | 1r 0j | 0.00 | ok |
| Ex_CrossFall_LeftTurn_1.xodr | v1.8 | 1r 0j | 0.00 | ok |
| Ex_CrossFall_LeftTurn_2.xodr | v1.8 | 1r 0j | 0.00 | ok |
| Ex_Roof_Profile_1Strip.xodr | v1.8 | 1r 0j | 0.00 | ok |
| Ex_Entry_Exit.xodr | v1.8 | 6r 2j | 19.10 | ok |
| Ex_Lane-Border.xodr | v1.8 | 1r 0j | 0.00 | ok |
| Ex_Lane-Width.xodr | v1.8 | 1r 0j | 0.00 | ok |
| Ex_Lane_MultiLaneLayer.xodr | v1.9 | 1r 0j | 0.00 | check 1 [Road 1 links to missing road 2] |
| Ex_LHT-Complex-X-Junction.xodr | v1.8 | 16r 1j | 0.21 | ok |
| Ex_Line-Spiral-Arc.xodr | v1.8 | 1r 0j | 0.01 | ok |
| Ex_Motorway_roadworks_temporary_layer_lane_offset.xodr | v1.9 | 1r 0j | 0.00 | ok |
| Ex_Object-Surface.xodr | v1.8 | 1r 0j | 0.00 | ok |
| Ex_Objects.xodr | v1.8 | 1r 0j | 0.00 | ok |
| Ex_Parkingspace_Rectangular.xodr | v1.8 | 1r 0j | 0.00 | ok |
| Ex_Parkingspace_rhomboid.xodr | v1.8 | 1r 0j | 0.00 | ok |
| Ex_Pedestrian_Crossing.xodr | v1.8 | 2r 1j | 0.00 | ok |
| Ex_Poly3.xodr | v1.8 | 1r 0j | 9400.21 | ok |
| Ex_Railway-Station.xodr | v1.8 | 3r 0j | 0.00 | ok |
| Ex_Railway-Switch.xodr | v1.8 | 3r 0j | 0.00 | ok |
| Ex_Signal-Dependency.xodr | v1.8 | 1r 0j | 0.00 | ok |
| Ex_Simple-LaneOffset.xodr | v1.8 | 1r 0j | 0.00 | ok |
| Ex_Slip_Lane.xodr | v1.8 | 24r 7j | 0.00 | ok |
| Ex_SmoothObjectOutline_traffic_island.xodr | v1.5 | 5r 0j | 0.00 | ok |
| Ex_TrafficIsland-CornerRoad.xodr | v1.8 | 1r 0j | 0.00 | ok |
| UC_2Lane-RoundAbout-3Arms.xodr | v1.8 | 15r 3j | 0.01 | ok |
| UC_5Road_Junction.xodr | v1.8 | 22r 1j | 0.01 | ok |
| UC_T_Junction.xodr | v1.8 | 9r 1j | esmini refuses (signal beyond road end) | check 1 [Road 6 length differs from its geometry] |
| UC_X_Junction.xodr | v1.8 | 18r 1j | 0.01 | ok |
| UC_LHT_Complex-TrafficLights.xodr | v1.8 | 16r 1j | 0.01 | ok |
| UC_Motorway-Exit-Entry-DirectJunction.xodr | v1.8 | 35r 8j | 0.01 | ok |
| UC_Motorway-Exit-Entry.xodr | v1.8 | 43r 8j | 0.01 | ok |
| UC_ParamPoly3.xodr | v1.8 | 9r 1j | 135.42 | ok |
| UC_RoadShape.xodr | v1.8 | 1r 0j | 0.00 | ok |
| UC_Simple-X-Junction.xodr | v1.8 | 16r 1j | 0.01 | ok |
| UC_Simple-X-Junction-TrafficLights.xodr | v1.8 | 16r 1j | 0.01 | ok |
| AB_RQ31_Crest.xodr | v1.6 | 1r 0j | 0.00 | ok |
| AB_RQ31_R2000.xodr | v1.6 | 1r 0j | 0.08 | ok |
| AB_RQ31_Straight.xodr | v1.6 | 1r 0j | 0.00 | ok |
| AB_RQ36_Straight.xodr | v1.6 | 1r 0j | 0.00 | ok |
| fabriksgatan.xodr | v1.6 | 16r 1j | 6.25 | ok |
| SampleDatabase.xodr | v1.6 | 70r 10j | 0.21 | ok |
| Signalized_T_Intersection.xodr | v1.8 | 6r 1j | 0.00 | ok |

### OpenSCENARIO files (version, entities, events, number of named items not simulated)
| file | version | content | notes |
|---|---|---|---|
| CloseVehicleCrossing.xosc | v1.4 | ents 3 events 2 | notes 4 |
| CutIn.xosc | v1.4 | ents 3 events 1 | notes 0 |
| DoubleLaneChanger.xosc | v1.4 | ents 3 events 2 | notes 5 |
| EndOfTrafficJam.xosc | v1.4 | ents 3 events 2 | notes 1 |
| EndofTrafficJamNeighboringLaneOccupied.xosc | v1.4 | ents 4 events 1 | notes 0 |
| FastOvertakeWithReInitialization.xosc | v1.4 | ents 3 events 2 | notes 5 |
| Example_AniAction_LightAction_Veh_User.xosc | v1.2 | ents 1 events 0 | notes 2 |
| Example_ControllerAction.xosc | v1.2 | ents 1 events 0 | notes 2 |
| Example_LightAction_User.xosc | v1.2 | ents 1 events 0 | notes 2 |
| Example_LightAction_Veh.xosc | v1.2 | ents 1 events 0 | notes 2 |
| Example_RoadPosition_NoOrientation.xosc | v1.2 | ents 1 events 0 | notes 2 |
| Example_RoadPosition_Orientation.xosc | v1.2 | ents 1 events 0 | notes 2 |
| Overtaker.xosc | v1.4 | ents 2 events 2 | notes 3 |
| SequentialEvents_0-100-0kph_Explicit.xosc | v1.4 | ents 1 events 2 | notes 2 |
| SequentialEvents_0-100-0kph_Implicit.xosc | v1.4 | ents 1 events 2 | notes 2 |
| Signalized_T_Intersection.xosc | v1.4 | ents 2 events 3 | notes 4 |
| SimpleOvertake.xosc | v1.4 | ents 2 events 2 | notes 1 |
| SlowPrecedingVehicle.xosc | v1.4 | ents 2 events 0 | notes 0 |
| SynchronizedArrivalToIntersection.xosc | v1.4 | ents 2 events 1 | notes 7 |
| TrafficJam.xosc | v1.4 | ents 7 events 0 | notes 9 |
| TrailerConnect.xosc | v1.4 | ents 2 events 4 | notes 7 |
| acc-test.xosc | v1.1 | ents 2 events 7 | notes 5 |
| alks_cut-in.xosc | v1.1 | ents 2 events 1 | notes 4 |
| car_walk.xosc | v1.2 | ents 12 events 12 | notes 13 |
| cut-in.xosc | v1.1 | ents 2 events 3 | notes 4 |
| cut-in_environment.xosc | v1.3 | ents 2 events 10 | notes 5 |
| drive_when_close.xosc | v1.2 | ents 2 events 2 | notes 4 |
| follow_ghost.xosc | v1.1 | ents 1 events 5 | notes 4 |
| highway_merge.xosc | v1.0 | ents 6 events 3 | notes 11 |
| lane-change_clothoid_based_trajectory.xosc | v1.1 | ents 1 events 3 | notes 5 |
| lane-change_clothoid_spline_based_trajectory.xosc | v1.3 | ents 1 events 4 | notes 6 |
| lane-change_trajectory_wp.xosc | v1.2 | ents 1 events 0 | notes 3 |
| lane_change.xosc | v1.0 | ents 2 events 5 | notes 6 |
| light_state.xosc | v1.3 | ents 4 events 18 | notes 9 |
| ltap-od.xosc | v1.1 | ents 2 events 1 | notes 9 |
| pedestrian.xosc | v1.1 | ents 2 events 2 | notes 4 |
| roadworks_permanent_temporary_layers.xosc | v1.4 | ents 2 events 1 | notes 3 |
| slow-lead-vehicle.xosc | v1.0 | ents 2 events 1 | notes 3 |
| speed-profile.xosc | v1.2 | ents 2 events 2 | notes 4 |
| swarm.xosc | v1.3 | ents 1 events 0 | notes 3 |
| synchronize.xosc | v1.1 | ents 7 events 0 | notes 9 |
| traffic_lights.xosc | v1.3 | ents 3 events 9 | notes 6 |
| trailers.xosc | v1.1 | ents 7 events 0 | notes 12 |
| trajectory-test.xosc | v1.0 | ents 2 events 4 | notes 3 |
| two_plus_one_road.xosc | v1.2 | ents 2 events 2 | notes 4 |

## 5. Limits of this work
* The version list in the Save menu and the problem list were not tried in Chrome in this session (syntax checked, logic covered by the pure functions). Check by hand once.
* The 1.7 enumerations come from the `scenariogeneration` copy, because ASAM has no online 1.7 spec or XSD page.
* Foreign files that declare a paramPoly3 `length` that is not the true arc length are normalised to the declared length (the curve shape is kept, a few mm of s). Not simulated: left hand traffic, layers, junction priority and boundary, cross-section surface, continuous objects.
* DSL 2 reader and writer are unchanged; OSI, OpenCRG not touched.

## 6. Sources
* OpenDRIVE 1.9.0 spec: https://publications.pages.asam.net/standards/ASAM_OpenDRIVE/ASAM_OpenDRIVE_Specification/v1.9.0/specification/index.html (chapter 5 backward compatibility, annex G revision history 1.8.0 and 1.9.0). Files: `.../latest/specification/_attachments/generated/ASAM_OpenDRIVE_v1-9-0_xsd_schema_files.zip`, `..._examples_and_use-cases.zip`; 1.8.1: `.../v1.8.1/specification/_attachments/generated/ASAM_OpenDRIVE_v1-8-1_xsd_schema_files.zip`.
* OpenSCENARIO XML 1.4.0 spec: https://publications.pages.asam.net/standards/ASAM_OpenSCENARIO/ASAM_OpenSCENARIO_XML/v1.4.0/index.html (chapter 5 backward compatibility, class pages `generated/content/*.html`). Files: `.../latest/_attachments/generated/ASAM_OpenSCENARIO_v1.4.0_Schema.zip`, `_Migration.zip`, `_Examples.zip`.
* esmini v3.13.0 (MPL-2.0): https://github.com/esmini/esmini ; the 25 files of its `resources/xosc` were read as test data only.
* Market notes: `research_notes/TaniWorld competitor analysis/market_and_standards.md` (section 2).

## 7. Open points
1. `net.js` still uses p = s/length inside the simulator (renderer and sensors see the linear parameter); only files and scenario positions are mapped. To have the same inside, `arcmap.js` could be used in `planPoint`/`compile` (it moves curved connectors by up to 1.5 m and road 393 by up to 82 m along the road).
2. 30 NCAP scenarios still behave differently in esmini (list in section 4): controllers and launches of the light simulation need their own events in the file.
3. Write lane layers, junction priority and boundary only when we have data for them.
4. Parameter and variable actions and conditions, relative speed, end of road, traffic signal controllers, catalogs (a catalog reader needs file access; in the browser the user would pick the folder).
5. A real traffic light switch in the 3D world from the `signal` action.

## 8. Deleted scratch data
At the end of the work I deleted `C:\Users\Admin\AppData\Local\Temp\claude\s\977782174111\scratchpad\standards113` (203 MB: schemas, ASAM and esmini example files, python venv, test output) and `F:\tmp\tanitsim\standards113` (194 MB: esmini v3.13.0 binary and its zip). Both can be downloaded again from the links in section 6. Full suite after the work: 631 tests, 625 pass, 4 skipped, 2 fail (`braking and a constant circle give the expected signs and sizes`, `GNSS: rate, latency, error size by grade`: sensor tests of another helper, not touched by this work).

## 9. Follow-up of 22 Dec (arc length, esmini collisions)
Second scratch data deleted at the end: `C:\Users\Admin\AppData\Local\Temp\claude\s\977782174111\scratchpad\s113b` (38 MB: schemas, venv, test output) and `F:\tmp\tanitsim\standards113b` (194 MB: esmini v3.13.0). Full suite after the follow-up: 636 tests, 631 pass, 4 skipped, 1 fails (`mesh rules: names first, then shape; unknown stays unlabelled`, a test of another helper; the two sensor tests from section 8 pass now). `tests/standards113.test.mjs` has 18 tests (20 with the schemas).
