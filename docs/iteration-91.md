# Run graph

[Open TaniWorld](http://127.0.0.1:4173/) · [Graph editor](../evidence/graph91-installed.png) · [Driving display](../evidence/graph91-installed-dock.png)

Choose **Graph** from Drive. Opening the editor holds the simulation and releases held inputs. A graph subscribes to the same physics steps as the existing controls. The current driver retains authority over the car.

1. Choose **Road**, **Speed**, **Parking** or **Recording**. Click a module on the left to add another instance. Drag a node by its body, drag the background to pan, scroll to zoom, or use Fit.
2. Select an output and then an input, or choose the upstream node in the right-hand panel. Set each module's sample rate. Time series and Stop condition also take a numeric field. Stop supports a threshold in either direction.
3. **Apply** arms a fresh trace at the current tick. **+1 tick** and **Advance** give a bounded run. **Run** and **Hold** control continuous operation. Return with **Drive** for live plots and actor positions. Use **Disable** to remove monitoring.
4. Save the graph as JSON. Download the trace separately before changing scenarios or applying a new configuration. The browser remembers applied wiring and requires a deliberate start. An active graph is also copied to the start of each new recording part as metadata. Importing the recording never executes modules.

## A parking experiment

Open Garage, choose a scenario and a driver, then open Graph and select Parking. Connect Parking target to a Stop condition, select **parked**, choose **≥ 1** and set both nodes to 60 Hz. Add a second Stop condition for ego contacts at **≥ 1**. Set Ego motion to 60 Hz as well. Choose Run. When the car fits the bay and stops, or a contact occurs, the clock holds. The Parking template already records position and clearance through its Trace export node. In Manual, return to Drive to use the keyboard.

## Clock and data contract

The simulation advances at 60 ticks per simulated second. The scheduler evaluates typed dependencies in topological order after an integration step. Allowed rates are 1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30 and 60 Hz. A 10 Hz source first publishes six ticks after arming. Consumers hold the newest input available at their tick. They wait for every initial input. Each exported record gives the consumer tick, input ticks and data. A discontinuity disarms the graph. Model replies, operator inputs and external load can still change a live drive.

The 15 built-in module types cover a clock, six sources, three calculations, three visualizations and two sinks. Camera schedule emits camera names on capture ticks. Images and pixel maps remain in the recorder. Following gap uses a 3.2 m corridor and a 45 m actor range. It is an estimate on curves. The graph accepts up to 28 nodes, four driving panels and approximately 8 MiB of trace entries. Overflow counts are exported. Imports validate identifiers, types, wiring, rates, thresholds and cycles. There is no arbitrary script execution or ROS network transport.

## Checks

The [scheduler tests](../tests/graph91.test.mjs) compare identical traces for single steps and groups of twelve over 240 ticks. They exercise mixed rates, stale inputs, invalid wiring and exact stop ticks. The [browser checks](../tools/graph91.mjs) run 60 ticks then one additional tick, rewire a graph, change a rate, switch templates and disable it. The [garage test](../tools/garage92.mjs) records at the same time and checks 120 parking samples over 720 physics ticks.
