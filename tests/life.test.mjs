import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
globalThis.self ??= globalThis
const { Rig } = await import('../src/life/skin/rig.ts')
const { Body } = await import('../src/life/skin/body.ts')
const { clipsOf } = await import('../src/life/skin/clips.ts')
const { Animal, FLOAT } = await import('../src/life/mind/animal.ts')
const { Herd } = await import('../src/life/mind/herd.ts')
const { Fence } = await import('../src/life/mind/fence.ts')
const { Footing } = await import('../src/life/mind/footing.ts')
const { Danger, CAR_HALF, CAR_LONG } = await import('../src/life/mind/danger.ts')
const { consider } = await import('../src/life/mind/mind.ts')
const { move, shove, stand } = await import('../src/life/mind/legs.ts')
const { TRAITS } = await import('../src/life/mind/traits.ts')
const { POPULATION } = await import('../src/life/data/population.ts')
const { settle } = await import('../src/life/data/settle.ts')
const { dice } = await import('../src/life/mind/dice.ts')
const { SPECIES } = await import('../src/life/types.ts')
const { BONES, TONES } = await import('../src/life/draw/board.ts')
const { PARTS } = await import('../src/life/draw/zoo.ts')
const { COATS, dyed } = await import('../src/life/data/coats.ts')
const { CHUNK } = await import('../src/people/draw/tailor.ts')

const folder = new URL('../public/assets/life/', import.meta.url)
const zoo = JSON.parse(fs.readFileSync(new URL('zoo.json', folder), 'utf8'))
const rigs = zoo.species
const raw = fs.readFileSync(new URL('zoo.bin', folder))
const bytes = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
const flat = (water = -Infinity) => ({ height: () => 0, water: () => water, surface: () => 'grass', snow: () => 0, grass: () => 1, normal: (x, z, out) => out })
const films = new Map(SPECIES.map((id) => [id, new Map([...clipsOf(new Body(new Rig(id, rigs[id])))].map((clip) => [clip.name, clip]))]))
const speeds = (id) => ['walk', 'trot', 'run'].map((name) => films.get(id).get(name).speed)

const field = (id, seeds, water) => {
  const footing = new Footing(flat(water), new Fence())
  const animals = seeds.map((seed, i) => new Animal({ id, pose: 'stand', radius: 3, ...seed }, i, NaN))
  return { footing, animals, herd: new Herd(animals, 'test'), danger: new Danger() }
}

const live = ({ footing, animals, herd, danger }, car, dt, time, id) => {
  danger.read(car, dt)
  herd.alarm = Math.max(0, herd.alarm - dt)
  const pushed = []
  for (const a of animals) {
    consider(a, dt, herd, { danger, footing, company: null }, speeds(id))
    move(a, dt, footing, herd)
    if (shove(a, danger, dt)) pushed.push(a)
    stand(a, dt, footing, time)
  }
  return pushed
}

const carAt = (x, z, speed, yaw = 0) => ({ position: { x, y: 0.6, z }, velocity: { x: -Math.sin(yaw) * speed, y: 0, z: -Math.cos(yaw) * speed }, forward: { x: -Math.sin(yaw), y: 0, z: -Math.cos(yaw) } })

test('life: one file holds every species, level and part', () => {
  assert.deepEqual(Object.keys(rigs), [...SPECIES])
  assert.equal(bytes.byteLength, zoo.vertices * 16 + zoo.triangles * 6)
  assert.ok(bytes.byteLength <= 700_000, `${bytes.byteLength} bytes`)
  assert.equal(zoo.zones.length, TONES)
  let next = 0
  for (const id of SPECIES) {
    for (const level of [0, 1]) {
      let total = 0
      for (const part of PARTS) {
        const [first, count] = rigs[id].parts[part][level]
        assert.equal(first, next, `${id} ${part}`)
        next += count
        total += count * CHUNK
      }
      assert.ok(total <= (level ? 1900 : 4700), `${id} ${level} ${total}`)
    }
  }
  assert.equal(next * CHUNK, zoo.triangles)
})

test('life: every corner points at a vertex tied to bones of its own rig', () => {
  const words = new Uint32Array(bytes, 0, zoo.vertices * 4)
  const corners = new Uint16Array(bytes, zoo.vertices * 16)
  for (const id of SPECIES) {
    const count = rigs[id].bones.length
    for (const part of PARTS) {
      for (const [first, chunks] of rigs[id].parts[part]) {
        for (let i = first * CHUNK * 3; i < (first + chunks) * CHUNK * 3; i += 3) {
          const [a, b, c] = corners.subarray(i, i + 3)
          if (a === b && b === c) continue
          for (const v of [a, b, c]) {
            assert.ok(v < zoo.vertices)
            const joints = words[v * 4 + 1] >>> 16
            assert.ok((joints & 255) < count && joints >>> 8 < count, `${id} ${part}`)
            assert.ok((words[v * 4 + 3] & 255) < TONES, id)
          }
        }
      }
    }
  }
})

test('life: coats paint every zone and snow animals turn pale', () => {
  for (const id of SPECIES) {
    for (let pick = 0; pick < COATS[id].length; pick++) {
      const tones = dyed(id, pick, [1, 1, 1], false, () => 0)
      assert.equal(tones.length, TONES * 4)
      for (const c of tones) assert.ok(c >= 0 && c <= 1, id)
    }
  }
  const [sun] = dyed('hare', 0, [1, 1, 1], false, () => 0)
  const [snow] = dyed('hare', 0, [1, 1, 1], true, () => 0)
  assert.ok(snow > sun)
})

test('life: every rig fits the bone texture and has lids', () => {
  for (const id of SPECIES) {
    assert.ok(rigs[id].bones.length <= BONES, `${id} ${rigs[id].bones.length}`)
    assert.equal(Object.keys(rigs[id].lids).length, 2, id)
  }
})

test('life: clips are finite, use unit rotations and close their loops', () => {
  for (const [id, clips] of films) {
    for (const name of ['idle', 'walk', 'trot', 'run', 'rest', ...(id === 'cat' ? [] : ['graze'])]) assert.ok(clips.has(name), `${id} ${name}`)
    for (const clip of clips.values()) {
      const { data, stride, frames } = clip
      let step = 0
      for (let f = 0; f < frames; f++) {
        for (let k = 0; k < stride; k++) assert.ok(Number.isFinite(data[f * stride + k]), `${id} ${clip.name}`)
        for (let k = 4; k < stride; k += 4) {
          const at = f * stride + k
          assert.ok(Math.abs(Math.hypot(data[at], data[at + 1], data[at + 2], data[at + 3]) - 1) < 1e-3, `${id} ${clip.name}`)
          if (f) step = Math.max(step, 1 - Math.abs(data[at] * data[at - stride] + data[at + 1] * data[at + 1 - stride] + data[at + 2] * data[at + 2 - stride] + data[at + 3] * data[at + 3 - stride]))
        }
      }
      if (!clip.loop) continue
      for (let k = 4; k < stride; k += 4) {
        const last = (frames - 1) * stride + k
        const seam = 1 - Math.abs(data[last] * data[k] + data[last + 1] * data[k + 1] + data[last + 2] * data[k + 2] + data[last + 3] * data[k + 3])
        assert.ok(seam <= step * 1.6 + 0.002, `${id} ${clip.name} seam ${seam.toFixed(4)} against ${step.toFixed(4)}`)
      }
    }
  }
})

test('life: a car crossing a group never ends inside an animal', () => {
  const report = []
  for (const id of SPECIES) {
    for (const speed of [3, 8, 14, 22, 30]) {
      const seeds = Array.from({ length: 6 }, (_, i) => ({ x: ((i % 3) - 1) * 1.3 + 0.1, z: Math.floor(i / 3) * 1.6 }))
      const scene = field(id, seeds)
      const dt = 1 / 60
      let z = 60
      let touches = 0
      let worst = 0
      for (let time = 0; z > -30; time += dt) {
        z -= speed * dt
        const car = carAt(0, z, speed)
        const pushed = live(scene, car, dt, time, id)
        touches += pushed.length
        for (const a of scene.animals) {
          assert.ok(Number.isFinite(a.x + a.z + a.yaw + a.y), id)
          if (Math.abs(a.z - z) < CAR_LONG - 0.2) worst = Math.max(worst, CAR_HALF - 0.12 - Math.abs(a.x))
        }
      }
      report.push(`${id} ${speed} m/s: ${touches} shoves, worst ${worst.toFixed(2)}`)
      assert.ok(worst < 0.12, report.at(-1))
    }
  }
  if (process.env.LIFE_REPORT) console.log(report.join('\n'))
})

test('life: a car hunting the animals on purpose only nudges them aside', () => {
  const report = []
  for (const id of SPECIES) {
    for (const speed of [4, 9, 16]) {
      const seeds = Array.from({ length: 5 }, (_, i) => ({ x: ((i % 3) - 1) * 1.5, z: Math.floor(i / 3) * 1.8 }))
      const scene = field(id, seeds)
      const dt = 1 / 60
      const car = { x: 0, z: 25, yaw: 0 }
      let worst = 0
      let inside = 0
      let jump = 0
      const before = scene.animals.map((a) => [a.x, a.z])
      for (let time = 0; time < 40; time += dt) {
        const prey = scene.animals.reduce((a, b) => (Math.hypot(a.x - car.x, a.z - car.z) < Math.hypot(b.x - car.x, b.z - car.z) ? a : b))
        const aim = Math.atan2(-(prey.x - car.x), -(prey.z - car.z)) - car.yaw
        const off = Math.atan2(Math.sin(aim), Math.cos(aim))
        car.yaw += Math.max(-1.1, Math.min(1.1, off * 3)) * dt
        car.x -= Math.sin(car.yaw) * speed * dt
        car.z -= Math.cos(car.yaw) * speed * dt
        live(scene, carAt(car.x, car.z, speed, car.yaw), dt, time, id)
        scene.animals.forEach((a, i) => {
          const dx = a.x - car.x
          const dz = a.z - car.z
          const ahead = -dx * Math.sin(car.yaw) - dz * Math.cos(car.yaw)
          const beside = dx * Math.cos(car.yaw) - dz * Math.sin(car.yaw)
          const depth = Math.min(CAR_HALF - 0.12 - Math.abs(beside), CAR_LONG - 0.2 - Math.abs(ahead))
          if (depth > 0.15) inside++
          worst = Math.max(worst, depth)
          jump = Math.max(jump, Math.hypot(a.x - before[i][0], a.z - before[i][1]) / dt)
          before[i][0] = a.x
          before[i][1] = a.z
        })
      }
      report.push(`${id} ${speed} m/s hunted: worst ${worst.toFixed(2)} m, ${inside} frames inside, fastest ${jump.toFixed(1)} m/s`)
      assert.ok(inside < 40, report.at(-1))
      assert.ok(jump < 34, report.at(-1))
    }
  }
  if (process.env.LIFE_REPORT) console.log(report.join('\n'))
})

test('life: calm groups stay near home, move about and rest', () => {
  for (const id of SPECIES) {
    const seeds = Array.from({ length: 4 }, (_, i) => ({ x: (i % 2) * 2.4, z: (i >> 1) * 2.4 }))
    const scene = field(id, seeds)
    const deeds = new Set()
    let walked = 0
    const dt = 1 / 20
    for (let time = 0; time < 600; time += dt) {
      live(scene, carAt(900, 900, 0), dt, time, id)
      for (const a of scene.animals) {
        deeds.add(a.act ?? a.deed)
        if (a.act) {
          a.actTime += dt
          if (a.actTime > 3) a.clock = 0
        }
        walked += a.speed * dt
        assert.ok(Math.hypot(a.x - a.homeX, a.z - a.homeZ) < a.radius + 1.5, `${id} strayed`)
      }
    }
    assert.ok(deeds.size >= 4, `${id} ${[...deeds]}`)
    assert.ok(walked > 4, `${id} walked ${walked}`)
  }
})

test('life: swimming capybaras float with the head out of the water', () => {
  const scene = field('capybara', [{ x: 0, z: 0, pose: 'swim' }, { x: 2, z: 1, pose: 'swim' }], 1)
  for (let time = 0; time < 30; time += 1 / 30) live(scene, carAt(900, 900, 0), 1 / 30, time, 'capybara')
  for (const a of scene.animals) {
    assert.ok(a.afloat)
    assert.ok(Math.abs(a.y - (1 - FLOAT * a.scale)) < 0.05, `${a.y}`)
    assert.ok(a.wet > 0.9)
  }
})

test('life: the population names known species and finds room on open ground', () => {
  const footing = new Footing(flat(), new Fence())
  const random = dice(41)
  let crowns = 0
  for (const band of POPULATION) {
    assert.ok(SPECIES.includes(band.id))
    assert.ok(TRAITS[band.id].habits.stand.length)
    if (band.poses.includes('swim')) continue
    const seeds = settle(band, footing, random)
    assert.equal(seeds.length, band.poses.length, `${band.id} ${band.x},${band.z}`)
    crowns += seeds.filter((seed) => seed.crown).length
  }
  assert.equal(crowns, 1)
})
