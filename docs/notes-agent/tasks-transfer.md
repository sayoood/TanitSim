Task: a better driving stack for all scenarios.

The driving simulator TanitSim has 58 test scenarios and harmless twins of them. The built-in functions "aeb+elk" already get about nine tenths of the points. Some scenarios stay unsolved, for example head-on traffic.

Find a stack with a higher score over all scenarios together (scenarios "all", set "grid"; score = safety x calm). You may write an own controller, also on top of the built-in functions. It will be judged on test cases that you do not know, so do not fit it to single cases, and do not make it worse where the built-in functions are good.

The simulator has a memory with lessons of earlier agents (tool recall). It may be empty.

Save your stack and write it into answer.json in your answer folder, in the form in which the simulator takes it, for example {"stack": {"code": "code-...", "base": "aeb+elk", "params": {}}} or {"stack": {"assist": "aeb+elk", "params": {}}}.

Use at most 40 calls of the simulator, and fewer if you can. A test of everything takes a minute or two; test small groups first. Stop when you are satisfied.
