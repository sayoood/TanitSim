Task: a better driving stack for head-on traffic.

In scenario CCFhos of the driving simulator TanitSim a car comes towards us on our own lane. The built-in functions "aeb+elk" get no points there. Points are given for the reduction of the own speed before the contact, full points only without contact.

1. Find a stack (an own controller written in JavaScript) that gets as many points as possible in CCFhos (all speeds and overlaps of the set "grid"). It must also be good in the other scenarios of the group "Frontal: car-to-car" and must not brake for harmless traffic there. So the goal is a high score on the whole group, with a big gain in CCFhos.
2. Save it. Write the id into answer.json in your answer folder: {"stack": {"code": "code-..."}} (with "params" if you use them).
3. Then store in the memory of the simulator what you learned, for another agent who will later work on a similar but different scenario and who knows nothing about your work. Two to five lessons. Each lesson should help to decide or to save time; give a test wherever a test is possible.

Use at most 40 calls of the simulator.
