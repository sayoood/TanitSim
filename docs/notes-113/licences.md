# Licence status, 22 December 2026 (nothing changed, question parked)

Decision of the owner: the tool is not sold now. It is used inside our own AD development. So this page only records what may be used and what must be solved before anybody outside gets it. It is a technical list, not legal advice.

## New in 0.113

| Part | Licence | In the product | Condition |
|---|---|---|---|
| Unitree G1 model with Dex3-1 hands (`unitree_ros`, commit 743b282f): meshes, masses, limits | BSD-3-Clause | yes, converted (`gym-g1.bin`, `gym-g1.glb`) | Keep copyright and licence text. No use of Unitree's name for advertising without permission |
| Motor stiffness and rotor inertia from `unitree_rl_mjlab` | Apache-2.0 | yes, a few numbers | Keep the notice |
| TanitGym engine, driver place, hall, drives, films | own work | yes | – |
| MuJoCo, MuJoCo Warp, Gymnasium, NumPy, SciPy, trimesh, embreex, Blender, zig | Apache-2.0, MIT, BSD, GPL (Blender as a tool only) | no, only used to build and test | – |
| ROS 2 message definitions, rclpy | Apache-2.0, BSD-3-Clause | no, installed by the user. Our encoder is own code | – |
| ASAM OpenDRIVE and OpenSCENARIO schemas | ASAM terms | no, only used for the check | Do not pass on the schema files |
| esmini 3.13 | MPL-2.0 | no, only used for the check | – |

Everything new can be used for internal development and also in a later product, when the notices are kept.

## From earlier builds

| Group | Status | Internal use | Before others get it |
|---|---|---|---|
| Three.js, fflate, Playwright | MIT, MIT, Apache-2.0 | yes | Keep notices |
| Assets with CC0 or CC BY (list with authors in [assets.md](../assets.md)) | recorded | yes | CC BY: name the authors in the product |
| Car model Audi Q4 e-tron (default car) | no source or licence on record | unclear, parked | Replace or get the rights |
| Shapes and badges of real car brands | trademarks | normal for internal tests | Remove or get permission |
| One road texture from own footage | rights unclear | unclear, parked | Replace |
| Textures and faces made with Nano Banana 3 | terms of the generator were not checked | parked | Read the terms, keep proof |
| Euro NCAP scenarios | own implementation of public protocols | yes | No logo and no official rating claim |

Rows with "unclear" mean: there is no written permission in the project. Nobody checked whether the internal use is allowed for these three items, so I cannot confirm it. The safe way is to replace them when the tool leaves the house. The order of the work is in the competitor report, proposal P1.
