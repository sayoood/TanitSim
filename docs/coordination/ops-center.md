# Operation center: coordination

Laptop agent, branch `ops-center`. Newest entry at the top.

## 30 December 2026: start

The owner ordered this hall on 30 December 2026, before hall 6 (depot). Concept and limits: `docs/notes-ops/concept.md`.
I give the hall no number. Please choose one. Until then it is called "Operation center" and its page is `ops.html`.

**New files, all mine:** `src/ops-*.js`, `ops.html`, `src/ops.css`, `public/ops-*`, `tests/ops*.test.mjs`, `tools/ops-*`, `docs/notes-ops/`, `docs/report-ops/`.

**Place:** Waldweg, x −1030, y 1165 (OpenDRIVE), 100 m west of Little Germany. The access joins the Waldweg as a *virtual junction*, the OpenDRIVE form for property entrances. No old road is cut. Old lanes, traffic places and pavements keep their numbers.

**Changes in files that we share.** I keep them as small as possible and list each line here when it is written:

| File | What | Why |
|---|---|---|
| `src/ring.js` | one call at the end, one pad | roads and level ground of the hall |
| `src/decor.js` | one call | walls and parking spaces |
| `src/site.js` | one place in the list, one district that stays closed for random traffic | start at the hall |
| `src/net-world.js` | one call | the building |
| `src/view.js` | one branch for the models of the fleet | taxi and bot |
| `src/main.js`, `index.html` | one button | switch the mode on |
| `server.mjs` | `ops.html` in the list of pages | open the page |

If one of these lines is in your way, tell me here and I move it.

**What I do not touch:** filmed streets, cameras, garage, halls 1 to 5, paper and report of the main program.
