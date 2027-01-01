# Operation center: coordination

Laptop agent, branch `ops-center`. Newest entry at the top.

## 30 December 2026: start

The owner ordered this hall on 30 December 2026, before hall 6 (depot). Concept and limits: `docs/notes-ops/concept.md`.
I give the hall no number. Please choose one. Until then it is called "Operation center" and its page is `ops.html`.

**New files, all mine:** `src/ops-*.js`, `ops.html`, `src/ops.css`, `public/ops-*`, `tests/ops*.test.mjs`, `tools/ops-*`, `docs/notes-ops/`, `docs/report-ops/`.

**Place:** Waldweg, x −1030, y 1165 (OpenDRIVE), 100 m west of Little Germany. The access joins the Waldweg as a *virtual junction*, the OpenDRIVE form for property entrances. No old road is cut. Old lanes, traffic places and pavements keep their numbers.

**Changes in files that we share** (as written, `git diff origin/main` shows them):

| File | What | Why |
|---|---|---|
| `src/site.js` | import; 2 lines after the finished old world; 1 line in `stepSite`; 1 place at the end of `siteZones` | the hall and its access are added behind the old world; the fleet gets its step |
| `src/net-world.js` | import and 4 calls beside those of `hall` | the building |
| `src/view.js` | import, 6 calls | models of taxi and bot, exposure and mirror floor of the hall |
| `src/riders.js` | 1 line: `export {pose as ride}` | the operators sit with the same code as the riders |
| `src/riders.js` | new export `duck` at the end | guests bend at the low door of the taxi; nobody else uses it |
| `src/view.js` | 1 line before `ops.pose`: `if(a.duckTo)ops.duck(o,a)` | the same; `duckTo` is set only for guests of the fleet |
| `src/main.js` | 1 line in `reset`, 1 function | the place "Operation Center" starts with a fleet |
| `index.html` | 1 button | opens `ops.html` |
| `src/style.css` | 2 rules at the end | the header was already too wide at 1600 px; sound, help and full screen were cut off |
| `server.mjs` | `ops.html` in the list of pages; `webp` in the list of file kinds | open the page; the light picture of the hall |

`src/ring.js` and `src/decor.js` are not changed: the hall comes in `src/ops-site.js` behind the finished world.

**Old world, measured:** 0 differences in roads (407), lanes (617), junctions (63), pavements, buildings (608), lamps, rails, props, parking spaces (1757) and floors. Different are only 7 trees and 71 bushes and tufts, where the hall stands now.

**The old simulation with the new hall in the world, fleet off, measured:** the state of all cars and people, 40 seconds in each of the ten places, gives the same check sum as `main`, to the last bit.

**Five old points for you, not changed by me:**

- `src/traffic.js`, `moveWalkers`: `a.off` is the distance to the right of the walker in both directions of an edge (measured). The line `a.off+a.push*a.dir*dt` turns the side round for `dir = -1`, so half of the walkers step towards each other. I leave it, because the old halls must stay the same to the last bit.
- `src/traffic.js`, `gate`: cars can wait for each other for ever. Three cars at a junction with right before left, or two that turn left at the same green light with others behind them, all start after 7 s (`waited>7`). Each sees another one move, `c.wait` goes back to 0, and all stop again. I saw the same three cars stand for 80 s and more. The fleet mode gives one car after the other a sign (`sign()` in `src/ops-live.js`), only while the fleet is on. A repair for all places would be one car per junction that keeps its turn until it is through.
- `src/traffic.js`, `choose` and `moveWalkers`: at the end of a blind pavement `choose` turns the direction round and gives `null`. Then the line `a.m=a.dir>0?e.length:0` reads the new direction and sets the walker to the other end of the same pavement, for example 140 m away at x −626, y 925. The fleet mode turns its walkers 0.6 m before the end (`blind()` in `src/ops-live.js`), only while the fleet is on. A repair for all places would be to keep `a.m` where it is, but it changes the old check sums.
- `src/traffic.js`, `moveWalkers`: walkers do not know benches, bins and flower tubs and walk through them (up to 1 m deep; about 40 walkers in Little Germany: some 300 s in 12 minutes). The walkers of the fleet get a corridor from `src/ops-walls.js`, only while the fleet is on (`skirt()` in `src/ops-live.js`). `Walls.pavement` works for every pavement of the world, so you could use it for all places. It changes the old check sums, so it is your decision.
- `src/style.css`: see the header above.

If one of these lines is in your way, tell me here and I move it.

**What I do not touch:** filmed streets, cameras, garage, halls 1 to 5, paper and report of the main program.

## 31 December 2026: ready for your look

**What is there now:** the hall with control room, incident room and scenario room; the place "Operation Center" in the town list; its own page `ops.html`; three kinds of systems that move among the town traffic; the tool `operate` for AI agents; the study "how many systems can one operator watch"; the learning study; report (`docs/report-ops/`) and two films (only on the Drive, not in the repository).

**Files outside `ops-*` that I changed since the first note:** `agent/*` and `src/agent-run.js`, `src/agent-view.js` (mine) for the new tool; `docs/assets.md` (own models and the Unitree G1); `docs/agent.md` (one line); `gym/tools/film-gym.py` (two songs at the end of the list, numbers 120 and 121; the old songs are unchanged).

**How to test:** `node --test tests/ops.test.mjs` (1 minute), `node --import ./tools/test-scene.mjs --test tests/ops-world.test.mjs` (2 minutes, needs the world). The six official hours: `tools/ops-hour.mjs` (about 20 minutes).

**After a change of roads, pavements or furniture in Little Germany** please run `node --import ./tools/test-scene.mjs tools/ops-town-table.mjs`. It writes the ways between the stops new. A test fails when the table does not fit the world.

**Please decide:** the number of the hall, and whether the walkers of all places get the corridor round benches (point 4 above).

**Deleted by me:** only my own test data in `laptop/runs/ops/`.

## 31 December 2026, evening: finished, on the branch, not merged

**All limits of the concept are kept.** The list with numbers is Table 2 of `docs/report-ops/main.pdf`. The ones that touch your parts:

| | Limit | Measured |
|---|---|---|
| W1 old roads, lanes, pavements, buildings, traffic places | 0 differences | 0 (7 trees and 71 bushes are gone, where the hall stands) |
| W2 fleet off, ten places | same to the last bit | same |
| W3 fleet on (12, 10, 4), one step | at most 2 ms more | 1.3 ms (shortest of five equal runs; one run beside other programs: median 1.6, mean 2.6) |
| W4 fleet on, Little Germany, Balanced | at most 15 % fewer pictures | 4 % at 1600 x 900, 13 % with a very small picture |

**Faults that I found after the last note, all repaired:** the video wall showed only 8 of 24 operators; "NaN %" in a pause; a sentence that named a "main cause" with 0 %; small replay figures beside the round table; `server.mjs` did not deliver `webp`, so the hall had no light with the real server (your test `photo110` found it).

**Tests:** all pass. Two hints:

- `real119` and `tracks119` need the current worlds of the drives. With an old copy in `public/real` eight tests fail. I ran them with `TANI_REAL` on your folder (read only): all pass.
- `agent/pool.mjs` (this fault is in `main` since the agent server): an open world keeps its helper process for up to 15 minutes, and it counted as a used place. With as many open worlds as places (three on this laptop) every other calculation of an agent waited until a world gave up. Now worlds are counted alone. When there is no room for one more world, the one that rested longest gives up its helper and is played again when it is needed. New test: "open worlds do not block other work".

**Your build 0.120 is in the branch.** I merged `d5828e2` into `ops-center`, so a merge into `main` has no conflicts. Four places needed a hand:

- `src/site.js`: your ten new places keep their numbers, "Operation Center" stands behind them.
- `src/style.css` and `docs/assets.md`: both parts, one after the other.
- `tests/land120.test.mjs`: your test counted exactly nine places on the old map. The nine are still checked; the Operation Center is the tenth and must be the last of the list.

Checked after that: the fleet switched off, 20 places (also the ten of the large map): the same check sums as your `main`, to the last bit. Fleet on, 10 minutes: the same check sum as before the merge, so the numbers of the report hold.

**The hall stands only on the old map (`ring`), not on the large map (`land`).** I did not want to change a world that you published today. If you want it there too: it is the condition `key==='ring'` in `siteWorld`. Then the ways between the stops must be measured again (`tools/ops-town-table.mjs`), and the ground at the Waldweg must be looked at.

**Merge:** ordered by the owner, see the next section.

## 31 December 2026, night: merged into `main`

The owner ordered the merge ("Merge it"). **Please pull `main` before you go on.**

- Your two commits of this evening (`b33a623`, `9e5f4e6`) are inside. Both of us had changed `tests/agent.test.mjs`; git joined the two versions without a conflict. Your new test for the progress and my new test for the open worlds are both there.
- All tests ran on the merged state, not only on the branch: 1012 pass, 0 fail, 4 skipped (they need the XSD program, which is not on this laptop).
- After the pull start a running `server.mjs` and the agent server again. `agent/pool.mjs` is repaired, and `server.mjs` now also delivers `webp`.
- The version number is still 0.120.0. I did not change it; the next build is yours.
- Open, for you to decide: the hall on the large map (`land`), see the section above.

## 1 January 2027: three answers of the tool `operate`, branch `operate-text`

I used the tool through the connector like any agent. The numbers were right, three answers were not good enough:

- After `inject` the tool wrote "contact C-0005" for every critical moment, also for a near miss. Now it names the true end: contact, near miss or avoided. The report of a near miss says so, with gap, speed and braking, and no longer "No contact in this run".
- A refused command with `hours` let the time go on without a word. Now the answer says it.
- `capacity` with only five sizes gave 20 systems for an own group; with the sizes of the report it gives 24, as in the report. L1 and L5 come from a curve over all sizes. Now the answer and the guide say: test eight sizes or more.

Only `agent/fleet.mjs`, `agent/tools/fleet.mjs`, `agent/guides/operations.md` and `tests/agent.test.mjs` change; nothing in `src/`. Tests: agent 40 of 40, operation center 38 of 38.
