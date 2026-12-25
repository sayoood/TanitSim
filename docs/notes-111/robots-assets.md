# robots: assets, sources, licences (0.111)

| Shipped file | Derived from | Licence | SHA-256 |
|---|---|---|---|
| `public/robot-g1.glb` (1.92 MB, 42.4k tri hi + 5.1k tri lo) | `google-deepmind/mujoco_menagerie` `unitree_g1/g1.xml` + `assets/*.stl`, commit `c78175e250ba36b0c131b8886bdce64eb77bb22a` | BSD-3-Clause, (c) 2016-2023 HangZhou YuShu TECHNOLOGY CO.,LTD. (Unitree Robotics), file `unitree_g1/LICENSE` | `55f4d8f0983358c457a14888f460c37532d050a16ef4b0f3a64af52496256af6` |
| `public/robot-h1.glb` (1.71 MB, 31.2k tri hi + 4.4k tri lo) | same repo, `unitree_h1/h1.xml` + `assets/*.stl` | BSD-3-Clause, Unitree Robotics, `unitree_h1/LICENSE` | `ed7159ce030c191113d0da55f4ab39661eca4415b3cd5268bc2c6d6cffb32e8f` |
| `src/robot-motion.js` (202 kB) | joint angles recorded from running `deploy/pre_train/g1/motion.pt` (sha256 `cf668f75...3759d`) and `h1/motion.pt` (sha256 `44a0fbce...9eb`) of `unitreerobotics/unitree_rl_gym` commit `276801e46c5d433564f24658bac64f254b7d2d4b` in MuJoCo 4.2.0 with that repo's `deploy/deploy_mujoco` model, PD gains and observation layout. The policies themselves are not shipped, only the recorded joint trajectories. | BSD-3-Clause, Unitree Robotics (repo `LICENSE`) | - |

Sources: https://github.com/google-deepmind/mujoco_menagerie , https://github.com/unitreerobotics/unitree_rl_gym (both cloned with `git clone --depth 1`, User-Agent of git, no login, no terms to accept).
Changes to the geometry: merged per link, welded, quadric-decimated (fast-simplification, low aggressiveness) with normals re-projected from the original mesh, vertex-clustering
for the low LOD, materials re-assigned (polymer / aluminium / glossy visor / rubber), a glossy visor ellipsoid and an emissive light ring added to the G1 head (the Menagerie head is an open shell).
Menagerie geometry is the same STL set as Unitree's URDF; no logo texture is shipped (the "UNITREE" lettering is geometry of the torso mesh, as in the source).
Go2 quadruped: NOT delivered (no pre-trained Go2 policy in unitree_rl_gym).
