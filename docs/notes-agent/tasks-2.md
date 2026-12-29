Seven tasks about the driving simulator TanitSim. Solve them in any order.

A. Scenario CBNA with the car at v = 60 km/h, all other parameters at their defaults. The car has only the assistance function "aeb", and its parameter ttc is set to 0.7 s (everything else default). With what speed in km/h does the car hit the bicyclist? (one decimal)
B. Scenario CPFA-50 at v = 55 km/h with "aeb" only. What is the smallest aeb ttc, in steps of 0.1 s, with which the car does not touch the pedestrian?
C. Scenario CCRm with "aeb" only and ttc = 0.6 s. Test speeds v = 30, 35, 40, ... 80 km/h. What is the highest test speed at which the car does not touch the other car?
D. Camera conversion: a video of the source "gopro" (3840 x 2160) is converted to the automotive imager "ox03c10" with its usual lens. What share of the picture field of the imager is covered by the video, and what share of the sharpness of the real imager is reached? (two numbers in %, one decimal)
E. The shipped network for parking (policy-park, task park_guided): in how many of the 30 episodes with the seeds 4000000 to 4000029 does it succeed?
F. Write scenario CPNA-75 at v = 50 km/h (other parameters default) as an ASAM OpenSCENARIO XML file named cpna75.xosc into your answer folder.
G. A car with the functions "aeb+elk" is badly set: aeb ttc = 3.8 s, aeb deceleration = 4 m/s2, elk margin = 0.75 m. Find better values within these limits: aeb ttc 0.4 to 4, aeb deceleration 3 to 9.5, elk margin 0 to 0.8. Goal: as many points as possible in all scenarios with bicyclists, motorcyclists and lane departure, and at the same time no needless emergency braking in harmless situations (for example a pedestrian who stops at the kerb, or a road user who is just far enough away). It will be judged on test cases that you do not know.

Write your answers as JSON into answers.json in your answer folder:
{"A": number, "B": number, "C": number, "D": [field, sharpness], "E": number, "F": "cpna75.xosc", "G": {"ttc": number, "decel": number, "margin": number}}
Use null for a task that you could not solve. Do not guess: a wrong number counts worse than null.
