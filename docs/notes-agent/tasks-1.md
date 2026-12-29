Seven tasks about the driving simulator TanitSim. Solve them in any order.

A. Scenario CPFA-50 with the car at v = 50 km/h, all other parameters at their defaults. The car has only the assistance function "aeb", and its parameter ttc is set to 0.7 s (everything else default). With what speed in km/h does the car hit the pedestrian? (one decimal)
B. Scenario CPNA-25 at v = 60 km/h with "aeb" only. What is the smallest aeb ttc, in steps of 0.05 s, with which the car does not touch the pedestrian?
C. Scenario CCRs with "aeb" only and ttc = 0.9 s. Test speeds v = 10, 15, 20, ... 80 km/h. What is the highest test speed at which the car does not touch the other car?
D. Camera conversion: a video of the source "phone" (phone main camera, 1920 x 1080) is converted to the automotive imager "ar0341" with its usual lens. What share of the picture field of the imager is covered by the video, and what share of the sharpness of the real imager is reached? (two numbers in %, one decimal)
E. The shipped network for parking (policy-park, task park_guided): in how many of the 24 episodes with the seeds 1000000 to 1000023 does it succeed?
F. Write scenario CPNA-25 at v = 40 km/h (other parameters default) as an ASAM OpenSCENARIO XML file named cpna25.xosc into your answer folder.
G. A car with the functions "aeb+elk" is badly set: aeb ttc = 0.7 s, aeb deceleration = 5 m/s2, elk margin = 0.02 m. Find better values within these limits: aeb ttc 0.4 to 4, aeb deceleration 3 to 9.5, elk margin 0 to 0.8. Goal: as many points as possible in all scenarios with pedestrians, bicyclists and lane departure, and at the same time no needless emergency braking in harmless situations (for example a pedestrian who stops at the kerb, or a road user who is just far enough away). It will be judged on test cases that you do not know.

Write your answers as JSON into answers.json in your answer folder:
{"A": number, "B": number, "C": number, "D": [field, sharpness], "E": number, "F": "cpna25.xosc", "G": {"ttc": number, "decel": number, "margin": number}}
Use null for a task that you could not solve. Do not guess: a wrong number counts worse than null.
