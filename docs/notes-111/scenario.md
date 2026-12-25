# Scenario tooling (TaniWorld 0.111, topic `scenario`)

Files owned: `src/xodr.js`, `src/osc.js`, `src/story.js`, `src/ncap.js`, `src/scenario-ui.js`, `src/scenario-ui.css.js`, `tests/scenario111.test.mjs`, this note, `docs/notes-111/scenario-evidence/`.
All logic modules are pure (no `three`, no DOM except `scenario-ui*.js`, no `Math.random`/`Date.now` in simulation). Run the tests with `node --test tests/scenario111.test.mjs` (13 s, 20 tests, 2 of them use an independent XSD validator and are skipped when it is missing).

## 1. Integration (what the owner of the shared files has to do)

Nothing below is applied, because the shared files are not mine.

### 1.1 Start a scenario in a zone
```js
import {buildNcap} from './ncap.js'            // or parseOsc1 / parseOsc2 / a JSON model
import {egoStart,startStory,egoCommand,storyStatus,finishStory} from './story.js'
const model=buildNcap('CCFtap',{v:15,vt:45})   // model {schema:'tani.scenario/1',...}
const net=sim.world.net                         // OpenDRIVE network of the zone
const st=egoStart(net,model)                    // {x,z,h,speed} world position of the ego
const sim=createSim(zoneIndex,{start:{x:st.x,z:st.z,h:st.h},speed:st.speed})   // NCAP City is zone 30
startStory(sim,model)                           // installs sim.story={data,before,after}, spawns the actors
// per tick: stepSite already calls sim.story?.before?.(sim,dt) / .after?.(sim,dt)
step(sim,egoCommand(sim))                       // {throttle,brake,steer,reverse} of the scripted ego; or use the user's own controls
const s=storyStatus(sim)                        // plain data for a HUD: t, events, collisions, criteria, minTTC, log
```
* `model.map` is `{kind:'ring'}` (the TaniWorld network) or `{kind:'custom',source}` (a net source object, for example from `parseXodr`). For a custom map pass the compiled net to a zone with `site:'map'`, `cfg.map=source`.
* With `sim.world===undefined` (first world) only `world` and `rel` positions work, ego relative to `sim.ego`. Lane and road positions need a network.
* `finishStory(sim)` returns `{collisions,criteria,minTTC,minDistance,...}`. `sim.story.data` is plain JSON, `attachStory(sim,{})` re-installs the hooks after a save/load.
* Controllers of the ego (`model.ego.controller`, combine with `+`): `cruise`, `aeb`, `acc`, `elk`, `lka`, `isa`, `driver`, `pilot`. `egoCommand` implements pedals and pure pursuit steering for them. They are models for testing, not copies of a manufacturer's system.
* 2D preview and tests use `lightSim(model,{net})` / `stepLight(sim)` / `runLight(model,{net})`: a kinematic ego on the same lane geometry, 60 Hz, about 40 ms per scenario.

### 1.2 Editor
```js
import {scenarioEditor} from './scenario-ui.js'
const ed=scenarioEditor({getSim:()=>sim,run:(model,{map})=>{...start in 3D as 1.1...},pause:on=>{...},toast:msg=>{...},close:()=>{...}})
ed.open()          // full screen overlay (document.body); ed.close(); ed.element; ed.load(model); ed.loadText('xodr'|'osc1'|'osc2'|'json',text)
```
`pause(true)` is called on open and `pause(false)` on close. `run` receives a deep copy of the model and `{map:{kind:'ring'}|{kind:'custom',source}}`. The CSS is injected once as a `<style>` from `scenario-ui.css.js`. Esc closes, Ctrl+Z/Y undo/redo, Space plays, F fits, 1-4 select tools. Mouse, touch (pinch, drag) and keyboard work.

### 1.3 Patches wanted in shared files (not done)
1. `view.js` (renderer): draw actors with `scripted:true`: `kind` is `car|truck|bus|cyclist|person|robot|cone`; `label` (name), `model` (a catalogue model, `door`, `speed-NN` sign), `w,l,height`, `hidden` (skip), `hazard`/`avatar` as the other actors. People need their animation fields (`step`, `gait`) set by the renderer from `v`. Objects with `model:'speed-NN'` are speed signs (`SLA` scenario), `model:'door'` is a thin plate.
2. `main.js`: menu entry that creates `scenarioEditor(...)`, the `run` callback (section 1.1), a HUD from `storyStatus(sim)`, and the weather hook: `storyStatus(sim).environment` carries `{timeOfDay,weather:{rain,snow,fog,cloud},friction}`, apply on change.
3. `sim.js`: nothing, `stepSite` already calls the hooks.
4. `server.mjs`: nothing, all new files are flat `src/*.js`.
5. Optional: put `ncapTour` into a "NCAP tour" button: `import {ncapTour,buildNcap}`; each entry is `{id,params,label,group}`; start them one after the other, `storyStatus(sim).done` tells when to advance.
6. Real vehicle physics reverse launches (`CPMRCm`, `CPMRCs`) lag behind the nominal timing, see limits.

## 2. Formats

### 2.1 OpenDRIVE (`xodr.js`)
`parseXodr(text,limits)` -> net source object (the object `compile()` in `net.js` takes; `source.warnings` lists anything dropped). `writeXodr(source,{date})` -> OpenDRIVE 1.7 text (also readable by 1.8 tools). Everything TaniWorld adds (district, material, bridge, trail, junction arms/rule/main/program, lane height/speed/material, objects with model data, signals, net origin, name) is stored as JSON in `<userData code="taniNet|taniRoad|taniLane|taniObject|taniSignal|taniJunction">`, so ring -> xodr -> ring is lossless (test: 0 differences in the whole 394-road ring, 758 KB, write 50 ms, parse 40 ms). Foreign files: borders are converted to widths with a warning, unknown lane/object types map to valid enums, `laneOffset`, elevation, superelevation, `poly3`/`paramPoly3`, junction connections and signals are read. Limits: 64 MB, 4M nodes, depth 64, 20000 roads, 200000 geometries. The XML reader never expands entities and ignores DOCTYPE, rejects duplicate attributes, control characters, non-finite numbers. Output was validated against the OpenDRIVE 1.7 XSD (`opendrive_17_core.xsd`) with `xmlschema`: 0 errors for the full ring.

### 2.2 OpenSCENARIO 1.x (`parseOsc1`, `writeOsc1`)
Writer emits revMinor 1.2, reader accepts 1.0 to 1.3 (`<ParameterDeclaration>`, `${expr}` with + - * / and parentheses). Supported: ScenarioObject (Vehicle, Pedestrian, MiscObject) with BoundingBox, Teleport/Speed init, World/Lane/RelativeLane/RelativeObject/RelativeWorld positions, Story/Act/ManeuverGroup/Maneuver/Event, SpeedAction (absolute/relative, step/linear/sinusoidal, rate/time), LaneChange, LaneOffset, FollowTrajectory (polyline, clothoid), LongitudinalDistance (gap), Visibility, LightState, Teleport, Environment (time of day, rain, snow, fog, cloud, friction), triggers: SimulationTime, TimeToCollision, Distance, RelativeDistance, ReachPosition, Speed, TimeHeadway, StoryboardElementState, Collision, StandStill, TraveledDistance, Acceleration, conditionEdge rising/none, conjunction groups = `all`, several StartTriggers = `any`. Extras with no OSC 1 place travel in `ParameterDeclaration`s (`tani_criteria`, `tani_meta`, `tani_name`, `tani_offtime`) and entity `Property`s (`tani_category`, `model`, `isEgo`, `tani_egoopts`). Everything else is reported in `model.warnings` and is not silently dropped. Output validated against `OpenSCENARIO_1_2.xsd`: 0 errors for six NCAP models and a free scenario with every action type (the copy of the XSD in the `scenariogeneration` Python package declares `LightType`/`AppearanceAction` as sequences instead of choices, the official schema uses choices, those two messages are filtered in the test and nothing else).

### 2.3 OpenSCENARIO DSL 2 subset (`parseOsc2`, `writeOsc2`)
```
scenario NAME:
 Ego: vehicle
 Car: vehicle|pedestrian|target
 do parallel:               # also serial, one_of
  Ego.drive() with:
   speed(50kph, at: start)
  serial:
   wait elapsed(1.5s)       # elapsed, ttc(A,B), speed(A), distance(A,B), headway(A,B), a rule < > <= >= ==
   Car.change_speed(target: 0kph, rate_peak: 4mps2)   # or duration:
   Car.change_lane(side: left, num_of_lane_changes: 1, duration: 3s)
   Car.walk(speed: 1.4mps)
   Car.stop(rate_peak: 6mps2)
```
Units: m km cm mm s ms min kph mps mph mps2 deg rad g. Positions, entity dimensions/models, criteria, environment, trajectories and anything else that has no DSL form is preserved in one `#@tani {json}` pragma comment line and a `# not expressible` note, so a DSL file written here reads back to the same behaviour (test: all 58 NCAP scenarios, same collisions at the same time and impact point). Foreign DSL files: unsupported statements become warnings.

### 2.4 Scenario model `tani.scenario/1`
`{schema,name,description,map,ego:{name,start,speed,controller,...},entities:[{name,category,start,speed,dims?,model?}],acts:[{name,events:[{name,entity,trigger:{all|any:[cond]},action|actions,delay}]}],environment,criteria:[{type,...}],parameters,meta,duration,warnings}`. Positions: `{lane:{road,s,lane,offset}}`, `{world:{x,y,h}}` (OpenDRIVE x east, y north, h ccw from east, same as the xodr), `{rel:{to,dx,dy}}` (ahead, left), `{road:{...}}`, `{relLane:{...}}`. Conditions: time, ttc, distance, relativeDistance, reachPosition, speed, headway, afterEvent, inLane, standStill, collision, traveled, acceleration. Actions: speed, laneChange, laneOffset, trajectory, follow, gap, stop, appear, disappear, light, teleport, wait (+ signal, environment). Criteria: collision, minTTC, impactSpeed, speedReduction, laneDeparture, minDistance, reached, speedLimit. Engine facts: 60 Hz, constant-velocity TTC, SAT oriented-box collision with sub-tick bisection, impact location as percent of the ego width from the near (right) edge, `lateral`/`pctLength`/`side` recorded.

## 3. Euro NCAP City (`ncap.js`)
`ncapScenarios` (58): `{id,name,group,protocol,section,summary,speeds,impact,parameters,defaults,grid(),build(params),score(result)}`, `buildNcap(id,params)`, `ncapScenario(id)`, `ncapTour` (`[{id,params,label,group}]` in protocol order), `ncapGroups`, `ncapMap()` (`{source,net}` of the ring), `sBendMap()`, score helpers. Placement: car-to-car, motorcycle and VRU rear/crossing/longitudinal scenarios on `Car-to-car straight` (road 79, impact point at 300 m), junction scenarios on the north crossing with `City street south/north/west/east`, lane departure and assistance on `Lane support straight`, the S-bend on a generated custom map (`m.map.kind==='custom'`).

Groups: Frontal car-to-car (CCRs CCRm CCRb CCFhos CCFhol CCFtap CCCscp), motorcyclist (CMRs CMRb CMFtap CMCscp), pedestrian (CPLA CPNA-25/-75 CPFA-50 CPNCO-50 CPTAfs/fo/ns/no), bicyclist (CBLA CBNA CBNAO-50 CBFA-50 CBTAfs/ns/fo/no), Low speed (SfS variants of CCCscp CMCscp CCFtap CMFtap, CBNAO-LS, CPMRCm CPMRCs CPMFC CBDA), Lane departure (LKA-solid LKA-dashed ELK-edge ELK-oncoming ELK-overtaking ELK-blindspot ELKm-oncoming ELKm-overtaking), Assistance (ACC-cutin ACC-cutout ACC-CCRs/CCRm/CCRb ACC-VRU SLA Sbend), US NCAP (US-LVS US-LVM US-LVD US-PAEB US-LDW).

### Sources (all fetched and read in this session)
* Euro NCAP Crash Avoidance - Frontal Collisions v1.2, July 2026 (implementation January 2026): https://cdn.euroncap.com/cars/assets/Euro_NCAP_Protocol_Crash_Avoidance_Frontal_Collisions_v1_2_220d87e28a.pdf
* Euro NCAP Crash Avoidance - Low Speed Collisions v1.2: https://cdn.euroncap.com/cars/assets/Euro_NCAP_Protocol_Crash_Avoidance_Low_Speed_Collisions_v1_2_3d24fa41ea.pdf
* Euro NCAP Crash Avoidance - Lane Departure Collisions v1.2: https://cdn.euroncap.com/cars/assets/Euro_NCAP_Protocol_Crash_Avoidance_Lane_Departure_Collisions_v1_2_4c2613beca.pdf
* Euro NCAP Safe Driving - Vehicle Assistance v1.2: https://cdn.euroncap.com/cars/assets/Euro_NCAP_Protocol_Safe_Driving_Vehicle_Assistance_v1_2_b6fb486fa6.pdf
* Euro NCAP Assisted Driving v1.2: https://cdn.euroncap.com/cars/assets/Euro_NCAP_Protocol_Assisted_Driving_v1_2_7150e4e41e.pdf
* Euro NCAP LSS test protocol v4.3 (legacy LKA names and tolerances): https://cdn.euroncap.com/media/79865/euro-ncap-lss-test-protocol-v43.pdf
* NHTSA NCAP ADAS final decision, Federal Register 2024-27447 (3 Dec 2024, applies from model year 2027 after the 2025 delay): https://www.govinfo.gov/content/pkg/FR-2024-12-03/html/2024-27447.htm
* **C-NCAP: no primary source could be read, it is not implemented and not claimed.**

### Measured geometry (tests)
Without ego braking, the light simulation hits the nominal impact in all 58 scenarios (lateral error at most 0.01 m for straight ones, at most 0.1 m for the turning pedestrian ones, time at most 0.15 s, ACC variants only checked for the impact point). With the full vehicle physics (`createSim(30)` + `egoCommand`): CCRs 50.0 %, CPNA-25 24.8 % (nominal 25), CCCscp 49.9 %, CBNA 50.0 %, CCCscp-SfS 51.3 %, CCFtap 53.9 % (turn, tolerance 0.35 m), CPTAfs 58.3 %. A braking and steering ego (`aeb+elk`, `lka`) avoids every scenario except those that are physically unavoidable at the chosen closing speed or by design: CCFhos, CCFhol, CCFtap, CMFtap (and SfS), CBTAfo/no, ACC-cutin at TTC 0, CBDA (the door hits the bicycle, the ego is parked).

## 4. Limits and approximations (honest list)
* Euro NCAP tables were read, but the generators use the default parameters and the grid lists the speed/impact cells; where a figure could not be read with certainty it is marked in the code comment. CCRm target speed uses the rule `max(20, v-60)` read from the table. The score bands (green 1.0 / yellow .75 / orange .5 / brown .25 / red 0) follow the protocol colour scheme, but the exact speed reduction bands per test cell were taken from the 60 km/h example and scaled, not read for every cell.
* Turn paths of CCFtap/CMFtap/CPTA/CBTA are lane centre lines of the ring junction, not the protocol clothoid (radii 9/11.75/14.75 m table). CBTA impacts are front corner contacts (lateral about 1.1 m), because a bicyclist riding alongside meets the corner first. CCCscp obstruction objects use the standard obstruction positions.
* The S-bend (steering assistance) is rebuilt from the clothoid/radius/length table; the exact entry/exit pieces are approximate. With `cruise` the ego follows the road line, so the criterion passes without any assistance.
* LKA tolerances use the legacy LSS values (0.3 m solid, 0.4 m dashed line crossing); the 2026 protocol only tests ELK, so LKA scenarios are kept for the old name set.
* Real vehicle physics: reverse launches (CPMRCm, CPMRCs) arrive 0.5 to 1.3 s later than the light simulation, because the real drive train accelerates slower than the commanded 1.5 m/s2; the impact point of CPMRCm is 0.7 m off. Forward launches (SfS) match within 0.02 s.
* The ego "controllers" are simple models (AEB: TTC 1.5 s and 9.5 m/s2 braking, ELK: lateral correction within 1.6 s). Do not read them as the behaviour of a real vehicle.
* The editor was tested in headless Chrome only (1280x720 and 1920x1080, mouse). Touch handling (pointer events, pinch) is implemented but was not tested on a device. Entity dragging snaps nothing to lanes (use "Snap to lane"). "Flip direction" of a road is not implemented. Imported roads can only be reshaped by dragging their end points (replaced by a smooth curve); roads drawn in the editor keep their control points.
* "Run in 3D" only calls the `run` callback, the 3D side was not tested here.
* No real-footage or rendering test was possible from this module.
