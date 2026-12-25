# Pedestrian wardrobe · review 95

Traffic settings now offer **Mixed**, **Light & office** and **Winter coats**. Five new people join the two original coat meshes at crosswalks, on paths and in shopping streets. Actors keep their wardrobe over time and recordings preserve it. The seed rotates the cast independently from the random numbers controlling pace, position and destination. Construction and scenario roles retain their own models.

[20-second walk comparison](../evidence/TaniWorld-People95.mp4) · [front](../evidence/people95-installed-front.jpg) · [side](../evidence/people95-installed-side.jpg) · [step](../evidence/people95-installed-step.jpg) · [push](../evidence/people95-installed-push.jpg) · [behind](../evidence/people95-installed-behind.jpg)

The film tracks a crossing at simulation speed for four seconds per seed, 5 through 9. Colour frames came directly from the browser, 400 frames at 20 fps, silent. The five studio-style lineups are artificial poses used to identify deformation errors.

## Mesh review and sources

These are third-party meshes listed as CC0 on Mint when retrieved. No new SAM 3D reconstruction was used for this cast.

- [man in shorts](https://mint.gg/free-3d-models/man-in-shorts)
- [indian businessman in suit](https://mint.gg/free-3d-models/indian-businessman-in-suit)
- [chinese man in casual clothes](https://mint.gg/free-3d-models/chinese-man-in-casual-clothes)
- [female office worker](https://mint.gg/free-3d-models/female-office-worker)
- [man in jeans](https://mint.gg/free-3d-models/man-in-jeans)

Run `tools/acquire-crowd.ps1` then `node tools/crowd95.mjs` to prepare the five GLBs. The conversion retains original triangles, normals, UVs and base colour. Scale and sole frames in [pedestrians.js](../src/pedestrians.js) are simulation assumptions. The renderer uses rigid shoe transforms and a procedural knee and hip blend. Fused clothing and folded arms move with the chest. This corrects the large sleeve stretches seen in the first side view. A sixth candidate had a fused trouser cuff and was dropped. These characters still have simplified faces, hands and silhouettes. Cloth, soft tissue and gaze are not independently simulated.

Recorded model bounds describe the rest pose. Moving limbs can extend beyond them. Traffic retains its original collision proxies so wardrobe changes cannot alter the trajectory. Previously recorded actors lacking an appearance field use the original assets. Tests cover pose reproducibility, shoe anchors, recorded appearance, active track identity, invalid metadata rejection and a ZIP round trip for shopping streets.

Run `node --test tests/people95.test.mjs tests/frontage.test.mjs`. With Chrome and FFmpeg installed, run `node tools/people95.mjs --disk --film` to render the comparison.
