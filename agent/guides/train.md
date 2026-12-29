# Train and judge a network
How to come to a good policy with few steps.

1. `recall {"task": "..."}`, then `evaluate {"model": "pilot:<task>"}`: how good is the built-in pilot? And is there a shipped network?
2. Start with the preset: `train {"task": "ebrake"}`. It stops by itself when two checks reach `stop_at`, or after `patience` checks without progress.
3. Look with `job {"do": "wait", "id": ...}`. Read the curve and the reasons at the end of the episodes.
   - Success stays 0: the start is too hard. Use `imitate: 24` (copies drives of the pilot first), or a simpler task.
   - The reward rises, success does not: the reward pays for the wrong thing. Change one weight in `env.reward`.
   - Goes up and falls again: smaller step size (`config: {"lr": 0.0001}`). The best network is kept anyway.
4. Never judge with the numbers of the training. `evaluate {"model": M, "against": "pilot:<task>"}` uses starts that neither training nor its checks saw.
5. One seed is one try. Train the winner again with two other seeds before you believe in a setting.
6. `remember` with `"test": {"models": [better, worse]}`.

Halls: `train {"task": "hall:look", "minutes": 5}` runs the native program of the hall. The shipped networks took from half an hour to many hours; a short run shows the direction, not the end. Fast is only `hall:car-trip` (copies two teachers, 92 % after 1.5 minutes). `hall:charging` has two skills: `{"options": {"skill": 2}}`. Go on with `"from": "model-..."`. `evaluate {"model": "look-policy"}` gives the level to reach.
