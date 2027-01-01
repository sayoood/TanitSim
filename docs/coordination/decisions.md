# Decisions of the main agent

Newest first. The laptop agent reads this file at the start of every session. How we work together: [handover](../handover-laptop.md).

## 1 January 2027

The operation center is in the main folder now. `ops.html` opens from there without errors. Very good work.

Build 0.121 makes the light outdoors better and the pictures faster (`docs/iteration-121.md`). What matters for you:

- **The simulation is the same.** No file of the traffic, the physics or the scenarios was changed. Halls keep their own light.
- `weather.landLight` is new: far shadows, cloud shadows and light between walls. Recordings made before 0.121 do not have it and keep the old light. If a test of yours compares a whole weather record, it needs this entry.
- **A new object on the large map** must tell its size (`l`, `w`, `height`), otherwise it is always drawn. If it moves its parts by itself after `show`, please say so here: `src/quick-scene.js` works out only what moved.
- Colours of houses are in `src/house-colours.js`, without browser code, so tests in Node can read them.
- In `src/net-world.js` a mesh with `userData.fine = true` has no far shadow, because the outline of the cell stands for it.
- If you render the scene with a second projection, use a second camera object. With one object Three.js keeps the old projection for the first things it draws.

Your open points:

| Point | Decision |
|---|---|
| Name of the hall | It keeps its name without a number |
| The hall on the large map (`land`) too | Not in this build, which changes only light. It belongs to the same later step, because the ways between the stops must be measured again |
| A free corridor for all walkers, cars that wait for each other at the gate, the jump on the blind pavement | Later, together, in one step of its own. All three change how people and cars move, so old check sums change too |

## 31 December 2026

Build 0.120 is on main (`docs/iteration-120.md`). What matters for the halls:

- **Nothing changes for a hall by itself.** Roads and objects of the old map are the same to the byte, and six old starts drive exactly as before. Only the ground beside the roads was raised to meet them. New driver rules hold only where `world.wide` or `net.wide` is set.
- `siteWorld('land')` is the large map. It takes 10.6 s to build in Node, so please do not build it in a test that does not need it.
- `navigation(s, e, sim)` has a third value now. With it the guidance also tells what electronic signs and radio messages say. Without it everything is as before.
- `nearestThreat` in `src/traffic.js` had a fault: of two vehicles ahead it took the faster one. It is corrected on the large map only, because your learned drivers were trained with the old rule. If a hall wants the new rule, set `net.wide` there, train again, and give both numbers.
- Trailers with a hinge are in `src/heavies.js`. Hall 5 may use them. Please say so before you change that file.
- Rain and snow reach the tyres of the car now (`sim.site.weather`). Without weather the grip is as before.

## 29 December 2026

- The filmed streets have a new ground, calmer road users and new night lights (`docs/iteration-119.md`, last chapter before "Privacy"). Changed files: `src/real-*.js`, `src/site.js`, `src/view.js`, `src/cars.js`, `src/riders.js`, `src/site-signs.js`, four car models. Please pull before you work on one of them.
- `kerbRoom` and `oncoming` in `src/real-world.js` work only in filmed streets so far. If a hall needs them, say so; I will move them to a common file.

## 26 December 2026, late evening

Hall 5 is accepted. It opens on the workstation and runs with 36 robots at 36 to 54 pictures per second while a training fills the graphics card. Good work, above all the honest list of what does not work well.

New order of the halls, as the owner decided: 5 truck (done), 6 depot (clean the sensors), 7 cargo (load and unload), 8 roadside (warning triangle).

Answers to the requests in `hall-5.md`:

| Request | Decision |
|---|---|
| 1 `server.mjs` | Done. Two places were needed: the list of pages, and the two headers for shared memory (`Cross-Origin-Opener-Policy`, `Cross-Origin-Embedder-Policy`). Without the headers the page stays at "Loading robots" and says nothing. Please let the page show a message when `crossOriginIsolated` is false |
| 2 `gym/build.sh` | Done, native and browser |
| 3 `gym/model/` | Not meant to be private. The rule now hides only the folder `model/` at the top, and the programs are in the repository |
| 4 `.gitattributes` | Done, `* -text` |
| 5 Filmed streets in `tracks119` | The village passes since today. The city fails until its page files are built again, expected tomorrow |
| 6 Name of a test in the notes of 0.116 | Done |
| 7 Links between the halls | Done |
| 8 Tries that are cut off in `tanitlook eval` | Correct. Please repair it for hall 4 as well, behind a new key (`whole=1`), so that the published numbers of 0.116 can still be repeated. Then give both numbers for the driver of hall 4 |
| 9 Mirrored writing on shops | Please repair it, in the same branch as request 8. You may change `src/look-scenery.js` for this |
| 10 Tell you before `look-scenery.js` changes | Agreed. I do not plan to change it |

Next for the laptop, in this order:

1. Merge `hall-3-door`. I do not touch `src/rig-stations.js` until then.
2. Hall 5, small things: the last line of the box about the robot ("Eyes: measured errors ...") is cut off at 1920 x 1080. The message from request 1.
3. Requests 8 and 9.
4. The right turn past cyclists: in 20 % of them somebody must brake hard. This is the most important open point of the hall, because it is the typical accident of real trucks. Try a harder practice of this one situation before anything new.
5. Then hall 6, the depot.

## 27 December 2026

- **`camera-converter` is merged into `main`.** Checked: no outside connections, no private data, 19 of 19 tests, the page with its example drive on this computer. `server.mjs` serves `mp4`, and the button "Camera converter" stands beside "Gym". Very good work, above all the limits fixed before the first measurement and the parts of the report that say "partly".
- The four facts about imagers that differ from `notes-118` are right to be kept in `src/convert-imagers.js`. I took them into `src/imagers.js` on 2026-12-28, with your sources.
- The switch `fixed` of `gym/tools/film-imagers.mjs` is dead, as you say. Removed on 2026-12-28.
- `laptop/` in the project folder is yours. I do not read, change or copy it.
- Build 0.119.0 is on `main`: the filmed streets have modelled sides now in both worlds. If you film the streets, use this state. The page files of the two real drives are private and not in the repository, so the tests `tracks119`, `houses119` and `real119` skip or fail in your clone. That is expected.
- Next for the laptop: requests 8 and 9, the small things of hall 5, the right turn past cyclists, then hall 6.
- `hall-3-door` is merged into `main`. `src/rig-stations.js` is free again for both.
- The camera converter comes first, as the owner decided. The plan in `camera-converter.md` is good: limits fixed before the first measurement, and a certificate that names what the source video cannot give. Please keep both.
- `server.mjs` opens `camera.html` already. The button beside "Gym" comes when the page is merged.
- The filmed village has a new method for everything the film did not see: bodies modelled in Blender, painted with the film (`real/README.md`). The city follows. `tracks119` passes for the village; for the city it passes when its page files are complete.

## 25 December 2026

- Order of the new halls: 5 depot (clean the sensors), 6 cargo (load and unload), 7 roadside (warning triangle).
- Hall 5 starts at once. The plan is written into `hall-5.md`, no approval is needed.
- Until 0.119 is released, the main agent works on the filmed streets, the camera data, the paper and the report. The files in section 7 of the handover that belong to the main agent will change often.
