# The cabin of the A6 (and of the Q4), rebuilt after photographs

The user sent two photographs of the real car. They were only looked at; no part of them is in the project.

## Files

| Part | File |
|---|---|
| Dashboard, doors, console, vents, panel, mirror screens | `src/a6-front.js` |
| Seats, roof, pillars, cabin mirror, passenger screen | `src/a6-cabin.js` |
| What the displays show | `src/a6-screens.js` |
| Wheel: loads `public/cabin-wheel.glb` and flattens it above and below | `src/cabin-dress.js` (`squircle`) |
| Camera places (Road, Cockpit, Passenger display) | `src/a6.js` (`viewsA6`) |
| Tests | `tests/cabin118.test.mjs` |

## How it is built

**One line, the rail** (`RAIL`), seen from above: left rear door, dashboard, right rear door. A place is `at(s, d, y)`: `s` metres along the line (0 = middle of the car, left is negative), `d` metres towards the people, `y` height.

| To change | Do |
|---|---|
| How far the dashboard wraps around | Points of `RAIL` |
| Cross-section of a part | The list of `[d, y]` in its `loft(...)` |
| Outline of the panel | Points of `PANEL`: `[x, y, r]`, `r` = how far before and after the corner the curve begins |
| How much the panel bends around the driver | `bow` |

Helpers: `loft` moves a profile along the line, `sheet` makes a bent plate with any outline, `rim` makes its edge, `outline` makes soft corners. `flatten` and `batch` join everything of one material, so the whole cabin is about 54 draw calls and 200,000 triangles (before: 49 and 129,000).

## Lessons

1. **Bent plates need points on straight edges too.** With points only at the corners, the edge of the panel cut through its own picture. `outline` now adds a point every 2 cm.
2. **Look from the driver's eye, by program.** The tube in front of the mirror screen was there for many builds. The test sends rays from the eye to every point of the screens.
3. **The LiDAR in the cabin** came from `seat()` in `src/view.js`: it lets roof sensors fall onto the skin of the car, and glass did not count as skin. Now glass counts for the roof, and the cabin never does.
4. **Light at night:** `dim(dark)` lowers the soft light of the cabin and the displays when it gets dark outside.

## Not done

- Seats, roof and rear are still simple. The three camera places hardly show them.
- Halls 1 and 2 keep their old wheel and dashboard. Halls 3 and 4 have the wheel in its round form, because the robots learned with it.
