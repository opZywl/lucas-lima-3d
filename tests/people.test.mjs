import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { AWAKE, Brain, dice, Route } from '../src/people/brain.ts'

const root = fileURLToPath(new URL('../public/assets/people/', import.meta.url))
const meta = JSON.parse(fs.readFileSync(path.join(root, 'clips.json'), 'utf8'))
const POSES = ['idle', 'talk', 'listen', 'phone', 'call', 'photo', 'wave', 'cheer', 'clap', 'sit', 'sitGround', 'lie', 'dance']

const rigOf = (id) => {
  const set = id === 'man' || id === 'boy' ? 'm' : 'f'
  const clips = new Map()
  let row = 0
  for (const c of meta.clips.filter((entry) => entry.set === set)) {
    clips.set(c.name, { ...c, row, seconds: (c.loop ? c.frames : c.frames - 1) / c.fps, seat: 0.46, phase: 0 })
    row += c.frames
  }
  return { id, clips, height: 1.78 }
}
const RIGS = ['man', 'woman', 'boy', 'girl'].map(rigOf)

const ground = { height: () => 0, water: () => -Infinity }
const makeCar = () => ({ position: { x: 0, y: 0, z: 400 }, velocity: { x: 0, y: 0, z: 0 }, forward: { x: 0, y: 0, z: -1 } })
const distance = (car, p) => {
  const dx = p.x - car.position.x
  const dz = p.z - car.position.z
  const { x, z } = car.forward
  return Math.max(Math.abs(dx * -z + dz * x) - 0.95, Math.abs(dx * x + dz * z) - 2.2)
}

const town = (brain, seed, walkers = 40) => {
  const random = dice(seed)
  const loop = new Route([[-14, -7], [14, -7], [14, 7], [-14, 7]], true)
  const line = new Route([[-24, 3], [0, 0], [24, -3]], false)
  for (let i = 0; i < walkers; i++) {
    const rig = RIGS[i % 4]
    const actor = brain.add({ rig, scale: 1, child: i % 4 > 1, x: 0, z: 0, yaw: 0 })
    const last = brain.actors[i - 1]
    if (i % 4 > 1 && last?.route && !last.mate) brain.follow(actor, last, 1)
    else {
      const route = i % 3 ? loop : line
      brain.walk(actor, route, random() * route.total, random() < 0.5 ? 1 : -1, ['walk', 'stroll', 'brisk', 'run'][i % 4])
    }
  }
  POSES.forEach((pose, i) => {
    const actor = brain.add({ rig: RIGS[i % 2], scale: 1, child: false, x: 0, z: 0, yaw: 0 })
    brain.stay(actor, pose, [(i % 7) * 1.6 - 5, 0, i < 7 ? 1.4 : -1.4], random() * 6, pose === 'sit' ? 0.45 : -1)
  })
}

const finite = (brain) => {
  for (const p of brain.actors) for (const key of ['x', 'y', 'z', 'yaw', 'spin', 'speed', 'ta', 'tb', 'w', 'gaze', 'nod', 'lift']) assert.ok(Number.isFinite(p[key]), `${key} de ${p.id}: ${p[key]}`)
}

test('ninguem eh atropelado em nenhuma velocidade', () => {
  let jumps = 0
  let samples = 0
  for (const speed of [1.5, 4, 9, 18, 32, 55]) {
    for (let seed = 1; seed <= 6; seed++) {
      const car = makeCar()
      const brain = new Brain(ground, car, seed)
      town(brain, seed)
      const dt = seed % 2 ? 1 / 60 : 1 / 30
      const angle = seed * 0.9
      let travelled = -90
      for (let t = 0; t < 180 / speed + 4 && t < 60; t += dt) {
        const old = { x: car.position.x, z: car.position.z }
        travelled += speed * dt
        const sway = Math.sin(travelled * 0.09 + seed) * 5
        car.position.x = Math.cos(angle) * travelled - Math.sin(angle) * sway
        car.position.z = Math.sin(angle) * travelled + Math.cos(angle) * sway
        car.velocity.x = (car.position.x - old.x) / dt
        car.velocity.z = (car.position.z - old.z) / dt
        if (t === 0) car.velocity.x = car.velocity.z = 0
        else {
          const size = Math.hypot(car.velocity.x, car.velocity.z)
          car.forward.x = car.velocity.x / size
          car.forward.z = car.velocity.z / size
        }
        const before = brain.actors.map((p) => [p.x, p.z])
        brain.update(dt, 0, 0)
        for (const p of brain.actors) {
          assert.ok(distance(car, p) > -0.02, `atropelou ${p.id} a ${speed} m/s: ${distance(car, p)}`)
          samples++
          if (Math.hypot(p.x - before[p.id][0], p.z - before[p.id][1]) / dt > 11) jumps++
        }
      }
      finite(brain)
    }
  }
  assert.ok(jumps / samples < 0.0004, `empurroes bruscos demais: ${jumps} em ${samples}`)
})

test('carro parado chama atencao e buzina assusta', () => {
  const car = makeCar()
  const brain = new Brain(ground, car, 3)
  town(brain, 3)
  car.position.z = 5.5
  const seen = new Set()
  for (let t = 0; t < 40; t += 1 / 60) {
    brain.update(1 / 60, 0, 0)
    for (const p of brain.actors) if (p.mode === 'act') seen.add(p.b?.name ?? p.a.name)
  }
  assert.ok(seen.has('wave') || seen.has('photo'), [...seen].join())
  brain.honk()
  let startled = 0
  for (let t = 0; t < 1; t += 1 / 60) {
    brain.update(1 / 60, 0, 0)
    startled = Math.max(startled, brain.actors.filter((p) => p.a.name === 'startle' || p.b?.name === 'startle').length)
  }
  assert.ok(startled >= 3, `${startled} assustados`)
  finite(brain)
})

test('quem esta longe da camera nao eh simulado', () => {
  const brain = new Brain(ground, makeCar(), 5)
  town(brain, 5)
  const before = brain.actors.map((p) => [p.x, p.z, p.ta])
  for (let i = 0; i < 60; i++) brain.update(1 / 60, AWAKE + 60, 0)
  brain.actors.forEach((p, i) => assert.deepEqual([p.x, p.z, p.ta], before[i]))
})

test('corpo publicado acompanha a pessoa desde o inicio e para quando ela dorme', () => {
  const brain = new Brain(ground, makeCar(), 3)
  town(brain, 3)
  const match = (when) => brain.actors.forEach((p) => assert.deepEqual([p.body.x, p.body.y, p.body.z], [p.x, p.y, p.z], `${when}: pessoa ${p.id}`))
  match('antes do primeiro quadro')
  for (let i = 0; i < 30; i++) brain.update(1 / 60, AWAKE + 60, 0)
  match('dormindo longe')
  for (let i = 0; i < 240; i++) brain.update(1 / 60, 0, 0)
  match('acordada')
  assert.ok(brain.bodies.some((body) => Math.hypot(body.vx, body.vz) > 0.5))
  brain.update(1 / 60, AWAKE + 60, 0)
  match('dormiu de novo')
  brain.bodies.forEach((body) => assert.equal(Math.hypot(body.vx, body.vz), 0))
})

test('caminhantes ficam no caminho e nao se atravessam', () => {
  const brain = new Brain(ground, makeCar(), 9)
  town(brain, 9)
  let close = 0
  let pairs = 0
  for (let i = 0; i < 60 * 90; i++) {
    brain.update(1 / 60, 0, 0)
    if (i % 30 || i < 600) continue
    for (const p of brain.actors) {
      if (p.route) {
        p.route.sample(p.s)
        assert.ok(Math.hypot(p.x - p.route.px, p.z - p.route.pz) < 3.2, `saiu do caminho ${Math.hypot(p.x - p.route.px, p.z - p.route.pz)}`)
      }
      for (const q of brain.actors) {
        if (q.id <= p.id) continue
        pairs++
        if (Math.hypot(p.x - q.x, p.z - q.z) < 0.26) close++
      }
    }
  }
  assert.ok(close / pairs < 0.0006, `${close} de ${pairs}`)
  finite(brain)
})

test('ninguem foge para dentro da agua', () => {
  const lake = { height: () => 0, water: (x) => (x > 1.2 ? 0.8 : -Infinity) }
  const car = makeCar()
  const brain = new Brain(lake, car, 2)
  for (let i = 0; i < 8; i++) brain.stay(brain.add({ rig: RIGS[i % 2], scale: 1, child: false, x: 0, z: 0, yaw: 0 }), 'idle', [0.4 + (i % 2) * 0.3, 0, i * 3], 1)
  car.position.z = -60
  car.forward.z = 1
  for (let t = 0; t < 12; t += 1 / 60) {
    car.velocity.z = 14
    car.position.z += 14 / 60
    brain.update(1 / 60, 0, 10)
    for (const p of brain.actors) {
      assert.ok(p.x < 1.6, `entrou na agua em x=${p.x}`)
      assert.ok(distance(car, p) > -0.02)
    }
  }
})

const pass = (brain, car, speed, from, to, check) => {
  car.position.z = from
  car.forward.z = Math.sign(to - from)
  for (let i = 0; i < 60; i++) brain.update(1 / 60, 0, 0)
  for (let t = 0; t < Math.abs(to - from) / speed; t += 1 / 60) {
    car.velocity.z = speed * car.forward.z
    car.position.z += car.velocity.z / 60
    brain.update(1 / 60, 0, 0)
    for (const p of brain.actors) {
      assert.ok(distance(car, p) > -0.02, `atropelou ${p.id}: ${distance(car, p)}`)
      check(p)
    }
  }
}

test('num beco ninguem atravessa a parede para fugir', () => {
  for (const speed of [4, 9, 16]) {
    const car = makeCar()
    const blocks = [-2.6, 2.6].map((x) => ({ at: [x, 1.5, 0], half: [0.4, 1.5, 34], quat: [0, 0, 0, 1] }))
    const brain = new Brain(ground, car, 4, blocks)
    const alley = new Route([[0, -30], [0, 30]], false)
    for (let i = 0; i < 12; i++) {
      const actor = brain.add({ rig: RIGS[i % 4], scale: 1, child: i % 4 > 1, x: 0, z: 0, yaw: 0 })
      if (i % 4 === 3) brain.follow(actor, brain.actors[i - 1], i % 8 > 3 ? 1 : -1)
      else brain.walk(actor, alley, 4 + i * 4.3, i % 2 ? 1 : -1, 'walk')
    }
    for (let i = 0; i < 1200; i++) {
      brain.update(1 / 60, 0, 0)
      for (const p of brain.actors) assert.ok(Math.abs(p.x) < 2.2, `parede em ${p.x}`)
    }
    pass(brain, car, speed, -60, 60, (p) => assert.ok(Math.abs(p.x) < 2.24, `atravessou a parede: ${p.x}`))
    finite(brain)
  }
})

test('ninguem pula de um barranco nem quebra com pose desconhecida', () => {
  const cliff = { height: (x) => (x > 1.4 ? -5 : 0), water: () => -Infinity }
  const car = makeCar()
  const brain = new Brain(cliff, car, 6)
  for (let i = 0; i < 8; i++) brain.stay(brain.add({ rig: RIGS[i % 2], scale: 1, child: false, x: 0, z: 0, yaw: 0 }), i % 2 ? 'idle' : 'pose que nao existe', [0.5 + (i % 3) * 0.25, 0, i * 3 - 10], 2)
  pass(brain, car, 12, -60, 60, (p) => assert.ok(p.x < 1.45 && p.y > -0.1, `caiu em x=${p.x}`))
  const bench = brain.add({ rig: RIGS[0], scale: 1, child: false, x: 0, z: 0, yaw: 0 })
  brain.stay(bench, 'sit', [-20, 7, 4], 0, 7.45)
  assert.ok(Math.abs(bench.seat - 0.45) < 1e-6)
  finite(brain)
})
