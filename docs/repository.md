# The repository and what is not in it

The repository is public. These files stay out of it. They are listed in `.gitignore`.

| File | Reason | SHA-256 |
|---|---|---|
| `public/q4-body.glb` | car model of the default vehicle: no licence is on record | `aff2b2b67114fa3b…` |
| `public/look-rig.glb` | contains the front of that car model | `a512902774e26346…` |
| `public/look-rig-shadow.png` | made from it | `45cf3498f15ed3fc…` |
| `public/gym-rig.glb` | contains a part of that car model | `26437a21455887ae…` |
| `public/gym-rig-shadow.png` | made from it | `653a763c70f3a4f0…` |
| `public/streetRough.png` | one channel comes from own driving footage; the rights are not confirmed | `03176378db8e5449…` |
| `tools/c1_model.py` | private program of the owner | `e6011cd83c846dfb…` |
| `real/streets.json` | plan of the real streets | `5995b13ab6244297…` |
| `public/real/`, `real/street-*.mjs`, pictures of the real drives in report and paper | show real people, houses and places | |
| `docs/competitors112.html`, `reports/TaniWorld competitor analysis.md`, `research_notes/` | internal market study | |
| `evidence/`, except small results that tests and programs read | several gigabytes of test pictures and films | |
| `Keys.txt` | secrets. Never read, print, copy or serve this file | |

## Work with a clone

1. Clone to a normal local folder. **Never put a `.git` folder into Google Drive**: the sync damages it.
2. `node tools/clone-setup.mjs "<project folder on Google Drive>"` copies the private files from the Drive into the clone. They stay ignored by git.
3. `node server.mjs 4173` starts the page. `npm test` runs all tests. Without step 2 the page misses its default car, and the tests for the real drives leave themselves out.

## Rules for every push

- Look at `git diff --cached --stat` first. New models, textures and films need a source and a licence in `docs/assets.md` before they are pushed.
- Nothing from real drives, no photos of people, no names, mail addresses or keys.
- The project has no licence of its own yet. Public to read does not mean free to use. The owner decides about a licence.
