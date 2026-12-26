import assert from 'node:assert/strict'
import test from 'node:test'
import { seatsOf, TURN } from '../src/blast/name.ts'
import { CORNERS, spread, titleShot } from '../src/world/title.ts'

const WIDE = { L: 2.09, U: 2.52, C: 2.54, A: 2.76, S: 2.48, I: 0.66, M: 3.42 }

test('the whole name fits the first screen of every phone, tablet and monitor', () => {
  for (const aspect of [0.42, 0.46, 0.56, 0.7, 0.9, 1.09, 1.12, 1.33, 1.5, 1.78, 2.4]) {
    const shot = titleShot(aspect)
    const edge = Math.tan((shot.fov * Math.PI) / 360) * aspect
    for (const corner of CORNERS) assert.ok(spread(shot, corner) < edge * 0.96, `${aspect}: ${spread(shot, corner).toFixed(3)} of ${edge.toFixed(3)}`)
    assert.ok(shot.fov < 62, `${aspect}: ${shot.fov.toFixed(1)}`)
  }
})

test('the corners of the title are the ends of the letters', () => {
  const seats = seatsOf((char) => WIDE[char])
  const ends = [seats[0], seats.at(-1)].map(({ x, z, wide }, i) => [x + Math.cos(TURN) * wide * (i - 0.5), z + Math.sin(TURN) * wide * (i - 0.5)])
  for (const [i, [x, z]] of ends.entries()) assert.ok(Math.hypot(x - CORNERS[i * 2][0], z - CORNERS[i * 2][2]) < 0.1, `${x.toFixed(2)} ${z.toFixed(2)}`)
})
