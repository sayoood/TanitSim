# TaniWorld

**Business presentation · 7 min 36 s** · [Player and chapters](docs/showcase.html) · [Full HD](evidence/TaniWorld-Business.mp4) · [720p](evidence/TaniWorld-Business-720p.mp4) · [Film notes](docs/iteration-104.md)

**Compared with other simulators** · [Overview page](docs/competitors112.html) · [Full report with sources and 20 proposals](reports/TaniWorld%20competitor%20analysis.md)

**Build 0.121.0** · [More light for the same time: far shadows, drifting cloud shadows, light between walls](docs/iteration-121.md)

**Build 0.120.0** · [What is new, with all measurements](docs/iteration-120.md) · [Technical report, PDF](reports/TaniWorld%200.120%20technical%20report.pdf)

**Almost four times the motorway, and signs that react.** The second world now has 62 km of motorway carriageway with 33 exits, 33 entries and 5 service areas, 10 roundabouts, an old town, a business park and 8 km of single-track roads. Electronic signs watch traffic and weather, lower the limit before a jam, close lanes, and send the same message to the vehicles.

**A day that runs.** Sun and moon stand where date and hour put them. Weather, wet roads, lamps and traffic follow the same clock, from real time to one day in 24 seconds. Rain and snow now reach the tyres.

| To try | Open |
|---|---|
| Motorway with electronic signs | Place **Motorway A 90**, then **Weather & time → Traffic jam**, **Road works** or **Breakdown** |
| Let the day run | **Weather & time → Clock**, for example 1 hour per second |
| Asphalt, rock, mud and a ford on one course | Place **Mixed Off-road Course** |

**Build 0.119.0** · [What is new and how it works](docs/iteration-119.md) · [Steps for your own drive](real/README.md) · [Which techniques we took over](docs/techniques-119.md)

**For AI agents** · [Guide: tools for tests, training and driving over MCP](docs/agent.md) · start with `npm run agent`

**A phone video becomes a street you can drive.** Two real drives are places in TaniWorld now: 474 m through a village and 395 m through a city. The page replays them like the film. Then you take the wheel, turn where the real car went straight on, look back, or change the light, the weather and the traffic.

**The unseen sides are modelled, not smeared.** A film shows each house from one side only. 52 buildings stand as clean models on measured walls, painted with straightened pictures of the film. The same holds for the ground, gardens, plants, signs and the other sides of the cars.

**Measured against standard methods on the same pictures.** On film pictures that no method had seen, the colour error is 24 % below 3DGS-MCMC and the visible difference (LPIPS) is less than half.

| To try | Open |
|---|---|
| Replay a real drive | Place **Real Drive · City** or **Real Drive · Winter Village** |
| Leave the filmed way | **Filmed street → Take the wheel**, then turn, or let the pilot turn |
| Change the drive | **Filmed street → Weather and light**, **Add to the street**, **New variation** |

The videos show real people, so the films, the worlds made from them and the paper are not in the public repository. The programs are.

**Build 0.118.0** · [Watch the film, 9:00 min](evidence/TaniWorld-0118-film-1080p.mp4) · [1440p master](evidence/TaniWorld-0118-film.mp4) · [Technical report, PDF](reports/TanitSim%20technical%20report.pdf) · [Poster: all AI methods](reports/TaniWorld%20AI%20methods%20poster.pdf) · [Integration hall](docs/iteration-118.md) · [Eyes, cabin, cameras](docs/iteration-117.md) · [The SuperMimic video, tested](docs/notes-118/training-video.md) · [Restore 0.116.0](evidence/source-0.116.0.zip)

**One robot, one policy, a whole mission.** Hall 3 is now the integration hall: the robot gets in, drives, gets out, opens the charging flap, plugs in, watches the display, and at 100 % puts everything back. 88.8 % of these missions work without a mistake. New skills get their own part of the network, so the older ones stay the same to the last bit.

**Robots with real eyes.** In hall 4 a small detector now finds cars, people and signs in the live picture of each robot's eyes. There is a cabin mirror, eleven situations, night, rain and fog. The robots do 82 % of them right (73 % when the real detector is in the loop) and have their eyes off the road for only 5 % of the time.

**Real imagers.** Every camera of the rig can get one of 13 automotive image sensors from Sony, onsemi, OmniVision and Samsung, with their pixels, brightness range, noise and LED flicker.

**A cabin like in the real car.** One curved panel, a dashboard that runs into the doors, a wheel with the TaniWorld symbol, live displays, and screens instead of mirrors.

**Also new:** cyclists that pedal, and a coach that finally drives forwards.

| To try | Open |
|---|---|
| Watch a whole mission with charging | **Gym → Hall 3** |
| See what a robot recognises | **Hall 4**, choose a robot, **See with the real detector** |
| Sit in the new cabin | **Ego vehicle → Audi A6 e-tron**, then **Cabin angle → Cockpit** |
| Choose the imager of a camera | **Cameras & drone → Imager**, then **Compare imagers** |
| Give the picture the look of a car camera | **Cameras & drone → Camera look** |

**Build 0.116.0** · [Watch the film, 3:29 min](evidence/TaniWorld-0116-hall4-film-1080p.mp4) · [1440p master](evidence/TaniWorld-0116-hall4-film.mp4) · [Technical report, PDF](reports/TanitSim%20technical%20report.pdf) · [Hall 4](docs/notes-116/gym.md) · [Pictures or meaning?](docs/notes-116/looking-investigation.md) · [What changed](docs/iteration-116.md) · [Restore 0.115.0](evidence/source-0.115.0.zip)

**Hall 4: robots learn to drive and, at the same time, where to look.** Every robot has a whole car front with both windows and both mirrors, and traffic around it. It only knows what its own eyes have seen. Nobody tells it where to look, and no reward mentions looking. After 17 minutes of training on one PC it does 97 % of the situations right. It looks to both sides when it has to give way, only to the right when no sign stands there, and into the left mirror before a lane change to the left.

| To try | Open |
|---|---|
| Watch the robots and see through their eyes | **Gym** in the top bar, then **Hall 4** |
| Choose one situation, for example give way | **Hall 4 → They drive** |
| Train them yourself, also with a fixed head for comparison | **Hall 4 → Start training** |

**Build 0.115.0** · [Watch the film, 5:36 min](evidence/TaniWorld-0115-halls-film-1080p.mp4) · [1440p master](evidence/TaniWorld-0115-halls-film.mp4) · [Technical report, PDF](reports/TanitSim%20technical%20report.pdf) · [Halls 1 to 3](docs/notes-115/gym.md) · [What changed](docs/iteration-115.md) · [Restore 0.114.0](evidence/source-0.114.0.zip)

**The robots in halls 2 and 3 now really hold what they use.** Both hands stay on the steering wheel, fingers no longer go through wheel and handle (at most 7 mm of overlap remain in the picture), and the robots get out calmly. All parts of the car can be touched, and all policies were trained again. The whole trip with one network now works in 96.4 % of the tries instead of 83 %, and the steering error fell from about 6° to 0.5°.

**Build 0.114.0** · [Watch the film, 4:52 min](evidence/TaniWorld-0114-halls-film-1080p.mp4) · [1440p master](evidence/TaniWorld-0114-halls-film.mp4) · [Halls 2 and 3](docs/notes-115/gym.md) · [What changed](docs/iteration-114.md) · [Restore 0.113.0](evidence/source-0.113.0.zip)

**Robots learn to get into a car, to drive and to get out again.** In hall 2 each Unitree G1 robot opens a door, sits down, closes the door and leaves the car the same way back. 30 minutes of training on one PC are enough. In hall 3 one single network does the whole trip with the drive in the middle. A library holds all trained models, methods and saved states.

| To try | Open |
|---|---|
| Watch and train the robots at the car door | **Gym** in the top bar, then **Hall 2** |
| One network for the whole trip | **Gym → Hall 3** |
| Use or train a model from the library | **Library** in hall 2 or 3 |

**Build 0.113.0** · [Watch the film, 3:52 min](evidence/TaniWorld-0113-gym-film-1080p.mp4) · [1440p master](evidence/TaniWorld-0113-gym-film.mp4) · [Robot hall](docs/notes-113/gym.md) · [What changed](docs/iteration-113.md) · [Restore 0.112.0](evidence/source-0.112.0.zip)

**TanitRLGym: a hall full of simulated Unitree G1 robots that learn to drive with a steering wheel and pedals.** The training runs on one PC, also in the browser. Also new: IMU and GPS, semantic pictures on demand, OpenDRIVE 1.9, OpenSCENARIO 1.4, ROS 2 and a simulator core that is up to 2.7 times faster.

| To try | Open |
|---|---|
| Watch and train the robots | **Gym** in the top bar, choose a goal, **Start training** |
| Let the pilot drive to the hall | **Navigator → From Little Germany → To TanitRLGym · robot hall** |
| IMU and GPS, semantic pictures | The sensor button, **Sensors** |
| Save a map and scenario in the newest formats | **Scenarios → Save** |
| Connect ROS 2 | **Settings → ROS 2 link**, start commands in [ros2/README.md](ros2/README.md) |

**Build 0.112.0** · [Watch the film, 16 min 21 s](evidence/TaniWorld-0112-film-1080p.mp4) · [1440p master](evidence/TaniWorld-0112-film.mp4) · [Compare before and after](docs/realism112.html) · [What changed](docs/iteration-112.md)

Photographs in every road, wall, tree, face and signal of both worlds. New tyres, rims and cabins, markings and signs after the rules of each country, signal masts at the edge of the junction, softer road borders, low sun, wet asphalt and snow.

| To try | Open |
|---|---|
| Turn the view on screen into a generated photograph | The camera button in the tool bar, **Photo**. It costs $0.03 to $0.11 per picture and sends the picture to Google |
| French street with new signals and street names | **Location → Central Boulevard** |
| Forest trail | **Location → Off-road Park** |

**Build 0.111.0** · [Watch the video report, 8 min 24 s](evidence/TaniWorld-0111-report-1080p.mp4) · [1440p master](evidence/TaniWorld-0111-report.mp4) · [Pictures of every area](docs/realism111.html) · [What changed, for developers](docs/iteration-111.md) · [Restore 0.110.0](evidence/source-0.110.0.zip)

A second world with nine areas, a car that can leave the road, slide and dent, new people, robots and vehicles, street parking with a top view, two lidar models, 53 Euro NCAP and 5 US NCAP scenarios, a scenario editor for OpenDRIVE and OpenSCENARIO, six learning algorithms and augmentation of recorded drives.

| To try | Open |
|---|---|
| Little Germany, Little America, Little China, motorway, race track, off-road park | **Location** |
| Parking, race, drift, trail, Euro NCAP tour | The flag button, **Driving tasks** |
| Lidar and top view | The sensor button, **Sensors** |
| Draw a map, place actors, set triggers | **Scenarios** |
| Train and test a driver | **RL Lab** |
| Change a recorded drive | **Replay → Augment** |

**Build 0.110.0** · [Watch the film, 8 min 48 s](evidence/TaniWorld-Photoreal-110-1080p.mp4) · [1440p master](evidence/TaniWorld-Photoreal-110.mp4) · [Compare the new image before and after](docs/realism110.html) · [What changed, for developers](docs/iteration-110.md) · [Restore 0.108.0](evidence/source-0.108.0.zip)

Measured skies, photographed asphalt and leaves, façades with depth, winter roads and sodium light. Open **Location → Random drive** for a new place, time, weather and street events from one seed. **Weather & time → Image → Original** restores the earlier picture.

**Build 0.108.0** · [Compare nine driving tests and the revised mill](docs/exit108.html) · [Watch the new scene](evidence/Orchard-Mill-108.mp4) · [Watch without extra throttle](evidence/Orchard-Vision-108.mp4) · [Review the controls and measurements](docs/iteration-108.md)

**Build 0.107.0** · [Compare the Orchard Circle cameras](docs/camera107.html) · [Compare predicted paths](docs/choice107.html) · [Watch the four REFe trials](evidence/Orchard-Loop-107.mp4) · [Camera repeatability and driving results](docs/iteration-107.md)

**Assisted third exit** · [Explore speed and throttle](docs/restart-study.html) · [Compare day and night](evidence/Orchard-Assisted-106.mp4) · [Control interventions and repeatability](docs/iteration-106.md)

**REFe closed-loop review** · [Explore 13 third-exit tests](docs/roundabout-study.html) · [Engineering video](evidence/Orchard-REFe-105.mp4) · [Results and training labels](docs/iteration-105.md)

**Build 0.103.0** · [Compare Orchard Circle views and REFe paths](docs/orchard-compare.html) · [Camera and inference report](docs/iteration-103.md)

**Build 0.102.0** · [Presentation player](docs/showcase.html) · [Watch the two hill starts](evidence/Tanit-Hill-Start-102.mp4) · [Ramp control and validation](docs/iteration-102.md) · [Cabin display](evidence/comfort102-installed-cabin.jpg)

In **Tanit Garage**, choose a connecting ramp, **Parking pilot** and **Gravity & rollback**. Set **Pilot pace** to a smooth profile between 7 and 10 km/h.

**Build 0.101.0** · [Tanit Garage hill starts](docs/iteration-101.md) · [Control panel](evidence/grade101-installed-menu.jpg) · [Two-camera recording](evidence/grade101-installed.zip) · [TanitRL policy replay](evidence/rl101-ramp.json)

**Build 0.100.0** · [Tanit Garage before and after](docs/garage-compare.html) · [Four parking maneuvers with stereo sound](evidence/Tanit-Garage-100.mp4) · [Engineering report](docs/iteration-100.md) · [Full presentation](docs/showcase.html)

**Build 0.99.0** · [Experimental fused FP32](docs/iteration-99.md) · [Navigator setup](evidence/fusion99-installed-setup.jpg) · [REFe drive recording](evidence/fusion99-installed-1.zip)

The new PC option is for synchronized testing. Native FP32 remains the default. The paired median improved by 7.84% and still exceeds one second per decision.

**Build 0.98.0** · [Policy replay guide](docs/iteration-98.md) · [Watch the ramp descent](evidence/TanitRL-Ramp.mp4) · [See the reward breakdown](evidence/rl98-installed-summary.png)

Open **Replay → Play TanitRL demo · P3 to P2** to view the trained speed controller in Tanit Garage. Open **Graph → TanitRL** to monitor your own drive.

**Build 0.97.0** · [Tanit Garage direction and speed checks](docs/iteration-97.md) · [TanitRL Gym setup and training](docs/iteration-96.md) · [Learned ramp descent](evidence/TanitRL-Ramp.mp4) · [Reward graph](evidence/rl96-installed-graph.png)

**Road and pedestrian updates** · [Roundabout signage](docs/iteration-94.md) · [Pedestrian wardrobe](docs/iteration-95.md) · [Five crossing comparisons](evidence/TaniWorld-People95.mp4)

**Six-minute demonstration** · [Presentation player](docs/showcase.html) · [Full HD](evidence/TaniWorld-Edition.mp4) · [720p](evidence/TaniWorld-Edition-720p.mp4) · [Chapters and checks](docs/iteration-93.md)

**Build 0.92.1** · [Tanit Garage](docs/iteration-92.md) · [Five parking manoeuvres](evidence/Tanit-Garage.mp4) · [Try the recording in Replay](evidence/garage92-release.zip)

**Build 0.91.0** · [Run graph guide](docs/iteration-91.md) · [Open the graph editor preview](evidence/graph91-installed.png)

**Build 0.90.0** · [Compare the roadside geometry](evidence/TaniWorld-verge90.mp4) · [Read the camera checks](docs/iteration-90.md)

**Build 0.89.1** · [Open the presentation player](docs/showcase.html) · [Watch the Full HD film](evidence/TaniWorld-Showcase.mp4) · [Get the 720p cut](evidence/TaniWorld-Showcase-720p.mp4) · [Read the screening notes and cabin tests](docs/iteration-89.md)

Open the player locally in Chrome or Edge. Use **1–9** to jump to a chapter or **F** to switch full screen. For a live demonstration, press **3** in the simulator for the [standard Road view](evidence/cabin89-installed-road.jpg). Adjust the seat with **Page Up / Page Down**. Raise the rain level to see the [linked wipers](evidence/cabin89-installed-wipe.jpg).

**Build 0.88.0** · [Drive through 3DGS City](evidence/TaniWorld-campus88.mp4) · [Watch cabin motion](evidence/TaniWorld-motion88.mp4) · [Controls, review and camera evidence](docs/iteration-88.md)

Press **3** for Cabin and **Page Up / Page Down** to adjust the seat. In **Cameras & drone**, set **Suspension** to Comfort or Sport before a trip. **Rigid** preserves the previous camera behaviour. Press **G** to expand the map, then drag or scroll to explore. Teal arrows indicate the recommended lanes. Select **3DGS City** and **Route pilot** to drive from East Works towards Orchard Circle through the [campus scan](docs/campus88-license.md).

**Build 0.87.1** · [Compare road changes and watch eight videos](docs/road-review-87.html) · [Test results and replay files](docs/iteration-87.md)

Choose **East Works** to inspect the new barriers and moving crew. Five challenge locations in the menu add single-file negotiation, a child following a ball, a march, falling cargo and a wheel dropping from a bridge. Select **Route pilot** for the recorded behaviour. Set **Mill Narrows priority** under **Traffic & pedestrians** to change who goes first.

**Build 0.86.1** · [Watch the Q4 leave the crossing](evidence/TaniWorld-exit86.mp4) · [Keyboard controls and curb recovery](docs/iteration-86-1.md)

If the Q4 stops halfway through a turn, check the message above the drive controls. In Drive, release the brake and press **↑** or **W** when the crossing is clear. A curb warning gives separate instructions for reversing.

**Build 0.86** · [Compare the rear lamps at night](evidence/TaniWorld-rear86.mp4) · [Read the camera and REFe checks](docs/iteration-86.md) · [See the Q4 exit the crossing](evidence/arrows86-8580.jpg)

Choose **Weather → Rear lamps** before recording. Use **Original** to compare earlier camera behaviour. The comparison video uses the simulator pilot, with REFe evaluated offline at matched poses.

**Build 0.85.1** · [Watch the Q4 retry at the curb](evidence/TaniWorld-retry85.mp4) · [See the keyboard instructions and GPU timings](docs/iteration-85-1.md)

If the Q4 stops again while reversing, release the accelerator and brake to rest. When prompted, hold **Z** with the steering keys released until the reverse prompt appears. Check behind you and use **↑** or **W** to reverse. Brake to rest and tap **X** for Drive.

**Build 0.85** · [Driving directions and camera measurements](docs/iteration-85.md) · [Watch assisted REFe in rain with timings](evidence/TaniWorld-drive85.mp4) · [See the Q4 leave the crossing](evidence/arrows85-8580.jpg)

Save your recording and reload. Press **K** to drive with the keyboard. For the new four-camera transport, restart **Start REFe** when your current session is finished. The native FP32 default is unchanged.

**Build 0.84** · [Watch the Q4 back away and complete the turn](evidence/TaniWorld-turn84.mp4) · [Compare tyre spray](evidence/TaniWorld-spray84.mp4) · [Watch assisted REFe in rain](evidence/TaniWorld-drive84.mp4) · [Read the driving and camera tests](docs/iteration-84.md)

**Build 0.83** · [Watch curb recovery before and after the fix](evidence/TaniWorld-roll83.mp4) · [Keyboard directions and test results](docs/iteration-83.md)

**Build 0.82** · [Watch the Central Boulevard keyboard test](evidence/TaniWorld-crossing82.mp4) · [Watch the Q4 in rain with depth](evidence/TaniWorld-repeat82.mp4) · [Read the keyboard and sensor report](docs/iteration-82.md)

**Build 0.81** · [Earlier keyboard test](evidence/TaniWorld-crossing81.mp4) · [Compare snow](evidence/TaniWorld-snow81.mp4) · [Compare rain](evidence/TaniWorld-rain81.mp4) · [Inspect three assisted drives](evidence/TaniWorld-stone81.html) · [Read the measurements](docs/iteration-81.md)

Save any active recording and reload. The Q4 cleared the reconstructed crossing and reversed out of both tighter curb contacts. **Weather and time → Rain and snow** switches between the new surface detail and the original appearance. The short unmarked-road trials used experimental steering assistance with mixed-precision REFe. All three completed runs met the lane criteria. Inference still exceeds 100 ms.

**Keyboard recovery · Build 0.79**. [Watch the tight turn before and after](evidence/TaniWorld-pin79.mp4) · [Watch the original turn and reverse tests](evidence/TaniWorld-keys79.mp4) · [See the keyboard checks](docs/iteration-79.md). Save any active recording and reload. If stopped against a curb, release W and D. At rest tap X to select reverse. Only if prompted, hold Z until “W to back up” appears. Check behind, then use W to back out. Brake with S and tap X at rest to return to Drive.

**Camera steering · Study 80**. [Inspect eight recordings](evidence/TaniWorld-stone80.html) · [Watch the dry comparison](evidence/TaniWorld-stone80.mp4) · [Watch the snow comparison](evidence/TaniWorld-snow80.mp4) · [Read the findings](docs/iteration-80.md). These are research runs on 0.79. Camera steering met the short unmarked-lane test in dry conditions and with paired tyre tracks in snow. Rain missed the distance threshold. Ordinary driving controls are unchanged.

**Stone Lane · Build 0.78**. [Compare the two villages](evidence/TaniWorld-courts78.mp4) · [Watch REFe with and without route assistance](evidence/TaniWorld-stone78.mp4) · [See the measurements](docs/iteration-78.md). The village now has 89 modelled homes and entrances. Unassisted REFe contacted an oncoming car in this test. Only the assisted run met the 100 m lane criterion.

**Keyboard turns and camera preparation · Build 0.76**. [Watch the Q4 turn and back away from a curb](evidence/TaniWorld-keys76.mp4) · [Read the installed tests](docs/iteration-76.md). Save any active recording and reload. At the crossing, **W** drives and **D** steers right. For an actual curb contact, tap **X** at rest, check behind and use **W** to reverse. To load weather effects before a run, stop in Manual and choose **Simulation settings → Prepare C1 weather**. **REFe camera reads → Batch four** is optional. Exact camera repeatability and sub-100 ms REFe remain open.

**Stone Lane · Study 77**. [Inspect ten closed drives](evidence/TaniWorld-stone77.html) · [Watch the front cameras](evidence/TaniWorld-stone77.mp4) · [Read the test report](docs/iteration-77.md). Only runs with explicit route steering assistance passed the unmarked-road test. These are isolated experiments on 0.76. The regular driving controls are unchanged.

**REFe at the Q4 crossing · Study 75**. [Inspect four cameras and predicted paths](evidence/TaniWorld-crossing75.html) · [Read the shadow test](docs/iteration-75.md). This comparison replays a manual turn in 0.73 and 0.74. This study used driving build 0.74.

**Street-level displays · Build 0.74**. [Watch the camera comparison](evidence/TaniWorld-windows74.mp4) · [See the night bookshop](evidence/shop74-installed-lit3.jpg) · [Read the measurements and Q4 regression results](docs/iteration-74.md). Save an active recording and reload. The Q4 passed both keyboard tests again, including the stop at 02:19 on Central Boulevard.

**Keyboard recovery · Build 0.73**. [Watch the Q4 reverse test](evidence/TaniWorld-recover73.mp4) · [See the steering cue](evidence/escape73-key.jpg) · [Read the results](docs/iteration-73.md) · [Explore REFe camera timing](evidence/TaniWorld-compare73.html). Save any active recording and reload. After a Q4 tire stop at a short street corner, check behind and tap **X** at rest. Follow the steering cue if shown, then press **W** to back up. Stop and tap **X** to return to Drive.

**Q4 crossing restart · Build 0.72**. [Watch the 02:19 comparison](evidence/TaniWorld-standing72.mp4) · [Read the contact measurements](docs/iteration-72.md). Save an active recording and reload. The Q4 checks the tires against the rounded curb on short streets automatically. If a tire hits the curb, stop, check behind you, tap **X** and use **W** to back away.

**Side street traffic · Build 0.71**. [Watch the turnaround](evidence/TaniWorld-portal71.mp4) · [Inspect the 17 s replay with depth and instance maps](evidence/TaniWorld-portal71.zip) · [Read the traffic and rendering report](docs/iteration-71.md).

**Pause and resume · Build 0.70**. [Watch the Q4 keyboard test](evidence/TaniWorld-resume70.mp4) · [Read the installed tests and REFe measurements](docs/iteration-70.md). Save any active recording and reload. Press **P** to pause or resume. An unchanged paused view now stops issuing WebGL draws.

**Keyboard turns and traffic wheels · Build 0.69**. [Watch the Central Boulevard fix](evidence/TaniWorld-keyboard69.mp4) · [Compare rolling wheels](evidence/TaniWorld-wheels69.mp4) · [Read the verification report](docs/iteration-69.md). Save your recording and reload. At a real obstacle, tap **X** at rest and hold **W** to reverse.

**Traffic lighting · Build 0.68**. [Watch the lamp comparison](evidence/TaniWorld-headlamps68.mp4) · [Review the night camera predictions](evidence/TaniWorld-REFe68.html) · [Read the measurements and limitations](docs/iteration-68.md). Six traffic models have fitted front lamps.

**REFe and vehicle surfaces · Study 67**. [Inspect 24 paired observations](evidence/TaniWorld-REFe67.html) · [Read the precision tests](docs/iteration-67.md). The Q4 route pilot drove. REFe evaluated both finishes offline. Both FP8 trials remain experimental.

**Traffic vehicle surfaces · Build 0.66**. [Compare the TN-702-KM wagon](evidence/TaniWorld-coachwork66.mp4) · [Watch the Q4 follow a braking wagon](evidence/TaniWorld-follow66.mp4) · [Read the camera and material checks](docs/iteration-66.md). Choose **Weather & time → Traffic vehicle finish** before a trip. Light road dust is the new default. The Q4 comparison uses the simulator's route pilot.

**Crosswalk motion · Build 0.63**. [See the shoes and turns side by side](evidence/TaniWorld-ped63.mp4) · [Read the pedestrian and traffic results](docs/iteration-63.md). Choose **Traffic & pedestrians → Traffic response** to compare progressive starts with the reference behavior.

**Photo-assisted geometry · Build 0.62**. [Inspect the bicycle fit](docs/iteration-62.md) · [Open the Blender model](evidence/TaniWorld-Share62.blend). SAM 3 measured the visible fender profile in the Barcelona crossing photograph.

**Driving audio and labels · Build 0.61**. [Watch the 80-second four-camera review with sound](evidence/TaniWorld-labels61.mp4) · [Read the driving label guide](docs/driving-labels.md) · [See the visual, audio and test results](docs/iteration-61.md). Use the speaker icon to enable audio. In **Replay**, press **I** to export JSONL or stereo WAV. Before a trip, choose **Weather & time → Boulevard cycles → Bike sharing** to add the new stations.

**Promenade markings · Build 0.60**. [Compare the two drives](evidence/TaniWorld-paint60.mp4) · [Read the lane audit](docs/iteration-60.md) · [Open the four-camera sample index](evidence/training60.csv). In **Weather & time → Promenade markings**, try **Solid centre + arrows**. Both REFe continuations went off route.

**Q4 junction test · Build 0.59**. [Watch the right turn](evidence/TaniWorld-tires59-turn.mp4) · [See the measured tire clearance](evidence/market-footprint.png) · [Read the findings](docs/iteration-59.md) · [Compare REFe with and without camera braking](docs/iteration-58.md). The assisted Q4 stopped for red and crossed on green. It drifted outside its lane and missed the exit requirement. Before a trip, choose **Simulation settings → Q4 junction curbs → Tire profile · experimental** to try the rounded curb check at Market and North Gate. Body box remains the default.

**Camera brake · Build 0.57**. [Watch both Market comparisons and read the measured results](docs/iteration-57.md). REFe alone crossed both red lights. With the optional brake it stopped and crossed on green twice. The straight drive drifted and the right turn hit a curb. To try the experimental brake, use calibrated C1, Short horizon + DDC and Near + far side. In Navigator choose synchronized REFe at 10 Hz and enable Camera brake before starting the trip. It defaults to off.

**REFe at low speed · Build 0.56**. [Watch the unmarked road and review the fix](docs/iteration-56.md). Restart the REFe bridge and refresh the browser. Short horizon + DDC now ignores lateral jitter at rest. The drive still missed its distance and lane targets. [Two Market launches, camera repeatability and split-compute measurements](docs/iteration-55.md).

**REFe control comparison · Build 0.54**. [Watch the seven closed drives, two acceleration experiments and review the data](docs/iteration-54.md). Restart an older REFe bridge. To try the changes before a drive, choose **Simulation settings → REFe control → Short horizon + DDC** and **Weather & time → Main signals → Near + far side**. Original and Near side remain the defaults. Repeated full braking stopped in the reruns. Both Market cases crossed on red and the Q4 missed its time limit.

**Audi Q4 e-tron · Build 0.53**. The supplied Q4 exterior with the A6 cabin is the default ego vehicle. [Views, Blender file, geometry and driving evidence](docs/iteration-53.md).

**Six driving comparisons · Build 0.52**. [Watch the six films and inspect the measurements](docs/iteration-52.md). Route pilot passed the six scenario checks. REFe passed zero. New options include signal housing colour, Stone Lane road paint and a configurable grip limit.

**Audi A6 Sportback e-tron · Build 0.51**. In **Cameras & drone → Ego vehicle** select **Audi A6 e-tron**, then **Load vehicle & restart here**. Press **J** for the three cabin angles. Restart an older REFe launcher for the 2.95 m steering controller.

[Watch the Audi](evidence/TaniWorld-A6-51.mp4) · [Edit in Blender](evidence/TaniWorld-A6-51.blend) · [Inspect the GLB](evidence/TaniWorld-A6-51.glb) · [Camera fit](docs/iteration-51.md) · [Open the pilot recording](evidence/A6-51-Canal.zip) · [See the four REFe cameras](evidence/TaniWorld-REFe-A6.mp4) · [Review the measurements](docs/iteration-50.md)

[Open the illustrated engineering report](docs/index.html) · [Watch the 89-second overview](evidence/TaniWorld-review.mp4) · [Review a manual drive with native REFe](evidence/REFe-shadow.mp4)

A local browser simulator for driving, testing a camera planner, capturing synchronized observations and inspecting runs. TaniWorld has 34 starting points: 25 in the first world and nine in the second. The first world is a 4.94 km loop and a 1.31 km two-way connection between two signal-controlled intersections. Choose **Museum Turn** for a right turn into the boulevard, **Palm Promenade** for the bridge and transit lane or **North Gate** for the return direction. The route pilot rejoins the main loop. Other cross streets have limited drivable extent. Start at **Canal Passage** to test a cyclist crossing from behind a van, or **Market Crossing** to approach a red light and cross traffic. The built-in route pilot, camera-only REFe integration and keyboard are separate driving options.

## Latest measurements

[Compare the crossing](evidence/TaniWorld-cross-49.mp4) · [Watch the four cameras](evidence/TaniWorld-REFe-cross.mp4) · [Review the measurements](docs/iteration-49.md)

**Build 0.49** adds **Weather & time → Night illumination → Crossings**. The pedestrian and dry paint receive light from passing vehicles. A test holding the cars and camera fixed found that large brightness jumps on two cars fell from 246 to zero. The synchronized night drive crossed the gate at 0.303× real time.

[Compare the side street](evidence/TaniWorld-side-48.mp4) · [Watch the four cameras](evidence/TaniWorld-REFe-side.mp4) · [Review the measurements](docs/iteration-48.md)

**Build 0.48** adds **Weather & time → Vehicle reflections → Boulevard + side streets**. The night drive reached Canal Passage with no logged contact at 0.347× real time. The option changed one of eight held straight-command proposals.

[Compare the headlight glare](evidence/TaniWorld-glare-47.mp4) · [Watch all four cameras](evidence/TaniWorld-REFe-glare.mp4) · [Review the measurements](docs/iteration-47.md)

**Build 0.47** adds **Weather & time → Headlight glare → Lens**. Set Vehicle reflections to Boulevard for the same materials as the test. The PC completed the 101 m synchronized night drive, crossing 0.875 m left of centre at 0.272× real time. The glare control remains optional because it changed two of eight recorded REFe proposals in the fixed-view comparison.

[Compare the vehicle reflections](evidence/TaniWorld-glass-46.mp4) · [Watch REFe drive with reflections](evidence/TaniWorld-REFe-boulevard.mp4) · [Review the measurements](docs/iteration-46.md)

**Build 0.46** adds **Weather & time → Vehicle reflections → Boulevard** for near-field reflections on cars and vans. Select it before starting a trip. Environment remains the default. The depth and ID comparisons matched, but two of eight TensorRT straight plans changed proposal. The 10 Hz synchronized night trip crossed the target lane at 0.287× real time.

[See the four REFe cameras at night](evidence/TaniWorld-REFe-winter.mp4) · [Check the 10 Hz arrival](evidence/REFe-nav-winter-serial45-0-7-trt-graph-fast-ticks6.jpg) · [Read the driving and precision results](docs/iteration-45.md)

**Build 0.45** avoids repeated draws while synchronized REFe is thinking. On a snowy night, the 101 m straight to Canal Passage failed with both engines at 2.5 Hz. The film shows that failure. At 10 Hz of simulation time the TensorRT FP16 + CUDA graph run reached the destination, taking 66.25 seconds to simulate 20.77 seconds. No real-time or exact parity claim.

[Compare the winter drives](evidence/TaniWorld-winter-comparison.mp4) · [See the new right camera](evidence/curb-44-city-side.jpg) · [Review the measurements](docs/iteration-44.md)

**Build 0.44** adds snow to 93 parked vehicles, benches, bin lids, tree wells and building surfaces. Select **Central Boulevard → Front → Weather & time → Snow**. All 64 depth and object-ID comparisons matched. On a snowy night image the native REFe endpoint changed by 1.555 m. The paired test measured a median cost of 0.10–0.13 ms per front frame at two stationary poses.

[Compare boulevard drives](evidence/TaniWorld-avenue-comparison.mp4) · [Watch the revised route](evidence/TaniWorld-avenue-43.mp4) · [View the images and measurements](docs/iteration-43.md)

**Build 0.43** changes the canopy, leaf litter and signal illumination on Central Boulevard. Try **Front** in autumn, at night and in snow. The front display averaged 95 fps in the autumn retest on the RTX 4060. A separate static four-camera test took 63.35 ms per bundle at the median before inference. The new scene changed three of ten native REFe selections on recorded Straight commands.

[Configure synchronized JPEG encoding](docs/iteration-42.md) · [See the Navigator settings](evidence/REFe-nav-pool42-0-7-trt-graph-fast-ticks24-options.jpg)

**Build 0.42** adds **Sync JPEGs → Parallel workers**. Standard remains the default. With FP16 + CUDA graph and a 2.5 Hz planner, Standard averaged 1.21× and Parallel 1.12× on a 101 m straight trip with four 10 Hz cameras. With a 10 Hz planner both averaged about 0.4×. Mixed precision differs from native FP32. The smaller experimental ONNX graph was slower on 35 out of 40 matched observations.

[Compare Original and Curve wear in two drives](evidence/TaniWorld-Orchard-surfaces.mp4) · [See the measured results](docs/iteration-41.md) · [Choose Orchard surfaces](evidence/surface-control-41.jpg)

**Build 0.41** adds **Weather & time → Orchard surfaces**. Curve wear starts enabled. Choose Original for earlier material comparisons. Recording preserves the choice. Both TensorRT trials on the first exit hit a curb.

[Compare TensorRT and native FP32 on one frame](docs/iteration-40.md) · [Watch the traffic correction](evidence/TaniWorld-Orchard-following.mp4) · [Roundabout test results](docs/iteration-39.md)

[Why REFe stopped at Orchard Circle](docs/iteration-38.md) · [Watch native and mixed runs together](evidence/TaniWorld-REFe-precision.mp4)

[Choose a REFe engine](docs/iteration-37.md) · [Watch seven closed-loop turn tests](evidence/TaniWorld-REFe-turns.mp4) · [Inspect sign geometry and navigation](docs/iteration-36.md)

**Build 0.37** adds **FP16 + FP32 review** for synchronized drives. Open **Start TaniWorld.cmd** and **Start REFe.cmd**. While in Manual choose **Cameras → C1 · Calibrated**, then **Settings → REFe engine**. Choose **Native FP32** for reference, **FP16 + CUDA graph** for speed, or **FP16 + FP32 review** to rerun close choices in native precision. Press **N** to select a route, **REFe · synchronized**, the planning rate and capture options. **Replay → I** shows the engine that supplied the command for each frame.

Review matched the native selection on 476 earlier observations. A fresh roundabout drive exposed four missed changes in 74 decisions, including throttle versus brake. The new mode took 29.88 wall seconds for 29.52 simulated seconds at a 2.5 Hz planner rate and ended with tire contact. The standard bridge keeps native FP32 as its default. None of the tested full-resolution engines has sustained 10 Hz inference on this PC.

**Build 0.36** keeps the chosen roundabout exit even if the car drifts near another arm. Signs now have solid shaped backs, mounting rails and a worn painted outline around the splitter. [Compare the old view](evidence/island-34-reverse.jpg) with [the installed camera view](evidence/island-36-reverse.jpg).

[Compare the four planning rates on video](evidence/TaniWorld-REFe-rates.mp4) · [Configure the engine and rate](docs/iteration-34.md)

**Build 0.34** adds a synchronized planner setting in Navigator and Settings. Choose 10 Hz (default), 5 Hz, 3⅓ Hz or 2.5 Hz. All four record the four C1 cameras at 10 Hz. At 2.5 Hz the PC generated 23.72 simulated seconds in 19.63 wall seconds through save on a 101 m straight crossing. All rates showed hard braking. Slower decisions change driving behavior. The full 10 Hz planner took 65.61 wall seconds to simulate 24.82 seconds.

[Watch REFe cross the destination](evidence/REFe-nav-0-7-trt-graph-fast.mp4) · [Warm up and choose an engine](docs/iteration-30.md) · [Live and synchronized driving results](docs/iteration-31.md) · [Camera split experiment](docs/iteration-33.md)

**Build 0.32** speeds up JPEG storage. [See the paired benchmark, repeatability and second crossing](docs/iteration-32.md). The latest live run still needed 255 brake fallback ticks out of 483. Native FP32 remains the default. FP16 can change the selected path.

**Build 0.31** records live commands at 60 Hz. In Replay, press **I** to see how many steps actually used the planner. Export applied controls for the source image, command age and fallback brakes. For a first REFe drive, choose **Cameras → C1 · Calibrated**, then **Settings → REFe engine → FP16 + CUDA graph → Warm up engine** while in Manual. In Navigator use **Central Boulevard → Canal Passage**, **REFe · synchronized**, **Fast capture**. The full-resolution driver crossed the destination at 6.96 m/s in 24.6 simulated seconds and 66.7 wall seconds. This trial had straight commands only. In a separate live recording the controller spent 307 of 483 ticks on brake fallback. Use synchronized mode for closed-loop capture.

[Compare the streets](evidence/TaniWorld-streets.mp4) · [Watch the revised route](evidence/23-TaniWorld-navigator.mp4) · [Street materials and contact reporting](docs/iteration-23.md) · [PC and DGX Spark](docs/iteration-24.md) · [TensorRT and ONNX Runtime](docs/iteration-25.md)

[Drive through six seasonal scenes](evidence/TaniWorld-seasons.mp4) · [See the before and after views](evidence/TaniWorld-season-pairs.mp4) · [Watch REFe drive from Orchard Circle](evidence/REFe-nav-2-11-trt-graph-fast-26.mp4)

[Choose a REFe engine and recording speed](docs/iteration-29.md) · [Lighting, snow and street detail](docs/iteration-28.md) · [DGX Spark FP16 results](docs/iteration-27.md) · [Oncoming traffic tests](docs/iteration-26.md)

Engine selection applies to one run at a time. **Start REFe.cmd** defaults to native FP32. For faster driving on the configured RTX 4060, open **Settings → REFe engine → FP16 + CUDA graph** and select **External · sync**. For recording, choose **Fast capture** in **Sync pace**. Four images, fresh ego data and a navigation command still reach the model at each simulated 100 ms interval. In the comparison sample the PC mixed precision policy selected 119 of 120 native proposals. All control vectors differed. The model still runs slower than 10 Hz. Reference physics remains the default.

## Navigator and recording

Press **N** or select **Navigator** in the top bar. Choose a start and a finish and inspect the route preview. For a first recording, choose **Museum Turn → Palm Promenade**, **Simulator pilot**, and **Up to 1 GiB**. Click **Drive & record**. The simulator stops at the destination and saves numbered clips to Replay. Configure cameras before starting and use Record **Off** to drive without saving.

For a closed-loop test, launch **Start REFe.cmd** and select **REFe · synchronized** in Navigator. Set the engine and pace before driving. The simulator waits for each four-camera result. Choose **Orchard Circle → Cider Lane** for a first-exit command or **Mill Road** for the third. The stack receives navigation instructions with the images and ego motion. No simulator driver takes over on failure. Crossing B, a contact, leaving the route, a failed response or 45 simulated seconds without progress ends a test. **M** returns control to the driver. **P** after a finished route continues in free drive. The native model still runs slower than real time.

[Navigator results](docs/iteration-22.md) · [Watch the recorded turn](evidence/TaniWorld-navigator.mp4) · [Review the crossing fix](evidence/TaniWorld-junction.mp4) · [Spark measurements](docs/iteration-21.md)

## Start driving

1. Double-click **Start TaniWorld.cmd** on Windows. The app opens in your browser at [127.0.0.1 on port 4173](http://127.0.0.1:4173). For command-line use run `node server.mjs` and open that link. Launching again reuses a matching running server on the same port. No npm install is required to drive. Use a current hardware-accelerated browser with WebGL 2.
2. Use **WASD** or the arrow keys. **Space** brakes. **X** switches drive and reverse at rest. **Q / E** toggle left and right indicators, and **B** toggles the hazards. **P** pauses, **R** resets and **1 / 2 / 3 / 4** select drone, front, cabin and a rig camera. Use **[** and **]** to cycle rig cameras. **H** hides the HUD and **?** shows controls. Select **Route pilot** from the Manual menu for a hands-free circuit.
3. Pick a starting point at the top. The sun changes weather and time. The video icon opens the camera rig and drone adjustments. The vehicle icon controls traffic. Settings selects keyboard, gamepad or a wheel. To set up **Wheel & pedals**, open **Settings → Calibrate wheel & pedals** before recording. Move a control on each USB device while the page has focus. Save center, both steering limits and each pedal endpoint. Test all gauges independently, set the total steering rotation and release everything. **Save & use wheel** starts the 300 ms neutral check. **Space** overrides the pedals. **K** returns to the keyboard. Physical Fanatec compatibility depends on how the browser exposes your devices and remains unverified.
4. Close the server window or press Ctrl+C to stop the server. It serves only browser assets, not project files, credentials, recordings or models. Do not serve the project root using an unrestricted static server.

For a wet cabin, press **3**, open the sun menu and raise **Rain**. **Cabin wiper** cycles automatically by default. Choose Parked, Intermittent, Low or High to override it. The blade finishes the current stroke before changing speed. Rain beads and the moving blade affect the driver's display. Rig cameras always exclude the ego car and glass. [Cabin film](evidence/TaniWorld-windshield.mp4) · [Rain replay](evidence/TaniWorld-rain.zip) · [Geometric and camera checks](docs/iteration-18.md)

Choose **Orchard Circle** for the second exit, **Cider Lane** for the first exit to Les Vergers or **Mill Road** for the third exit to Le Moulin. Route pilot follows the return roads. Adjust **Orchard cross traffic** and **Roundabout gap** in Traffic. See the [roundabout film](evidence/TaniWorld-circle.mp4), [six camera views](evidence/TaniWorld-yield.mp4) and [importable yield encounter](evidence/TaniWorld-yield.zip). In Analysis, click **Yield to #19** to go to peak braking.

Open the [short curb replay](evidence/TaniWorld-curb.zip). Press **I** and select **Inspect island stops**. The map shows the rejected pose, including which tire or part was involved. Switch the timeline to **lower_left** for a close sensor view. The [contact study film](evidence/TaniWorld-contact.mp4) shows the original box and updated body profiles with the same commands.

Choose **Les Vignes** to start among the vineyard banks. **Meadow Valley** approaches from the motorway end. Use **Route pilot** with a high drone to see the terraced rows, then switch to a front camera for the curve signs. Winter strips the leaves from the vines. Snow is controlled separately. [Vineyard film](evidence/TaniWorld-valley.mp4) · [Matched views](evidence/vine-pairs.jpg) · [Landscape and throughput report](docs/iteration-19.md)

Choose **Freight Pass** and **Route pilot** for overtaking with two delivery trucks. Traffic settings let you configure the speed of the trucks, the initial distance to car 5203, courtesy and the permitted braking demand on a following driver. Set **A6 overtaking** to **All starts** to use the lane-change logic throughout the A6. [Freight film](evidence/TaniWorld-freight.mp4) · [Paired braking comparison](evidence/TaniWorld-pair.mp4). Open [the closing-gap run](evidence/TaniWorld-pass-close.zip) or [the yield run](evidence/TaniWorld-pass-yield.zip) in Replay. Select **Analysis → Export lane decisions** to review individual signals, maneuvers and cancellations. The [traffic report](docs/iteration-17.md) explains the timing and the difference between a traffic guard intervention and an ego contact.

Choose **A6 Expressway** and **Route pilot** for dual carriageways and moving traffic overhead. **Bridge cars per direction** adjusts elevated traffic independently. **Meadow Valley** leads into **Stone Lane**. Try the [open-road film](evidence/TaniWorld-openroad.mp4) or import the [short bridge recording](evidence/TaniWorld-overpass.zip) and turn on 3D boxes in CAM_F0.

The [road-surface film](evidence/TaniWorld-pavement.mp4) shows dry, wet and snowy roads. Try **Museum Turn**, **Route pilot**, drone view, winter and 90% snow. Visit **Replay** to open the [saved tire tracks](evidence/TaniWorld-tracks.zip). Switch to drone to inspect the tracks while scrubbing. Front and rear images are also stored in the clip.

The [wheel setup film](evidence/TaniWorld-wheel.mp4) uses simulated devices. Open its [example recording](evidence/TaniWorld-wheel.zip) and choose **Analysis → Export wheel inputs · 60 Hz**. Read the [calibration notes](docs/iteration-13.md) before trying your own rig.

For a close look at the shopping streets, choose **Museum Turn** and **Route pilot**. The first light can hold the car for several seconds. Use **4** with a right-facing camera as you turn, or **2** for the forward view. **Traffic → Shopping streets** allows up to 36 additional walkers. See the [street film](evidence/TaniWorld-frontage.mp4), [matched views](evidence/street-pairs.jpg) and [technical assessment](docs/iteration-14.md).

For a low-sun drive try **Museum Turn**, **Route pilot**, 07:10, −12° sun offset, 24% fog and 4% clouds. **Façade bounce** and **Light shafts** in the weather panel are available in Balanced and Ultra. The [lighting film](evidence/TaniWorld-daylight.mp4) shows this approach. See [the matched lighting comparisons](docs/iteration-15.md) for what changes.

The [native C1 cyclist film](evidence/REFe-canal-calibrated-visibility.mp4) comes from an actual synchronized FP32 drive. [Open this ZIP](evidence/REFe-canal-calibrated-visibility.zip) to inspect front visibility. The [plot](evidence/canal-visibility.png) shows brake effort and speed on the simulation clock. The 12-second drive took 164 seconds through save on the test PC.

## Record and inspect

For pixel-level ground truth, use the video icon, choose a camera and set **Ground truth → Boxes + depth + IDs**. Each selected image gains two lossless 16-bit PNGs. Open the [example ZIP](evidence/TaniWorld-visibility.zip) in Replay, choose **CAM_F0** and move to 4 s. **Depth** displays camera-axis distance. **Overlay** shows visible participants over color. Point to any pixel or click the cyclist to follow that track, then scrub through its appearance. [Replay film](evidence/TaniWorld-visibility.mp4) · [Data format, timing and geometric accuracy](docs/iteration-16.md)

Use the camera panel to configure individual pinhole cameras, the C1 four-camera preset or the six-camera v6.1 preset. Independent camera names, dimensions, horizontal field of view, position, yaw, pitch, roll, exposure gain and frame rates are saved with each clip. Select **Six cameras · Auto exposure** for a relative linear-light image model with adjustable exposure target and rate, radial distortion, blur, corner falloff, veil and noise. Each optical image stores its own measured gain. The Sensor preview meters independently at the display cadence. Use recorded JPEGs for exact comparisons. Select **C1 · Four** for the original pinhole REFe input or **C1 · Calibrated** for the exact camera poses and lens parameters from the local C1 configuration. The driving views are separate. Use the drone for a chase view. The center-seat cockpit has a live rear camera and a speed display.

Use **Export rig** and **Import rig** for JSON profiles. Import also accepts a recorded manifest up to 32 MiB. Names use ASCII letters, digits or underscores and must be unique. Current limits are 1–128 cameras, 128–3840 × 96–2160 pixels, 1–60 whole frames per second, 25–150° ideal horizontal field of view and 128 MiB of RGBA data per full camera tick. Browser and GPU capabilities can impose lower limits. The panel estimates pixel rate and scratch memory. The tested optical setting is six 960 × 512 cameras at 10 Hz each. See the [camera report](docs/iteration-05.md).

Press **V** or **Record** to start and stop. Clips persist in this browser profile and origin in IndexedDB. Export a ZIP under **Replay** to retain it. Choose **Single clip** or **Continuous** in the camera panel. The single-clip limit is about 160 MiB of JPEGs and estimated archive metadata, 3,600 state rows or the encoder backlog cap. Continuous mode aims for roughly 60 MiB parts with a shared clock, stopping near the selected 1 or 4 GiB budget. Earlier stops are possible on encoder backlog or storage errors. The player can open the entire group or individual parts. Continuous mode also stops at 180,000 state rows or 4,096 parts. **Export TAR** retains the original numbered ZIPs together. Exported manifests identify the session, part, schedule origin and camera timestamps.

Replay can import a TAR, all ZIPs from one session in any order, or an individual ZIP. Scrub, click the plot, step with **← / →** or change speed. Select **Analysis** or press **I** to jump to events and export measurements as CSV. See [the analysis report](docs/iteration-06.md) for calculation assumptions. Try [the seven-clip example](evidence/TaniWorld-session.tar) and [the native C1 run](evidence/REFe-canal.zip). Inspect the 3D view or choose a raw camera to see the last stored JPEG at or before the playhead. The image timestamp shows when a frame is being held between camera ticks. Use **3D boxes** to inspect projected vehicle and pedestrian bounds within 100 m, including hidden actors. Teal marks moving traffic, blue marks parked cars and amber marks pedestrians. The trace shows speed in teal and braking in red. Raw sensor files exclude overlays. The 3D view reconstructs state using the installed world version, so use stored JPEGs for pixel-level comparisons.

## Use REFe

For a calibrated trial, open the camera panel and choose **C1 · Calibrated** before selecting a REFe mode. This preset requires half-float rendering. Four fixed 960 × 512 images run at 10 Hz of simulation time. Use **Edit as pinhole** to leave that profile for custom capture. Entering a REFe mode with any other rig selects the C1 pinhole default. See the [lens comparison](evidence/TaniWorld-calibrated.mp4), [camera report](docs/iteration-10.md) and [calibrated recording](evidence/REFe-circle-calibrated.zip). The [continuation](evidence/REFe-circle-calibrated-next.zip) triggered two stops at the central island because the rectangular clearance envelope extended beyond the visible car. Import that ZIP together with [its command comparison](evidence/REFe-circle-calibrated-next.commands.json) to inspect all three forecasts. Watch the [four feeds](evidence/REFe-circle-calibrated-next.mp4) or inspect the first contact in Replay at 14.17 s into that clip.

1. Start **Start REFe.cmd** in a second window and wait for the local bridge. This loads the native FP32 checkpoint. Choose **External · sync** for reference testing. The simulation waits for each response and applies the control for six simulation ticks. This runs slower than wall time on the tested GPU.
2. Choose **Manual + shadow** to log model predictions while you retain control. Predictions arrive asynchronously. Insufficient throughput leaves gaps and the recorder marks the request status.
3. **External · live** requires a prediction within 400 ms of dispatch and 24 simulation ticks. Rendering and encoding happen before dispatch. The two TensorRT choices use the regular **Start REFe.cmd** bridge on the configured PC. Both can change predictions. The separate **Start REFe Preview.cmd** launcher uses BF16 with **Bridge default** and requires closing the regular bridge first. Press **M** for manual override. Use only in simulation.

For a worked shadow example, open [the keyboard recording](evidence/REFe-shadow.zip) in Replay. Press **I** and select **Review shadow timing**. Switch between the image and reply ticks to compare the original driver request with the controls used while the planner was busy. To see the three offline predictions, import the ZIP and [the matching command file](evidence/REFe-shadow.commands.json) together. The [timing and exactness study](docs/iteration-20.md) explains the 60 Hz driver CSV, display rate setting and GPU tradeoffs. All six full-rate responses missed the 400 ms live deadline. Use **External · sync** for reference closed loop.

The single C1 planner uses the four-camera configuration specified by the private Hugging Face checkpoint. It does not need the v6 ensemble. The local launcher uses the existing tanitad environment and a verified local model cache at `%USERPROFILE%\.cache\taniworld\p5c\c1\model_final.pt`. The bridge first checks an explicit `TANI_REFE_WEIGHTS` override, then the model directory next to the launchers, then the user cache. Weights stay outside the synced project. For another installation, set `TANI_PYTHON` to a CUDA PyTorch Python executable with NumPy, Pillow and SciPy, and `TANI_REFE_WEIGHTS` to your own verified P5C C1 model_final.pt. The web server never exposes weights. The reference path uses 960 × 512. The preview path uses 480 × 256 BF16 with 960 × 512 JPEGs retained. Both use a simulator-specific trajectory tracker. No hardware driving interface is enabled.

## Compare navigation commands

In Replay, select the [Orchard C1 ZIP](evidence/REFe-circle.zip) and its [matching command results](evidence/REFe-circle.commands.json) together. The player shows three predictions on the same recorded inputs. Jump to 8.00 s to see the short steering target and 14.20 s to see a high-score trajectory that intersects the splitter. Watch the [comparison movie](evidence/REFe-commands.mp4) or [four camera feeds](evidence/REFe-circle.mp4). The original tracker contacted the splitter twice. An [experimental tracker](evidence/REFe-circle-support.mp4) reduces steering when predicted progress is very short. The [resumed trial](evidence/REFe-circle-support-next.mp4) reached circulating traffic and contacted vehicle 4005. Neither tracker completed the roundabout. The experimental tracker remains separate from the default bridge.

For other C1 clips, choose **Analysis → Compare REFe commands** with the native bridge running. **Run this frame** sends one synchronized observation to the local model. Each command reuses the same visual features. Dots mark seconds and the white dotted path shows the recorded future. Predicted contact with the splitter or central island is an offline geometry check specific to Orchard Circle. Follow the [ninth report](docs/iteration-09.md) for interpretation and limitations.

## Verify

Use Node 24, installed Chrome, Python and FFmpeg. For development tools run `npm ci --ignore-scripts`. Runtime modules are pinned under vendor so the app also works disconnected.

| Command | Result |
| --- | --- |
| `node tools/pavement.mjs surface` and `node tools/details.mjs` | Road and marking views plus close inspections |
| `node tools/snow.mjs` and `node tools/evidence.mjs --pavement` | Winter recording, random seeks, redraw comparison and road film |
| `node tools/continuous.mjs 94 8 --lens` and `node tools/continuous.mjs 61 9 --calibrated --snow` | Wall-clock recording on the promenade and Museum Turn |
| `node tools/warm-route.mjs current` and `node tools/warm-route.mjs winter --snow` | Synchronous GPU diagnostics on selected route ticks |
| `node tools/contact-profile.mjs` | Rebuild body and wheel geometry from the scaled GLB |
| `node tools/curb-study.mjs` and `node tools/review-triangles.mjs` | Reapply archived commands and independently clip the actual GLB triangles at proposed poses |
| `node tools/contact-player.mjs` and `node tools/curb-movie.mjs --movie` | Inspect contact replays and render the four reconstruction sequences |
| `node tools/sync.mjs 170 --circle --calibrated --curb` then `node tools/sync.mjs 175 --circle --resume-calibrated --curb` | Two-part native C1 loop with new contact geometry |
| `node tools/native-followup.mjs` and `node tools/mosaic.mjs --curb` | Verify all states and produce four-camera replays |
| `node tools/wheel-test.mjs --movie` then `node tools/wheel-reconstruct.mjs` | Calibrate two simulated devices, exercise loss and return, verify all sampled motion and export a wheel log |
| `npm test` | Deterministic lap, traffic, control and archive checks |
| `npm run review` | Browser telemetry, capture, fresh-context import, hash checks, fixture bridge and sample ZIP |
| `node tools/calibration.mjs` and `node tools/sensors.mjs` | Landmark projections, mixed-rate scheduling and exposure ordering |
| `node tools/traffic.mjs` | All default starts and two high-density runs |
| `node tools/continuous.mjs 90` | 90 s live test, then read the parts back and verify the shared clock |
| `node tools/link-traffic.mjs 1 47` | Bidirectional turns and crossings over nine 188 s trials |
| `node tools/continuous.mjs 95 8` | Six-camera stress run with bus traffic on Palm Promenade |
| `node tools/evidence.mjs --promenade` | 47 s through the new district, including both handovers |
| `node tools/calibration.mjs --lens` and `node tools/exposure.mjs` | Radial reprojection and response to uniform light steps |
| `node tools/rig-check.mjs` | Rig round trip and alternating 4K optics with different overscan |
| `node tools/continuous.mjs 90 8 --lens` | Six optical cameras with automatic exposure on the boulevard |
| `node tools/optical-run.mjs` and `node tools/mosaic.mjs --optical` | Optical ZIP and six-feed movie |
| `node tools/response-movie.mjs` | Matched poses for direct and optical rendering |
| `node tools/session.mjs` | Multi-rate capture, TAR import, JPEGs, event seeks and CSV |
| `node tools/orbits.mjs` then `node tools/traffic.mjs --circle` | 27 roundabout tests and 15 traffic tests across the world |
| `node tools/endurance.mjs 115 12` | Mill Road capture, import and timed replay |
| `node tools/yield-run.mjs` then `node tools/mosaic.mjs --circle` | Same-tick signal checks, yield replay and six-camera video |
| `node tools/evidence.mjs --circle` | 57-second Orchard Circle film |
| `node tools/endurance.mjs 180` | Timed six-camera capture, index and replay |
| `node tools/continuous.mjs 90 3 --lens` and `node tools/continuous.mjs 65 4 --lens --rain` | Motorway and wet rural timing |
| `node tools/evidence.mjs --openroad` | Motorway, meadow and village movie |
| `node tools/overpass.mjs` | Paired visibility checks and six-camera replay of a bridge crossing |
| `node tools/replay-movie.mjs` | Recorded browser playback of two sessions |
| `node tools/rotation.mjs` | Delayed shadow response across a recording boundary |
| `node tools/evidence.mjs --challenges` | 48 s video of the cyclist, crossings, weather and construction |
| `node tools/benchmark.mjs` | Two 60-second trials with frame times, memory and counts |
| `npm run evidence` | 44-second multi-scene drive at 30 encoded FPS and a shot timeline |
| `python -B tools/refe.py 1` then `python -B tools/refe.py 2` | Full and reduced inference over the six-camera sample using the first four streams |
| `python -B tools/parity.py` | Isolated eager vs CUDA graph test. The graph stays disabled in the bridge |
| `node tools/calibration.mjs --calibrated` and `python -B tools/inspect-calibrated.py` | Browser and original C1 model geometry checks |
| `node tools/continuous.mjs 90 2 --calibrated` and `node tools/response-movie.mjs --calibrated` | Calibrated capture and offline optics movie |
| `node tools/sync.mjs 170 --circle --calibrated` then `node tools/sync.mjs 175 --circle --resume-calibrated` | Reproduce the two native FP32 segments on version 0.10 |
| `node tools/reconstruct.mjs circle-calibrated-next` and `python -B tools/boundary.py --calibrated` | Reapply controls and verify the restart |
| `python -B tools/commands.py evidence/REFe-circle-calibrated-next.zip --checks 12` and `node tools/island.mjs --commands` | Calibrated command comparison and island contact forecasts |
| `node tools/command-player.mjs --movie --calibrated` | Calibrated comparison replay and held tick check |
| `node tools/sync.mjs 170 --circle` then `node tools/mosaic.mjs --refe-circle` | Native C1 and original tracker at Orchard Circle |
| `python -B tools/commands.py evidence/REFe-circle.zip --checks 26` | FP32 comparison JSON and 26 independent sets of three calls |
| `node tools/reconstruct.mjs circle` and `node tools/circle-paths.mjs` | Reapply controls at 60 Hz and check predicted footprints for the archived trial |
| `node tools/command-player.mjs --movie` | Test interactive comparison, archive binding and held frames, then render the interface |
| `node tools/sync.mjs 190 --circle --support` then `node tools/sync.mjs 175 --circle --resume-support` | Experimental steering tracker from rest and resumed trial |
| `node tools/sync.mjs 120 --canal` then `node tools/mosaic.mjs --canal` | Native C1 cyclist encounter and four-feed movie. Same environment settings as below |
| `node tools/sync.mjs 100` | Native FP32 closed-loop evaluation over 10 simulated seconds. Set TANI_PYTHON and TANI_REFE_WEIGHTS first |
| `node tools/live.mjs` and `node tools/live.mjs --standing` | Rolling and stationary model trials. Set TANI_PYTHON and TANI_REFE_WEIGHTS first |
| `node tools/mosaic.mjs` | Encodes the six-camera sample and both closed-loop sensor videos |

The [engineering review](docs/index.html) links all twenty technical reports. To validate the existing evidence run `node tools/check-comparisons.mjs`, `node tools/report-check.mjs` and `node tools/shadow.mjs --inspect`. The last command checks a recorded drive without loading the model.

Close any other bridge before testing port 8787. Tests write their named artifacts in evidence. See [the thirteenth report](docs/iteration-13.md), [the twelfth report](docs/iteration-12.md), [the eleventh report](docs/iteration-11.md), [the tenth report](docs/iteration-10.md), [the ninth report](docs/iteration-09.md), [the eighth report](docs/iteration-08.md), [the seventh report](docs/iteration-07.md), [the sixth report](docs/iteration-06.md), [the fifth report](docs/iteration-05.md), [the fourth report](docs/iteration-04.md), [the third report](docs/iteration-03.md), [the second report](docs/iteration-02.md), [asset sources](docs/assets.md), [first technical report](docs/technical-report.md) and [review](docs/review.md). The simulator is an experimental synthetic environment. Current evidence does not establish photorealism, safety or automotive qualification.
