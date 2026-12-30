import assert from 'node:assert/strict'
import test from 'node:test'
import { createTown } from '../dev/gente.town.mjs'
import { PEAK } from '../src/hunt/peak/plan.ts'
import { ACTS } from '../src/people/acting/index.ts'

const DT = 1 / 30
const span = Math.hypot
const VILLAGE = 100

const open = async (seed = 7) => {
  const town = await createTown({ capacity: 68, seed })
  const { brink } = town.mind
  const fear = { home: false, flying: false, heard: 1e3, roarX: PEAK.x, roarZ: PEAK.z, x: PEAK.x, y: 120, z: PEAK.z, over() { return this.flying } }
  town.mind.dread = fear
  town.put(40, -335, -1.35)
  town.step(DT, { x: 98, z: -315, toX: 1, toZ: 0, sees: () => false })
  const eye = { x: 98, z: -315, toX: 1, toZ: 0, sees: () => true }
  const run = (seconds, each = null) => {
    for (let i = 0; i < seconds / DT; i++) {
      fear.heard += DT
      town.step(DT, eye)
      if (each?.(i * DT) === true) return i * DT
    }
    return seconds
  }
  const folk = (part) => town.homes.list.filter((home) => home.part && (!part || home.part === part)).map(({ person }) => person)
  return { ...town, town, brink, fear, run, folk }
}
const far = ({ actor }) => span(actor.x - PEAK.x, actor.z - PEAK.z)
const acted = (p) => p.script?.[p.line]?.act

test('border: villagers live at the fence, walk up to the line, look at the skull and hurry back', async () => {
  const { run, folk, brink } = await open()
  run(2)
  assert.ok(folk().every(Boolean), 'falta gente na linha')
  assert.equal(folk().length, 8)
  const seen = { back: 0, there: 0, stage: new Set(), jump: 0 }
  let near = Infinity
  const was = new Map()
  run(170, () => {
    seen.stage.add(brink.stage)
    for (const p of folk()) near = Math.min(near, far(p))
    for (const p of folk('omen')) {
      const now = p.mode === 'react' && p.actor.x > 104 ? 'there' : p.mode === 'run' && p.actor.x < 96 ? 'back' : null
      if (now && was.get(p) !== now) {
        was.set(p, now)
        seen[now]++
      }
    }
  })
  assert.ok(seen.there >= 4 && seen.back >= 3, JSON.stringify(seen))
  assert.ok(['home', 'dared', 'out', 'there', 'back'].every((stage) => seen.stage.has(stage)), [...seen.stage].join())
  assert.ok(near > 150, `perto demais ${near.toFixed(1)}`)
})

test('border: the dared child goes two steps past the gate, alone, and runs back to the clapping friends', async () => {
  const { run, folk, brink } = await open(11)
  run(1)
  const [child] = folk('child')
  assert.ok(child)
  let deepest = 0
  const took = run(90, () => {
    deepest = Math.max(deepest, child.actor.x)
    return brink.stage === 'back'
  })
  assert.ok(took < 60, `nao foi em ${took}`)
  assert.ok(deepest > 118.6 && deepest < 121, `foi ate ${deepest.toFixed(1)}`)
  const home = run(12, () => brink.stage === 'home')
  assert.ok(home < 6, `voltou em ${home}`)
  const clapped = new Set()
  run(4, () => folk('friend').forEach((p) => void clapped.add(p.mode)))
  assert.ok(clapped.has('react'))
})

test('border: he roars or flies over, all drop, then run to the village, huddle, and come back when it is quiet', async () => {
  for (const cause of ['roar', 'flight']) {
    const { run, folk, fear, brink } = await open(cause === 'roar' ? 7 : 5)
    run(15)
    if (cause === 'roar') fear.heard = 0
    else fear.flying = true
    run(0.6)
    assert.ok(brink.fled)
    assert.ok(folk().every((p) => acted(p) === ACTS.duck), 'alguem ficou em pe')
    run(1.4)
    assert.ok(folk().every(({ mode }) => mode === 'run'), folk().map(({ mode }) => mode).join())
    const gone = run(20, () => folk().every(({ actor }) => actor.x < VILLAGE))
    assert.ok(gone < 12, `${cause}: fugiram em ${gone}`)
    run(8)
    assert.ok(folk().every(({ actor }) => actor.x < 90))
    fear.flying = false
    const calm = run(40, () => !brink.fled)
    assert.ok(calm < 16, `calma em ${calm}`)
    const back = run(80, () => folk('tale').every(({ actor }) => actor.x > 110))
    assert.ok(back < 60, `voltaram em ${back}`)
  }
})

test('border: he roars over the village itself, nobody runs towards him, they cower at the fence', async () => {
  const { run, folk, fear, brink } = await open(13)
  run(6)
  Object.assign(fear, { heard: 0, roarX: 10, roarZ: -330 })
  run(0.8)
  assert.ok(brink.fled)
  const { length } = folk().filter((p) => acted(p) === ACTS.duck)
  assert.ok(length >= 6, `${length} encolhidos`)
  run(1.2)
  assert.ok(folk('tale').every(({ actor }) => actor.x > 108))
})

test('border: he comes over the village on his way home, they drop, and run to the village once he is past the gate', async () => {
  const { run, folk, fear, brink } = await open(4)
  run(6)
  Object.assign(fear, { flying: true, x: 40, y: 150, z: -240 })
  run(0.7)
  assert.ok(folk().every((p) => acted(p) === ACTS.duck), 'alguem ficou em pe')
  run(1.5, () => void (fear.x += 25 * DT))
  assert.ok(folk().every(({ mode }) => mode !== 'run'), 'correu na direcao dele')
  run(3.5, () => void (fear.x += 25 * DT))
  assert.ok(brink.fled && fear.x > 124)
  assert.ok(folk().filter(({ mode, actor }) => mode === 'run' || actor.x < VILLAGE).length >= 7, folk().map(({ mode }) => mode).join())
})

test('border: his eyes light up, they gasp and point; the child waits', async () => {
  const { run, folk, fear, brink } = await open(3)
  run(4)
  fear.home = true
  const [, pointer, shy] = folk('tale')
  const from = { away: far(shy) }
  let shown = Infinity
  let back = 0
  let nearest = Infinity
  run(4, (t) => {
    if (acted(pointer) === ACTS.behold) shown = Math.min(shown, t)
    back = Math.max(back, far(shy) - from.away)
    nearest = Math.min(nearest, far(shy) - from.away)
  })
  assert.ok(shown < 1.2, `apontou em ${shown}`)
  assert.ok(back > 1 && back < 2.2 && nearest > -0.2, `recuou ${back.toFixed(2)}`)
  assert.equal(brink.stage === 'out', false)
  run(1)
  assert.ok(folk('tale').every(({ mode }) => mode === 'react'))
  const home = run(30, () => shy.mode === 'spot' && Math.abs(far(shy) - from.away) < 0.4)
  assert.ok(home < 25, `voltou ao lugar em ${home}`)
})

test('border: a car that parks and drives by the mountain never draws anybody past the gate', async () => {
  const { town, car, people } = await open(9)
  const stops = [[126, -314, -1.4], [150, -312, -1.4], [112, -314.5, -1.4], [186, -277, 0.4], [104, -317, 1.7]]
  let near = Infinity
  let there = 0
  for (const [x, z, yaw] of stops) {
    town.put(x, z, yaw)
    const eye = { x, z, toX: car.forward.x, toZ: car.forward.z, sees: () => false }
    for (let i = 0; i < 45 * 30; i++) {
      town.step(DT, eye)
      for (const p of people) {
        if (p.mode === 'off') continue
        there++
        near = Math.min(near, far(p))
      }
    }
  }
  assert.ok(there > 0)
  assert.ok(near > 149, `perto demais ${near.toFixed(1)}`)
})
