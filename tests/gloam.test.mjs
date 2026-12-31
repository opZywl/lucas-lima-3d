import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { layout, readHeights } from '../dev/fisica.island.ts'
import { Air, LIFE, SPEED } from '../src/gloam/air.ts'
import { denOf } from '../src/gloam/den.ts'
import { DOG } from '../src/gloam/dog/build.ts'
import { Dog } from '../src/gloam/dog/dog.ts'
import { openTroupe } from '../src/gloam/pack.ts'
import { Shove, space } from '../src/gloam/shove.ts'
import { Bones } from '../src/gloam/skin/bones.ts'
import { seeded } from '../src/wings/math.ts'

const read = (name) => fs.readFileSync(new URL(`../public/assets/${name}`, import.meta.url))
const troupe = await openTroupe({
  json: async (name) => JSON.parse(read(name)),
  binary: async (name) => {
    const raw = read(name)
    return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
  }
})
const ground = readHeights()
const pad = layout.pads.find(({ name }) => name === 'den')
const yard = () => denOf(JSON.parse(read('biomes/arcano.json')), pad, ground)

function kennel(seed = 7) {
  const heard = []
  const rings = []
  const random = seeded(seed)
  const den = yard()
  const dog = new Dog(troupe.dog.cast, den, {
    sound: (name) => heard.push(name),
    ring: (tag, x, y, z, dx, dy, dz, power) => rings.push({ tag, x, y, z, dx, dy, dz, power }),
    gust() {},
    dust() {},
    stars() {}
  }, random)
  const car = { x: 330, y: 30, z: -40, speed: 0, still: 0, hush: 99, here: true }
  return { dog, car, den, heard, rings, random }
}

function visit(car, time) {
  const span = time % 150
  const far = span < 12 ? 70 - span * 4 : span < 40 ? 22 : span < 62 ? 14 : span < 80 ? 14 + (span - 62) * 5 : 130
  const swing = span < 40 && span > 12 ? Math.sin(span * 0.6) * 0.7 : 0.1
  const x = pad.x + Math.cos(swing) * far
  const z = pad.z + Math.sin(swing) * far
  car.speed = Math.hypot(x - car.x, z - car.z) * 60
  car.x = x
  car.z = z
  car.y = ground(x, z)
  car.hush += 1 / 60
}

test('gloam: the pack opens, every vertex holds on to real bones and the resting pose is the model itself', () => {
  for (const { cast, hide } of Object.values(troupe)) {
    const bones = new Bones(cast)
    bones.solve()
    const out = new Float32Array(bones.count * 12)
    bones.write(out)
    for (let i = 0; i < bones.count; i++) for (let a = 0; a < 3; a++) for (let c = 0; c < 4; c++) assert.ok(Math.abs(out[i * 12 + a * 4 + c] - (a === c ? 1 : 0)) < 1e-3)
    for (let i = 0; i < hide.tie.length; i += 4) assert.ok(hide.tie[i] < bones.count && hide.tie[i + 1] < bones.count)
    assert.ok(Math.max(...hide.index) < hide.position.length / 3)
  }
  const [near, far] = troupe.dog.cast.levels
  assert.ok(near[1] <= 11600 && far[1] <= 4100, `${near[1]} ${far[1]}`)
})

test('gloam: half an hour with the dog: he stays in his den, the chain holds, no standing paw slides and he never gets stuck', () => {
  const { dog, car, den } = kennel()
  const legs = DOG.legs.map(([, , name]) => dog.quad.bones.at(name))
  const toes = legs.map(() => ({ down: false, marks: [] }))
  const seen = {}
  let since = 0
  let last = dog.act
  let worst = 0
  let long = 0
  let out = 0
  const v = [0, 0, 0]
  for (let i = 0; i < 30 * 60 * 60; i++) {
    const time = i / 60
    visit(car, time)
    dog.step(1 / 60, car)
    seen[dog.act] = (seen[dog.act] ?? 0) + 1
    since = dog.act === last ? since + 1 / 60 : 0
    last = dog.act
    assert.ok(since < (dog.act === 'sleep' ? 160 : 45), `${dog.act} for ${since} s at ${time}`)
    const { quad } = dog
    const c = Math.cos(quad.yaw)
    const s = Math.sin(quad.yaw)
    legs.forEach((bone, k) => {
      const down = quad.gait.air[k] === 0
      const marks = [DOG.toe, DOG.heel].map((end) => {
        quad.bones.carry(bone, DOG.soles[k].x, 0, DOG.soles[k].z + end, v)
        return [quad.x + v[0] * c + v[2] * s, quad.z - v[0] * s + v[2] * c]
      })
      if (down && toes[k].down) {
        const slip = Math.min(...marks.map(([x, z], n) => Math.hypot(x - toes[k].marks[n][0], z - toes[k].marks[n][1])))
        if (slip > worst) worst = slip
      }
      toes[k] = { marks, down }
    })
    long = Math.max(long, Math.hypot(dog.hook[0] - den.stone.x, dog.hook[2] - den.stone.z))
    out = Math.max(out, Math.hypot(dog.x - den.center.x, dog.z - den.center.z))
    assert.ok(Number.isFinite(dog.chain.at[30]) && dog.chain.pull < 0.12, `chain ${dog.chain.pull} at ${time}`)
  }
  assert.ok(worst < 0.03, `slides ${worst}`)
  assert.ok(long <= den.reach, `chain ${long}`)
  assert.ok(out < den.room + 1, `out ${out}`)
  for (const act of ['sleep', 'wake', 'watch', 'bark', 'flop', 'idle', 'patrol', 'sniff', 'home', 'curl', 'charge']) assert.ok(seen[act] > 30, `never ${act}`)
})

test('gloam: three heads bark one after the other, and only at somebody who is near', () => {
  const { dog, car, heard, rings } = kennel(3)
  car.x = 400
  car.here = true
  for (let i = 0; i < 60 * 60; i++) dog.step(1 / 60, car)
  assert.equal(rings.length, 0)
  heard.length = 0
  car.x = pad.x + 21
  car.z = pad.z
  car.y = ground(car.x, car.z)
  for (let i = 0; i < 14 * 60; i++) {
    car.speed = 7
    dog.step(1 / 60, car)
  }
  assert.deepEqual(heard.filter((name) => name.startsWith('bark')).slice(0, 3), ['barkTry', 'barkCatch', 'barkFinally'])
  assert.deepEqual(rings.slice(0, 3).map(({ tag }) => tag), ['R', 'M', 'L'])
  for (const ring of rings.slice(0, 3)) assert.ok(ring.dx > 0.75, 'the rings fly at the car')
})

test('gloam: a bark never pushes the car down a bank or up a wall', () => {
  const grove = layout.roads.grove.points
  let pushed = 0
  for (const [x, , z] of grove) {
    const far = Math.hypot(x - pad.x, z - pad.z)
    if (far > 42) continue
    for (const [sx, sz] of [[pad.x, pad.z], [pad.x + 4, pad.z - 5], [pad.x + 4, pad.z + 5]]) {
      const d = Math.hypot(x - sx, z - sz)
      const dx = (x - sx) / d
      const dz = (z - sz) / d
      const room = space(ground, x, z, dx, dz, 4.6)
      if (room < 0.4) continue
      pushed++
      const y = ground(x, z)
      for (let far = 0; far <= room; far += 0.25) assert.ok(ground(x + dx * far, z + dz * far) > y - 1.2, `falls at ${x} ${z}`)
    }
  }
  assert.ok(pushed > 12, `only ${pushed} pushes`)
  const shove = new Shove()
  let v = { x: 0, y: 0, z: 0 }
  const body = { linvel: () => v, setLinvel: (next) => (v = { ...next }) }
  shove.push(1, 0, 4.6)
  for (let i = 0; i < 60; i++) shove.step(1 / 60, body)
  assert.ok(v.x > 4 && v.x <= 7.5, `speed ${v.x}`)
  assert.equal(shove.on, false)
})

test('gloam: the ring of a bark reaches the car once and lifts the leaves on its way, and they all come down again', () => {
  const air = new Air(40, { x: pad.x, z: pad.z }, pad.radius, ground, seeded(2))
  const y = pad.y + 3.4
  air.ring(0, pad.x, y, pad.z, 0.995, -0.1, 0, 1)
  let struck = 0
  let high = 0
  for (let i = 0; i < 60 * 14; i++) {
    if (air.step(1 / 60, pad.x + 15, pad.y + 0.8, pad.z)) struck++
    for (const leaf of air.leaves) high = Math.max(high, leaf.y - pad.y)
  }
  assert.equal(struck, 1)
  assert.ok(high > 0.8, `leaves ${high}`)
  assert.equal(air.busy, 0)
  assert.ok(SPEED * LIFE > 20)
})
