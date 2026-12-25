# robots (0.111): Unitree G1 and H1 walking in the simulator

Real Unitree geometry (MuJoCo Menagerie, BSD-3) driven by joint angles recorded from Unitree's own pre-trained walking policies run closed-loop in MuJoCo
(unitree_rl_gym `deploy_mujoco`: 500 Hz physics, 50 Hz policy, same model, PD gains, observation). No invented animation, except the arm swing (below).

## Files (all mine)
- `src/robot-motion.js` (202 kB) generated data: per robot a 7 x 5 grid of 48-frame loops at 60 Hz (policy period 0.8 s) over command vx in {0,.2,.4,.6,.8,1.0,1.2} m/s and wz in {-.8,-.4,0,.4,.8} rad/s, the static standing pose, a stumble and four push-falls (front/back/left/right).
  Channels: joints, pelvis height, pitch, roll, yaw sway, forward/side sway. Measured mean velocity `u` and yaw rate `w` per cell (policy tracks the command to ~5 %).
- `src/robot-walk.js` pure logic: `robotPose(actor)`, `robotSpeeds(id)`, `dimensions(id)`, `cycleLength(id,v,w)`, `gaitPhase`, `soles(id,pose)`, `lowestSole`, `jointNames`, forward kinematics.
- `src/robots.js` three: `robots(loader?)` -> `{robot(id,model), preload(models?), stats, dimensions, speeds}`; `group.userData.step(actor, footHeight)` (footHeight: number or the simulator's `footHeight(actor)` function), `setNight(x)`, `setPose(map,base)` (debug).
- `public/robot-g1.glb`, `public/robot-h1.glb`: one node per link named as in the MJCF (`extras.joint`, `extras.axis`), children `<link>__hi` / `<link>__lo` (LOD switches at 16 m), metres, looking along -Z. Pelvis node is placed by robots.js.
- `tools/robots111-sim.py` (policy runner), `-record.py` (cycles, standing), `-falls.py`, `-motion.py` (packs the JS), `-glb.py` (GLB builder), `-compare.py`, `-studio.mjs`, `-sheets.mjs`, `-falls-sheet.mjs`; `tests/robots111.test.mjs` (8 tests, all pass).
  Rebuild: python venv with `mujoco torch(cpu) numpy scipy pillow pyyaml trimesh fast-simplification`; run sim/record/falls/motion/glb in that order (see headers).

## Actor interface
`actor = {v, stride, robot:'g1'|'h1', mode:'walk'|'stand'|'fall'|'stumble', w?, turn?, phase?, fallTime?, fallDir?, night?}`
- `stride` = metres walked; robots.js integrates the gait phase `ds / cycleLength(v,w)` (so a speed change never makes the phase jump) and falls back to the closed form `stride / cycleLength` after a jump or backwards seek. Pass `phase` yourself to be fully stateless.
- `w` yaw rate rad/s (selects arc cells), `turn` metres of stepping on the spot, `fallDir` 'front' = pushed forward ... 'right', `fallTime` seconds since the push (tracks are 3.2 s; leg joints go limp 0.3-2.1 s in).
- `night` 0..1 lights the G1 visor ring (shared state via `setNight`).
- Speed range of the policies: G1 0 .. 1.08 m/s, H1 0 .. 1.12 m/s (`robotSpeeds`). Faster actors are clamped to the fastest cycle and WILL skate (the simulator's zebra crossers walk at 2.0 m/s).
- Collision boxes `[w,h,l]` standing: G1 [.50,1.32,.32], H1 [.62,1.80,.38] (the G1 is a 1.32 m robot, the H1 1.80 m).
- Seating: walking cells are shifted by the mean sole sink of the recording (<= 8 mm), standing is seated exactly on the ground.
- Policy quirks handled: H1 drifts sideways up to 6 degrees, the body is yawed against the drift so the feet do not skate.

## Integration (lead): exact patch tested in a private copy
`src/view.js` (all of it is what produced `robots-evidence/zebra-*.jpg`):
```js
import {robots} from './robots.js'
const rig=robots()
// in the actor loop of update(): choose the mesh
const robotId=ped&&robotOf(a)            // e.g. a.robot, set by the scenario; 'g1'|'h1'|null
const key=(a.appearance?a.id+'/'+a.appearance:a.id)+(robotId?'/'+robotId:'')
... ped?(robotId?rig.robot(robotId,robotId):walker(A.fleet,a.id,a.appearance)):...
if((ped&&!robotId)||a.kind==='cyclist')world.lightWalker(m)     // robots use plain MeshStandardMaterial
... else if(robotId)o.userData.step({...a,robot:robotId,mode:a.fall?'fall':'walk',fallTime:a.fallTime,night},footHeight)
```
`footHeight` in view.js is a function; robots.js accepts it. `sim.js` for robot actors: limit `v` to `robotSpeeds(id).max` (zebra() uses 2.01 m/s) and give them `dimensions(id)` boxes. In my demo copy I set the crossing speed to 1.02 m/s and its start-time test to `t+.32+3<26`, and added a companion walker at `s+1.15`.
Pixels / depth / ID passes: plain meshes in a hierarchy, no vertex hooks; `rasterId` can be set on `group` children by `maps.mark(m,id)` as for other fleet meshes.
Server: only `.glb` and `.js`, flat names: nothing to change.

## Measured
- Closed-loop recordings: 34 cells per robot all stable (no fall), loop-closure error of the 8-cycle mean <= 4.3 mrad (0.25 deg) before the (linear) closure; cycle length = speed x 0.8 s: 0.16 m at 0.2 m/s ... 0.87 m at 1.08 m/s.
- Foot slide (flat-foot stance, centroid of 4 sole points, world frame, 8 s runs, `tests/robots111.test.mjs`): G1 straight 0.3-1.0 m/s mean 2.4-3.5 mm, max 6.4 mm; G1 arcs (w = +-.4, .7) max 11-19 mm. H1 straight mean 3.2-12.3 mm, max 17.2 mm (at 1.0 m/s); H1 arcs max 8.6-10.9 mm. Test limits: 20 mm straight, 26 mm arcs.
- Soles: standing exactly 0 mm; walking lowest sole -8 .. +2 mm over the cycle (limit +-12 mm).
- MuJoCo vs browser, same pose, same camera: `robots-evidence/cmp_g1.png`, `cmp_h1.png` (left MuJoCo render of the Menagerie MJCF, right browser): legs, pelvis tilt, arm rest pose coincide, i.e. the joint axes / signs / zero poses are right. Also asserted by the test: GLB joint axes == MJCF axes mapped (x,y,z)->(-y,z,-x).
- Push tracks: G1 stumble survives a 140 N x 0.25 s push, falls at 250 N (every direction); H1 stumble 260 N, falls at 250-350 N. G1 'front' ends kneeling/propped on the welded arms (z .33), the others lie flat.

## Honest limits
- The policies of unitree_rl_gym lock waist and arms (the 12/10-DoF models weld them), so the arm swing (opposite hip, gain .85 G1 / 1.5 H1, waist counter-rotation) is a reflex rule, not recorded. In falls the arms stay in their rest pose (the sim had them welded forward, so the G1 front fall rests on them).
- No fingers (G1 rubber hands only), the G1 head opening is closed by an invented visor ellipsoid + ring; H1 has the skeletal Menagerie head.
- No run gait: 1.1 m/s is the limit of both policies. Starts/stops are blends of the stand pose and the 0.2 m/s cycle (transitions were not recorded separately).
- Phase from stride is closed form only while the speed is constant; with changing speed robots.js integrates (state), so a backwards seek may start a robot a fraction of a cycle off.
- Go2 quadruped not delivered. Mesh decimation is feature-preserving to ~6-10 mm; torso of G1 still shows mild faceting in extreme close-ups.
- Per instance: 3 draw groups of ~35 meshes (hi) / ~35 (lo) and 3 shadow quads; LOD switch at 16 m.

## As integrated in 0.111
`view.js` places the group at `actor.ground`, so `actors.js` passes 0 as ground. Passing `footHeight` lifted everybody by 15 cm because the pose state has no lateral position.
