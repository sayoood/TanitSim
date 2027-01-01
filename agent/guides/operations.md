# Operation center: robotaxis, delivery bots, humanoid robots
A fleet under technical supervision (StVG, AFGBV, UN R185): run it, disturb it, read the incidents, find the largest group for one operator.

1. `operate {"do": "run", "config": {"taxis": 12, "bots": 10, "humanoids": 4, "operators": 2, "group": 13}, "hours": 24}` gives a run id `fleet-...`. All settings: `operate {"do": "settings"}`.
2. Go on or act: `operate {"do": "act", "id": "fleet-...", "hours": 24}`, or a command: `{"kind": "off", "sys": "T-01"}`, `{"kind": "ground", "version": "1.1.0"}` (all systems of this version stop safely), `{"kind": "inject", "sys": "T-02", "scenario": "child"}`, `{"kind": "inject", "sys": "B-01", "event": "blocked"}`. Injected events are marked and do not count as natural.
3. Read: `operate {"do": "report", "id": "fleet-...", "what": "incidents"}`, then `"what": "incident", "case": "C-0002"` for causes, liability and measures; also `law`, `releases`, `scenarios`, `operators`, `systems`.
4. Weeks: with `"hours": 672` the center learns from its cases. New rules come every `releaseDays` days, tested on all stored cases, then rolled out in steps. Compare with `"learn": false`.
5. `operate {"do": "capacity", "config": {"operators": 6, "teamwork": "pool", "rounds": 0, "selfcheck": true, ...}}` finds the largest group for one operator. Test eight sizes or more: L1 and L5 are read from a curve over all sizes, and with few sizes the answer can be a step too low.

How to read the numbers:
- The limits were fixed before the first measurement: L1 red requests within 10 s in 95 %, L2 amber within 30 s in 95 %, L3 busy at most 70 %, L4 wrong releases at most 2 %, L5 hidden faults noticed within 120 s in 90 %. The unfavourable end of the 95 % range has to keep the limit.
- Red requests are rare. Use `"exposure": 80000` for a result that you want to rely on.
- Settings marked "assumption" are estimates. Change them (`stress`, `skill`) and look if your conclusion stays.
- Operators never steer. Commands `steer`, `brake`, `accelerate` do not exist: that would be remote driving, another activity in the law (StVFernLV).
- The liability view is a first assessment for engineering work, not legal advice.

In 3D: `world {"do": "open", "place": "Little Germany", "fleet": {"taxis": 12, "bots": 10, "humanoids": 4}}` switches the fleet on around your own car. Give commands with `world {"do": "act", "id": "world-...", "seconds": 5, "fleet": {"kind": "inject", "sys": "T-02", "scenario": "child"}}` and take pictures with `look {"id": "world-..."}`. The place "Operation Center" starts on the road to the hall. The page of the center itself is `ops.html`.
