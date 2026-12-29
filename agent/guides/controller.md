# Write an own controller
`save {"what": "controller", "title": "brake early", "text": "function drive(o, memory){ ... }"}` checks it and gives an id. The same interface holds for a driving program.

```js
function drive(o, memory){          // called 20 times a second; memory is an empty object that stays between calls
  // return {accel, steer}  accel in m/s2 (-9.5 to 4), steer = angle of the front wheels in rad, left positive
  // or     {throttle, brake, steer} with 0..1
  return o.base                      // o.base = {accel, steer}: what the functions below want
}
```

**Stand on the built-in functions.** `{"code": "code-...", "base": "aeb+elk"}`: `o.base` then holds their command, with emergency braking and lane keeping. Change only the case you want to solve and return `o.base` otherwise. Without `base`, `o.base` only keeps lane and speed, and everything else is lost. The base may be any mixture: `isa` holds the speed limit, `acc` the distance to the car ahead, `lka` steers back at the line, `elk` at the edge of the road; `assist` takes for each test what its protocol asks for. In free drives (`drive`, `world`) `o.base` is always the built-in pilot. `params` may hold numbers of both: `{"ttc": 2, "aeb.ttc": 1.4}`.

| Field of `o` | Meaning |
|---|---|
| `t`, `v`, `accel`, `yaw_rate`, `steer` | time s, speed m/s, m/s2, rad/s, rad |
| `length`, `width`, `wheelbase` | own car, m |
| `lane` | `offset` (left of the centre, m), `heading` (car against lane, left positive), `width`, `limit` (m/s), `path`: points `[x, y]` of the lane centre 3, 6, 10, 15, 22, 30, 40 and 55 m ahead; or null |
| `objects` | nearest first: `id, kind, x, y, vx, vy, heading, length, width`; x forward, y left; vx, vy over ground in your axes |
| `params` | the numbers given with the stack: `{"code": "code-...", "params": {"ttc": 1.4}}`; `tune` can change them |

The objects are the truth of the simulator, without noise or delay. A real sensor sees less.

A useful pattern: predict every object for the next two seconds, brake only when the paths meet.
```js
function drive(o){
  const p = {ttc: 1.5, brake: -8.5, ...o.params}
  for (const a of o.objects) for (let t = 0.1; t < p.ttc; t += 0.1) {
    const x = a.x + (a.vx - o.v)*t, y = a.y + a.vy*t
    if (x > -1 && x < o.length/2 + a.length/2 && Math.abs(y) < (o.width + a.width)/2 + 0.1) return {accel: p.brake, steer: o.base.steer}
  }
  return o.base
}
```
To see what it thinks: return `note` too, for example `{accel, steer, note: "evade " + gap}`. `inspect` shows it beside the time line, together with the turning of your car.

The other car seems to turn although it drives straight? Then you are turning: `x, y` are in your own axes. Predict your own way along `lane.path`.

Not available inside a controller: random numbers, the clock, files, network. An endless loop is stopped.

A program of your own (any language) can drive too: `{"stack": "http://127.0.0.1:9000/act"}`. It gets `POST` with `{"obs": o, "run": "..", "reset": true|false}` (several runs at the same time: keep your memory per `run`, `reset` is true at its first question) and answers `{"accel": .., "steer": ..}`.
