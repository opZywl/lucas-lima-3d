import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createIsland, layout } from '../dev/fisica.island.ts'
import { upright } from '../dev/fisica.rig.ts'
import { slopeQuat } from '../src/physics/math.ts'
import { PACE } from '../src/physics/pace.ts'
import { turnOf } from '../src/rails/hull.ts'
import { Line } from '../src/rails/line.ts'
import { blankPose, outside, poseOf } from '../src/rails/pose.ts'
import { Run } from '../src/rails/run.ts'
import { DECK, LENGTH, TRAIN, Timetable, WAGON, WAIT } from '../src/rails/timetable.ts'

const DT = 1 / 60
const CROSS = 539.8
const line = new Line(layout.rails[0].points)
const { physics, vehicle, state, ground } = await createIsland()
const spot = { x: 0, y: 0, z: 0 }
const pose = blankPose()
const turn = { x: 0, y: 0, z: 0, w: 1 }
const wheels = () => vehicle.wheels.reduce((sum, wheel) => sum + (wheel.contact ? 1 : 0), 0)

test('a lap of the night train takes between 70 and 80 seconds, the express is faster', () => {
  const table = new Timetable(line)
  const night = table.round(0) - WAIT
  const express = table.round(3) - WAIT
  assert.ok(night > 70 && night < 80, `${night}`)
  assert.ok(express > 50 && express < night - 10, `${express}`)
  let top = 0
  for (let t = 0; t < table.round(0); t += 0.05) {
    table.advance(0.05)
    top = Math.max(top, table.speed)
  }
  assert.ok(top > 11 && top < 12.5, `${top}`)
})

test('the train moves without jumps and brakes softly', () => {
  const table = new Timetable(line)
  let s = table.s
  let speed = 0
  for (let t = 0; t < table.round(0) + table.round(1); t += 0.02) {
    table.advance(0.02)
    const gone = line.ahead(s, table.s)
    assert.ok(gone < 0.4, `${gone} m in one step at ${table.s}`)
    assert.ok(Math.abs(table.speed - speed) / 0.02 < 1.6, `${(table.speed - speed) / 0.02} m/s2 at ${table.s}`)
    s = table.s
    speed = table.speed
  }
})

test('the flat wagon stops beside the platform mark', () => {
  const table = new Timetable(line)
  line.at(table.stop - WAGON.nose - WAGON.long / 2, spot)
  const mark = [242.827, 27.72, -93.139]
  assert.ok(Math.abs(spot.x - mark[0]) < 0.6, `${spot.x}`)
  assert.ok(Math.abs(spot.y + DECK - mark[1]) < 0.12, `${spot.y + DECK}`)
  assert.ok(Math.abs(spot.z - mark[2]) < 5.4, `${spot.z}`)
})

test('the timetable tells when the train comes, to the tenth of a second', () => {
  const table = new Timetable(line)
  for (const [from, to] of [[100, 383], [600, 64], [567, 540], [30, 29]]) {
    table.put(from)
    const due = table.due(to)
    let t = 0
    while ((t < 1 || line.ahead(to, table.s) > 6) && t < 200) {
      table.advance(0.02)
      t += 0.02
    }
    const over = line.ahead(to, table.s) / Math.max(1, table.speed)
    assert.ok(Math.abs(t - over - due) < 0.15, `${from} to ${to}: said ${due}, came after ${t - over}`)
  }
  table.bring(84, 3)
  assert.ok(Math.abs(table.due(84) - 3) < 0.05)
})

test('no car of the train touches a wall, a post or the ground anywhere on the lap', () => {
  physics.update(DT)
  for (let s = 0; s < line.long; s += 0.5) {
    for (const index of [0, 2, 3, 6]) {
      poseOf(line, s, 11, index, pose)
      turnOf(pose, turn)
      outside(pose, 0, 2.5, 0, spot)
      assert.ok(!physics.occupied(spot, turn, { x: 1.5, y: 2.1, z: TRAIN[index].long / 2 }), `${TRAIN[index].kind} touches something at s ${s}, ${spot.x.toFixed(1)} ${spot.z.toFixed(1)}`)
    }
    for (const side of [-1.5, 0, 1.5]) {
      line.at(s, spot, side)
      assert.ok(ground.height(spot.x, spot.z) < spot.y + 0.05, `ground above the rail at s ${s}`)
    }
  }
})

test('the crossing closes well before the engine and opens after the last coach', () => {
  const table = new Timetable(line)
  const shut = () => line.ahead(CROSS, table.s) < LENGTH + 3 || table.due(CROSS) < 7
  let since = -1
  let clock = 0
  let least = Infinity
  for (; clock < table.round(0) + table.round(1); clock += 0.05) {
    table.advance(0.05)
    const closed = shut()
    if (!closed) since = -1
    else if (since < 0) since = clock
    const over = line.ahead(CROSS, table.s)
    if (over < LENGTH) assert.ok(closed, `open under the train at ${table.s}`)
    if (over < 1 && !table.waiting) least = Math.min(least, clock - since)
  }
  assert.ok(least > 6, `${least}`)
})

test('whoever stands on the track is thrown aside and lands on the wheels or afloat', () => {
  const run = new Run(physics, vehicle, line)
  const stop = physics.attach({ before: (sim) => run.step(sim / PACE), frame: (alpha) => run.blend(alpha) })
  let hits = 0
  run.bumped = () => hits++
  const { body } = vehicle
  const count = 41
  for (let i = 0; i < count; i++) {
    const s = (i * line.long) / count + 3
    const side = [0, 0.9, -0.9][i % 3]
    line.at(s, spot, side)
    vehicle.respawn({ x: 0, z: 62, y: ground.height(0, 62), yaw: 0 })
    run.table.bring(s - 14, 0)
    run.settle()
    hits = 0
    Object.assign(physics.focus, spot)
    physics.attend()
    body.setTranslation({ x: spot.x, y: spot.y + 0.25, z: spot.z }, true)
    body.setRotation(slopeQuat(line.yaw(s) + [0, Math.PI, Math.PI / 2, -0.7][i % 4], { x: 0, y: 1, z: 0 }), true)
    body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    let landed = 0
    for (let t = 0; t < 34 && landed < 3; t += DT) {
      vehicle.setInput({ throttle: 0, brake: 0, steer: 0, handbrake: 1, boost: false })
      physics.update(DT)
      if (hits && !run.toss) landed += DT
    }
    const at = body.translation()
    line.at(line.near(at.x, at.z), spot)
    const away = Math.hypot(spot.x - at.x, spot.z - at.z)
    const tale = `s ${s.toFixed(0)}: ${hits} hits, ended at ${at.x.toFixed(1)} ${at.y.toFixed(1)} ${at.z.toFixed(1)}, ${away.toFixed(1)} m from the track, wheels ${wheels()}, upright ${upright(state).toFixed(2)}`
    assert.equal(hits, 1, tale)
    assert.ok(upright(state) > 0.7, tale)
    assert.ok(wheels() >= 3 || state.afloat, tale)
    assert.ok(away > 4, tale)
  }
  stop()
  run.dispose()
})
