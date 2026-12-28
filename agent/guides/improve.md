# Improve a driving stack
From the first test to a lesson that is proven.

1. `recall {"task": "your goal"}`. Use confirmed lessons as the start, not as the end.
2. `test_stack {"stack": S, "set": "grid"}`: note the score and the scenarios that fail. Compare a few mixtures of the built-in functions first (`find {"what": "stacks"}`), that costs one call each.
3. `inspect` two or three failed cases of different scenarios. Ask: seen too late, braked too late, braked too weakly, or wrong decision (steering, right of way)? Numbers only help the first three; a wrong decision needs a controller (guide `controller`).
4. Change one thing.
   - Numbers: `tune {"ranges": {...}, "starts": [your guess]}`. Tune few numbers at once, at most three.
   - Behaviour: `save` a controller, keep `o.base` where it is good, and change only the case you understood.
5. `test_stack {"stack": new, "against": S, "set": "grid"}`. Go on only when the range lies above 0 and nothing else got worse (look at the groups).
6. Repeat 3 to 5 while the score rises. Stop after two rounds without progress.
7. Once at the end: the same comparison with `"split": "held-out"`. If it is not better there, it is not better.
8. `remember {"do": "add", "text": ..., "test": {"better": new, "than": S, "scenarios": [...]}}`.

Traps:
- Braking more is not better: harmless twins fail when the car brakes for nobody. The score is safety x calm.
- The numbers of the built-in functions change nothing in head-on traffic (CCFhos, CCFhol). There only an own controller helps.
- `assist` knows which test is running and takes the functions that its protocol asks for. A car on the road does not know that. Good as a base for the tests, not as a proof for one fixed car.
- Do not choose between stacks with held-out cases. Every look is counted.
