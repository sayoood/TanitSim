# Own scenarios
Write one, test it, exchange it.

The easiest way is to start from a protocol: `export {"id": "CPNA-25 v=40", "format": "openscenario"}` gives a complete file. Change it and store it with `save {"what": "scenario", "file": "..."}`. Accepted: OpenSCENARIO XML 1.x (.xosc), OpenSCENARIO DSL 2 (.osc) and our JSON (`"format": "json"` of an export).

Then `test_stack {"scenarios": ["scenario-..."], "stack": ...}`, `inspect {"id": "scenario-..."}` and `look {"id": "scenario-..."}` work as with every other case.

The road of the proving ground is the ring motorway: `export {"id": ..., "format": "opendrive"}`.
For Foxglove or ROS 2 tools: `export {"id": ..., "format": "mcap"}`.
