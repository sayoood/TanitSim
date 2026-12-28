# Write an own controller
The interface of `save {"what": "controller"}` and of a driving program.

```js
function drive(o, memory){          // called 20 times a second; memory is an empty object that stays between calls
  // return {accel, steer}  accel in m/s2 (-9.5 to 4), steer = angle of the front wheels in rad, left positive
  // or     {throttle, brake, steer} with 0..1
  return o.base                      // o.base = {accel, steer}: lane and speed keeping without any safety function
}
```

| Field of `o` | Meaning |
|---|---|
| `t`, `v`, `accel`, `yaw_rate`, `steer` | time s, speed m/s, m/s2, rad/s, rad |
| `length`, `width`, `wheelbase` | own car, m |
| `lane` | `offset` (left of the centre), `heading`, `width`, `limit` (m/s), `path` (points of the lane centre ahead) or null |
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
Not available inside a controller: random numbers, the clock, files, network. An endless loop is stopped.

A program of your own (any language) can drive too: `{"stack": "http://127.0.0.1:9000/act"}`. It gets `POST` with `{"obs": o, "run": "..", "reset": true|false}` (several runs at the same time: keep your memory per `run`, `reset` is true at its first question) and answers `{"accel": .., "steer": ..}`.
