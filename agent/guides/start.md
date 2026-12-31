# Start: which tool for which question
How to get an answer with few calls.

| You want to | Call |
|---|---|
| know what was learned before | `recall {"task": "your goal in a few words"}` |
| find names (scenarios, places, tasks, models, imagers) | `find {"what": "scenarios", "query": "bicyclist"}` |
| know how good a stack is | `test_stack {"stack": "aeb+elk"}`, then `"set": "grid"` |
| see single speeds, or what one number changes | `test_stack {"stack": "aeb", "scenarios": ["CCRs v=10:80:10"]}`, `"vary": {"aeb.ttc": "0.8:1.4:0.1"}` |
| know whether A is better than B | `test_stack {"stack": A, "against": B, "set": "grid"}` |
| know why a case fails | `inspect {"id": "CCFtap v=20", "stack": "aeb+elk"}` |
| know from which speed it fails | `search_failures {"scenario": "CCFtap"}` |
| get better numbers | `tune {"ranges": {"aeb.ttc": [0.8, 2.5]}}` |
| drive in a town | `drive {"place": "Little Germany", "seeds": [1,2,3]}` |
| act yourself | `world {"do": "open", "place": "Ring Motorway"}` |
| train and judge a network | `train {"task": "ebrake"}`, `evaluate {"model": "model-..."}` |
| run a fleet of robotaxis, bots and humanoids | `operate {"do": "run"}`, guide `operations` |
| convert a real video | `convert {"source": "phone", "file": "..."}` |

Rules that save work:
- Give ids on. `inspect {"id": "suite-...", "compare": "suite-..."}` shows what changed.
- The same call is free the second time. Do not copy long results into your notes; keep the id.
- One change at a time, compared with `against` on the same cases.
- A 95 % range that includes 0 is no proof. More cases (`"set": "grid"`) make it narrower.
- Units: SI, speeds of scenarios in km/h. Left is positive.
