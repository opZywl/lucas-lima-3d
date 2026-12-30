import assert from 'node:assert/strict'
import { Session } from 'node:inspector/promises'
import test from 'node:test'
import { createTown, flatland } from '../dev/gente.town.mjs'
import { ACTS, Performer } from '../src/people/acting/index.ts'
import { dice } from '../src/people/mind/dice.ts'
import { follow } from '../src/people/mind/errands.ts'
import { SCRIPTS } from '../src/people/mind/scripts.ts'
import { steer } from '../src/people/mind/moving.ts'
import { begin, resume } from '../src/people/mind/stays.ts'
import { leap } from '../src/people/mind/stunts.ts'
import { HALF_LENGTH, HALF_WIDTH } from '../src/people/mind/threat.ts'

const DT = 1 / 60
const spot = (x, z, pose = 'idle', yaw = 0, more = {}) => ({ at: [x, 0, z], yaw, pose, biome: 'lucas', ...more })
const inside = ({ position: p, forward: f }, { x, z }) => {
  const dx = x - p.x
  const dz = z - p.z
  return Math.abs(dx * -f.z + dz * f.x) < HALF_WIDTH && Math.abs(dx * f.x + dz * f.z) < HALF_LENGTH
}

const MOVING = new Set(['walk', 'follow', 'back', 'run'])
const watcher = () => {
  const anchors = new Map()
  return {
    longest: 0,
    look(people, dt) {
      for (const p of people) {
        const { x, z } = p.actor
        const at = anchors.get(p)
        if (!MOVING.has(p.mode) || p.speed < 0.35 || !at || Math.hypot(x - at.x, z - at.z) > 1.3) anchors.set(p, { x, z, time: 0 })
        else this.longest = Math.max(this.longest, (at.time += dt))
      }
    }
  }
}

const ambush = async ({ speed, offset, yaw = 0, pose = 'idle', child = false, seed = 7, seconds = 4 }) => {
  const plan = child ? { walks: [], spots: [], games: [{ kind: 'catch', at: [0, 0], biome: 'lucas', players: [[0, 0], [30, 30]], young: true }] } : { walks: [], spots: [spot(0, 0, pose, yaw)] }
  const town = await createTown({ ground: flatland(), plan, x: 0, z: 0, seed })
  const [person] = town.people
  for (let i = 0; i < 30; i++) town.step(DT)
  town.put(offset, speed * 2 + 3)
  const seen = { leapt: false, flew: false, under: 0, turns: 0 }
  for (let i = 0; i < seconds * 60; i++) {
    town.drive(speed, DT)
    town.step(DT)
    if (person.mode === 'leap') seen.leapt = true
    if (person.mode === 'fly') seen.flew = true
    if (person.mode !== 'fly' && inside(town.car, person.actor)) seen.under++
  }
  return { ...seen, person, town }
}

test('quem esta na frente do carro salta a tempo ate 20 m/s', async () => {
  for (const speed of [4, 7, 11, 16, 20]) {
    for (const offset of [-1, -0.5, 0, 0.4, 0.9]) {
      const { leapt, flew, under } = await ambush({ speed, offset, seed: 3 + speed })
      assert.ok(leapt, `nao saltou a ${speed} m/s, ${offset} m do centro`)
      assert.ok(!flew, `foi atingido a ${speed} m/s, ${offset} m do centro`)
      assert.equal(under, 0, `ficou embaixo do carro a ${speed} m/s, ${offset} m`)
    }
  }
})

test('ate quem olha o telefone escapa na velocidade normal', async () => {
  for (const speed of [5, 7, 9]) {
    const { flew, under } = await ambush({ speed, offset: 0.2, pose: 'phone' })
    assert.ok(!flew && under === 0, `${speed}`)
  }
})

test('crianca nunca voa, nem com o carro a 30 m/s', async () => {
  for (const speed of [8, 18, 30]) {
    for (const offset of [-0.6, 0, 0.6]) {
      const { flew } = await ambush({ speed, offset, child: true })
      assert.ok(!flew, `${speed} ${offset}`)
    }
  }
})

test('carro devagar so faz a pessoa dar licenca', async () => {
  const { flew, under } = await ambush({ speed: 2, offset: 0, seconds: 8 })
  assert.ok(!flew)
  assert.equal(under, 0)
})

const surprise = async (seed = 7, height) => {
  const town = await createTown({ ground: flatland(height), plan: { walks: [], spots: [spot(0, 0, 'idle', 0.4)] }, x: 40, z: 0, seed })
  for (let i = 0; i < 30; i++) town.step(DT)
  town.mind.news.boom({ x: 1.4, z: 0.4 }, 4)
  return town
}

test('tombo inteiro: voa, cai sentado, ve estrelas, levanta e volta para o lugar', async () => {
  for (let seed = 1; seed < 9; seed++) {
    const town = await surprise(seed)
    const [person] = town.people
    const order = []
    let top = 0
    let far = 0
    let last = null
    for (let i = 0; i < 60 * 22; i++) {
      town.step(DT)
      const { act } = person.actor
      if (act !== last) order.push(act)
      last = act
      top = Math.max(top, person.actor.y)
      far = Math.max(far, Math.hypot(person.actor.x, person.actor.z))
      assert.ok(person.actor.y > -0.02, `afundou ${person.actor.y}`)
    }
    const at = [ACTS.flail, ACTS.plop, ACTS.daze, ACTS.shake, ACTS.rise].map((act) => order.indexOf(act))
    assert.ok(at.every((v, i) => v >= 0 && (!i || v > at[i - 1])), `${at}`)
    assert.ok(top > 0.9 && top < 5, `altura ${top}`)
    assert.ok(far > 1.5 && far < 14, `distancia ${far}`)
    assert.equal(person.mode, 'spot')
    assert.ok(Math.hypot(person.actor.x, person.actor.z) < 0.3)
    assert.equal(person.actor.flip, 0)
    assert.equal(person.actor.roll, 0)
  }
})

test('o tombo termina sempre de pe para cima', async () => {
  for (let seed = 20; seed < 40; seed++) {
    const town = await surprise(seed)
    const [person] = town.people
    let flew = false
    for (let i = 0; i < 240; i++) {
      const before = person.mode
      const { flip, roll } = person.actor
      town.step(DT)
      flew ||= person.mode === 'fly'
      if (before !== 'fly' || person.mode === 'fly') continue
      const rest = (a) => Math.abs(a - Math.PI * 2 * Math.round(a / (Math.PI * 2)))
      assert.ok(rest(flip) < 0.45 && rest(roll) < 0.45, `pousou torto ${flip} ${roll}`)
    }
    assert.ok(flew)
  }
})

test('quem cai em cima de uma caixa pula para o chao e volta para o lugar', async () => {
  const crate = { shape: 'box', at: [6, 0.6, 0], half: [0.7, 0.6, 0.7] }
  for (const walks of [[], [{ path: [[0, -12], [0, 12]], loop: false, count: 1, biome: 'lucas' }]]) {
    const spots = walks.length ? [] : [spot(0, 0)]
    const town = await createTown({ ground: flatland(), plan: { walks, spots }, solids: [crate], capacity: 1, x: 0, z: 40 })
    const [person] = town.people
    for (let i = 0; i < 30; i++) town.step(DT)
    person.actor.x = 6
    person.actor.z = 0.2
    person.actor.y = person.base = 1.2
    resume(town.mind, person)
    let [hopped, inside, apart] = [false, 0, 0]
    for (let i = 0; i < 60 * 20; i++) {
      const { x, y, z } = person.actor
      town.step(DT)
      hopped ||= person.mode === 'fly'
      if (person.mode !== 'fly' && town.solids.hit(person.actor.x, person.base, person.actor.z, 0.02)) inside++
      apart = Math.max(apart, Math.hypot(person.actor.x - x, person.actor.y - y, person.actor.z - z))
    }
    assert.ok(hopped, 'nao pulou')
    assert.equal(inside, 0, 'ficou dentro da caixa')
    assert.ok(apart < 0.14, `andou ${apart} m em um quadro`)
    assert.ok(person.base < 0.05, `ficou no alto, ${person.base}`)
    assert.ok(Math.abs(person.actor.x) < 1.6, `nao voltou, ${person.actor.x}`)
  }
})

test('pulo comprido demora mais no ar, e quem foi barrado no meio nao aparece do outro lado', async () => {
  const wall = { shape: 'box', surface: 'wood', at: [3.2, 1, 0], quat: [0, 0, 0, 1], half: [0.2, 1, 6] }
  for (const [far, blocked] of [[1.4, false], [5.5, false], [5.5, true]]) {
    const town = await createTown({ ground: flatland(), plan: { walks: [], spots: [spot(0, 0)] }, x: 40, z: 40 })
    const [person] = town.people
    const { actor } = person
    for (let i = 0; i < 30; i++) town.step(DT)
    const slabs = blocked ? town.solids.heap([wall]) : []
    const from = { x: actor.x, z: actor.z }
    leap(town.mind, person, 1, 0, far, 0.3)
    person.far = far
    let [most, air, x] = [0, 0, actor.x]
    for (; person.mode === 'leap' && air < 3; air += DT) {
      if (blocked && air > 0.5 && slabs.length) town.solids.lift(slabs.splice(0))
      town.step(DT)
      most = Math.max(most, Math.abs(actor.x - x) / DT)
      x = actor.x
    }
    const gone = Math.hypot(actor.x - from.x, actor.z - from.z)
    assert.ok(most < 14, `${far} m a ${most.toFixed(0)} m/s`)
    if (blocked) assert.ok(gone < far, `barrado e mesmo assim andou ${gone.toFixed(1)} m`)
    else assert.ok(Math.abs(gone - far) < 0.4, `${far} m virou ${gone.toFixed(1)} m`)
    assert.ok(far < 2 ? air < 0.7 : air > 0.7 && air < 1, `${far} m em ${air.toFixed(2)} s`)
  }
})

test('quem cai do palco volta para cima logo, sem ficar subindo e descendo', async () => {
  const stage = { shape: 'box', surface: 'wood', at: [0, 0.375, 0], quat: [0, 0, 0, 1], half: [2.5, 0.375, 2.5] }
  const riser = { shape: 'box', surface: 'wood', at: [0, 1.1, -1.6], quat: [0, 0, 0, 1], half: [2.5, 0.375, 0.9] }
  for (const [name, blocks, high, z] of [['palco', [stage], 0.75, 0], ['arquibancada', [stage, riser], 1.475, -1.5]]) {
    const town = await createTown({ ground: flatland(), plan: { walks: [], spots: [{ ...spot(0, z), at: [0, high, z] }] }, solids: blocks, x: 40, z: 40 })
    const [person] = town.people
    const { actor } = person
    for (let i = 0; i < 30; i++) town.step(DT)
    assert.ok(Math.abs(person.base - high) < 0.05, `${name}: comecou a ${person.base.toFixed(2)} m`)
    actor.x = 1
    actor.z = 4.6
    person.base = actor.y = 0
    resume(town.mind, person)
    let [hops, time, mode] = [0, 0, person.mode]
    for (; time < 12 && person.mode !== 'spot'; time += DT) {
      town.step(DT)
      person.shown = true
      if (person.mode === 'fly' && mode !== 'fly') hops++
      mode = person.mode
    }
    assert.equal(person.mode, 'spot', `${name}: em doze segundos ainda nao voltou`)
    assert.ok(Math.abs(person.base - high) < 0.05, `${name}: parou a ${person.base.toFixed(2)} m`)
    assert.ok(hops <= 2, `${name}: ${hops} pulos`)
  }
})

test('a buzina faz quase todos em volta reagirem em um segundo', async () => {
  const spots = Array.from({ length: 14 }, (_, i) => spot(Math.sin(i) * (5 + (i % 5) * 2), Math.cos(i) * (5 + (i % 5) * 2), ['idle', 'phone', 'talk'][i % 3], i))
  const town = await createTown({ ground: flatland(), plan: { walks: [], spots }, x: 0, z: 0 })
  for (let i = 0; i < 60; i++) town.step(DT)
  town.mind.news.horn()
  const reacted = new Set()
  for (let i = 0; i < 60; i++) {
    town.step(DT)
    for (const p of town.people) if (p.mode === 'react' || p.actor.over) reacted.add(p.id)
  }
  assert.ok(reacted.size >= 10, `${reacted.size} de 14`)
})

test('carro destruido junta gente em volta, sem encostar no fogo', async () => {
  const spots = Array.from({ length: 12 }, (_, i) => spot(Math.sin(i * 0.52) * 15, Math.cos(i * 0.52) * 15, 'idle', i))
  const town = await createTown({ ground: flatland(), plan: { walks: [], spots }, x: 0, z: 0 })
  for (let i = 0; i < 30; i++) town.step(DT)
  town.mind.news.wreck({ x: 0, z: 0 })
  for (let i = 0; i < 60 * 6; i++) town.step(DT)
  const gaps = town.people.map((p) => Math.hypot(p.actor.x, p.actor.z)).sort((a, b) => a - b)
  assert.ok(gaps[4] < 8, `so ${gaps.filter((g) => g < 8).length} vieram ver`)
  assert.ok(gaps[0] > 3, `chegou perto demais: ${gaps[0]}`)
  town.put(400, 0)
  for (let i = 0; i < 60 * 30; i++) town.step(DT)
  assert.ok(town.people.every((p) => p.mode === 'spot'), 'todos voltam para o que faziam')
})

test('quem passeia vence qualquer curva do caminho, ate a que volta sobre si mesma', async () => {
  const paths = [
    [[0, 0], [14, 0], [3, 1.4]],
    [[0, 0], [7, 0], [14, 0], [7, 0.1]],
    [[0, 0], [10, 0], [1, 4], [10, 8], [-2, 9]]
  ]
  for (const path of paths) {
    const town = await createTown({ ground: flatland(), plan: { walks: [{ path, loop: true, count: 3, biome: 'lucas' }], spots: [] }, x: 60, z: 60 })
    const eye = watcher()
    const reached = new Set()
    for (let i = 0; i < 30 * 120; i++) {
      town.step(1 / 30)
      eye.look(town.people, 1 / 30)
      for (const { actor } of town.people) for (const [k, [x, z]] of path.entries()) if (Math.hypot(actor.x - x, actor.z - z) < 2.4) reached.add(k)
    }
    assert.ok(eye.longest < 5, `girou no mesmo lugar por ${eye.longest.toFixed(1)} s`)
    assert.equal(reached.size, path.length, 'nao passou por todos os cantos')
  }
})

test('quem corre para a roda contorna parede e carro parado em vez de correr no lugar', async () => {
  const wall = { shape: 'box', at: [0, 1, -8], half: [7, 1, 0.3] }
  const spots = Array.from({ length: 10 }, (_, i) => spot(-6 + (i % 5) * 3, i > 4 ? -13 : -11))
  const town = await createTown({ ground: flatland(), plan: { walks: [], spots }, solids: [wall], x: 0, z: 3 })
  for (let i = 0; i < 30; i++) town.step(DT)
  town.mind.shows.hear('party', 'start', { x: 0, y: 0, z: 12 })
  const called = town.people.filter((p) => p.mode === 'run')
  assert.ok(called.length >= 8, `so ${called.length} foram chamados`)
  const eye = watcher()
  const came = new Set()
  for (let i = 0; i < 60 * 16; i++) {
    town.step(DT)
    eye.look(town.people, DT)
    for (const p of called) {
      if (Math.hypot(p.actor.x, p.actor.z - 12) < 6.6) came.add(p)
      assert.ok(!inside(town.car, p.actor), 'entrou no carro')
    }
  }
  assert.ok(came.size >= called.length - 1, `chegaram ${came.size} de ${called.length}`)
  assert.ok(eye.longest < 2.6, `correu no mesmo lugar por ${eye.longest.toFixed(1)} s`)
})

test('quem corre de frente para uma parede escorre por ela ate a ponta, sem tremer de um lado para o outro', async () => {
  const wall = { shape: 'box', at: [0, 1, -3], half: [3, 1, 0.3] }
  const { mind, people, step } = await createTown({ ground: flatland(), plan: { walks: [], spots: [spot(0, 0)] }, solids: [wall], x: 0, z: 40 })
  const [person] = people
  for (let i = 0; i < 60; i++) step(DT)
  for (const side of [1, -1]) {
    for (let from = -1.3; from < 1.4; from += 0.26) {
      begin(mind, person)
      Object.assign(person.actor, { x: from, y: 0, z: 0, yaw: 0 })
      Object.assign(person, { side, base: 0, speed: 2.9 })
      let time = 0
      for (; time < 6 && person.actor.z > -3.4; time += DT) {
        mind.time += DT
        steer(mind, person, from * 2.4, -30, 2.9, DT, 3.4, true)
      }
      assert.ok(time < 4, `saindo de ${from.toFixed(2)} pelo lado ${side} ainda estava em ${person.actor.x.toFixed(2)}, ${person.actor.z.toFixed(2)}`)
    }
  }
})

test('quem fica para tras quando a turma sai vira para ela, e volta a olhar para a frente quando ela volta', async () => {
  const town = await createTown({ ground: flatland(), plan: { walks: [], spots: [spot(0, 0, 'wave'), spot(0.8, 0, 'wave'), spot(1.6, 0)] }, x: 0, z: 60 })
  for (let i = 0; i < 90; i++) town.step(DT)
  const [person, ...others] = town.people
  const off = (x, z) => Math.abs(Math.atan2(Math.sin(person.actor.yaw - Math.atan2(person.actor.x - x, person.actor.z - z)), Math.cos(person.actor.yaw - Math.atan2(person.actor.x - x, person.actor.z - z))))
  for (let i = 0; i < 60 * 4; i++) {
    for (const [n, other] of others.entries()) {
      other.mode = 'react'
      other.script = SCRIPTS.linger
      other.line = 0
      other.left = 9
      Object.assign(other.actor, { x: 11, z: 5 + n })
    }
    town.step(DT)
  }
  assert.equal(person.mode, 'spot')
  assert.ok(off(11, 5) < 0.8, `olhava ${off(11, 5).toFixed(2)} rad para o lado`)
  assert.ok(Math.hypot(person.peekX - 11, person.peekZ - 5) < 2)
  for (const other of others) resume(town.mind, other)
  for (let i = 0; i < 60 * 20; i++) town.step(DT)
  assert.ok(others.every((other) => other.mode === 'spot'))
  assert.ok(off(0, -20) < 0.2, 'nao voltou a olhar para a frente')
})

test('quem perde o lugar para o carro estacionado reclama do lado e volta quando ele sai', async () => {
  const town = await createTown({ ground: flatland(), plan: { walks: [], spots: [spot(0, 0)] }, x: 0, z: 30 })
  const [person] = town.people
  for (let i = 0; i < 60; i++) town.step(DT)
  town.put(0, 0)
  const seen = new Set()
  let under = 0
  for (let i = 0; i < 60 * 60; i++) {
    town.step(DT)
    if (i > 10 && inside(town.car, person.actor)) under++
    seen.add(person.script)
  }
  assert.equal(under, 0, 'ficou dentro do carro')
  assert.ok(seen.has(SCRIPTS.cross) && seen.has(SCRIPTS.linger), 'nao reclamou nem esperou')
  assert.ok(Math.hypot(person.actor.x, person.actor.z) < 4, 'foi embora')
  town.put(0, 40)
  for (let i = 0; i < 60 * 45; i++) town.step(DT)
  assert.equal(person.mode, 'spot')
  assert.ok(Math.hypot(person.actor.x, person.actor.z) < 0.3, 'nao voltou para o lugar')
})

test('quem esta colado na quina de um banco, com gente do lado, sai dali e volta para o lugar', async () => {
  const lean = 0.13
  const bench = { shape: 'box', at: [0, 0.25, 0], quat: [0, Math.sin(lean / 2), 0, Math.cos(lean / 2)], half: [0.3, 0.25, 0.5] }
  const spots = [spot(-0.65, -0.12), spot(0.35, -1.64), spot(0.16, -2.67), spot(0.35, 1.64)]
  const town = await createTown({ ground: flatland(), plan: { walks: [], spots }, solids: [bench], x: 0, z: 30 })
  const { solids, mind } = town
  for (let i = 0; i < 60; i++) town.step(DT)
  const person = town.people.find(({ home }) => home?.x < -0.5)
  let longest = 0
  for (let turn = 0; turn < 36; turn++) {
    const sin = Math.sin((turn * Math.PI) / 18)
    const cos = Math.cos((turn * Math.PI) / 18)
    let far = 0.3
    while (!solids.open(sin * far, 0, cos * far)) far += 0.002
    begin(mind, person)
    Object.assign(person.actor, { x: sin * far, y: 0, z: cos * far, yaw: turn })
    person.base = person.speed = 0
    person.actor.steps.reset()
    resume(mind, person)
    let time = 0
    for (; time < 12 && person.mode === 'back'; time += DT) town.step(DT)
    assert.ok(time < 12, `preso em ${person.actor.x.toFixed(2)}, ${person.actor.z.toFixed(2)}`)
    longest = Math.max(longest, time)
  }
  assert.ok(longest < 9, `levou ${longest.toFixed(1)} s`)
})

test('quem esta encostado no carro parado, com um poste em cada ponta, da a volta nele para ir para o lugar', async () => {
  const posts = [-1, 1].map((end) => ({ shape: 'cylinder', at: [-(HALF_WIDTH + 0.35), 1, end * (HALF_LENGTH - 0.25)], radius: 0.14, height: 2 }))
  const town = await createTown({ ground: flatland(), plan: { walks: [], spots: [spot(3.4, 0.4)] }, solids: posts, x: 0, z: 30 })
  const [person] = town.people
  const { mind } = town
  for (let i = 0; i < 30; i++) town.step(DT)
  town.put(0, 0)
  for (const gap of [0.1, 0.24, 0.3, 0.45]) {
    for (const along of [-0.6, -0.35, 0, 0.35, 0.6]) {
      begin(mind, person)
      Object.assign(person.actor, { x: -(HALF_WIDTH + gap), y: 0, z: along * HALF_LENGTH, yaw: -1.57 })
      person.base = person.speed = 0
      person.actor.steps.reset()
      resume(mind, person)
      const eye = watcher()
      let time = 0
      for (; time < 20 && person.mode !== 'spot'; time += DT) {
        town.step(DT)
        eye.look(town.people, DT)
      }
      const start = `saiu a ${gap} m do carro, ${along}`
      assert.ok(time < 20, `${start}: nao chegou`)
      assert.ok(eye.longest < 2.2, `${start}: andou ${eye.longest.toFixed(1)} s no mesmo lugar`)
    }
  }
})

test('quem fica espremido entre o carro parado e a parede nao congela no meio do pulo', async () => {
  const x = HALF_WIDTH + 0.1
  const wall = { shape: 'box', at: [x + 0.5, 1, 0], half: [0.2, 1, 4] }
  const town = await createTown({ ground: flatland(), plan: { walks: [], spots: [spot(x, 0)] }, solids: [wall], x: 0, z: 30 })
  const [person] = town.people
  for (let i = 0; i < 60; i++) town.step(DT)
  town.put(0, 0)
  let [longest, now, leaps] = [0, 0, 0]
  for (let i = 0; i < 60 * 20; i++) {
    const before = person.mode
    town.step(DT)
    now = person.mode === 'leap' ? now + DT : 0
    if (person.mode === 'leap' && before !== 'leap') leaps++
    longest = Math.max(longest, now)
  }
  assert.ok(longest < 1, `ficou ${longest.toFixed(1)} s no meio do pulo`)
  assert.ok(leaps > 0 && leaps < 6, `pulou ${leaps} vezes`)
})

test('jogo de bola e guerra de neve seguem sozinhos', async () => {
  const games = [
    { kind: 'kick', at: [0, 0], biome: 'lucas', players: [[-3, 0], [3, 0]], young: true },
    { kind: 'catch', at: [20, 0], biome: 'serra', players: [[0, -3], [2.6, 1.6], [-2.6, 1.6]] },
    { kind: 'snow', at: [-20, 0], biome: 'natal', players: [[-3, -2], [-3, 2], [3, 2], [3, -2]], young: true }
  ]
  const town = await createTown({ ground: flatland(), plan: { walks: [], spots: [], games }, x: 0, z: 30 })
  for (let i = 0; i < 60 * 60; i++) {
    town.step(DT)
    for (const game of town.mind.games) if (game.ball) assert.ok(Number.isFinite(game.ball.x + game.ball.y + game.ball.z) && game.ball.y < 8)
    for (const p of town.people) if (p.home) assert.ok(Math.hypot(p.actor.x - p.home.x, p.actor.z - p.home.z) < 22)
  }
  for (const game of town.mind.games) assert.ok((game.throws ?? game.hits) > 12, `${game.scene.game.kind} ${game.throws ?? game.hits}`)
})

test('a bola que cai atras do muro e buscada, a que cai onde ninguem chega e trocada', async () => {
  const box = (at, half) => ({ shape: 'box', at, half })
  const wall = [box([0, 1, -5], [5, 1, 0.2])]
  const cage = [box([0, 1, -8.6], [1.6, 1, 0.2]), box([0, 1, -5.4], [1.6, 1, 0.2]), box([-1.6, 1, -7], [0.2, 1, 1.8]), box([1.6, 1, -7], [0.2, 1, 1.8])]
  for (const [solids, limit, fetched] of [[wall, 16, true], [cage, 16, false]]) {
    const town = await createTown({ ground: flatland(), plan: { walks: [], spots: [], games: [{ kind: 'kick', at: [0, 0], biome: 'lucas', players: [[-3, 0], [3, 0]] }] }, solids, x: 0, z: 30 })
    const [game] = town.mind.games
    for (let i = 0; i < 60 * 3; i++) town.step(DT)
    game.phase = 'loose'
    Object.assign(game.ball, { x: 0.2, y: 0.15, z: -7 })
    let [seconds, close] = [0, 9]
    while (seconds < limit && !(game.phase === 'held' || game.phase === 'swing')) {
      town.step(DT)
      seconds += DT
      for (const { actor } of town.people) close = Math.min(close, Math.hypot(actor.x - 0.2, actor.z + 7))
    }
    assert.ok(seconds < limit, `o jogo nao voltou em ${limit} s`)
    assert.equal(close < 1, fetched, fetched ? 'ninguem foi buscar a bola' : 'alguem atravessou a grade')
  }
})

const restless = () => {
  const starts = new Map()
  const { play } = Performer.prototype
  Performer.prototype.play = function (act, ...more) {
    if (act !== this.act) starts.set(this, (starts.get(this) ?? 0) + 1)
    return play.call(this, act, ...more)
  }
  return {
    worst(people) {
      let most = 0
      for (const { actor } of people) most = Math.max(most, starts.get(actor) ?? 0)
      starts.clear()
      return most
    },
    stop: () => Object.assign(Performer.prototype, { play })
  }
}

test('a bola que para ao lado do pe e apanhada de uma vez, sem tremer entre correr e esperar', async (t) => {
  const eye = restless()
  t.after(eye.stop)
  for (const kind of ['kick', 'catch']) {
    const town = await createTown({ ground: flatland(), plan: { walks: [], spots: [], games: [{ kind, at: [0, 0], biome: 'lucas', players: [[-3, 0], [3, 0]] }] }, x: 0, z: 30 })
    const [game] = town.mind.games
    for (let i = 0; i < 60 * 3; i++) town.step(DT)
    for (let round = 0; round < 8; round++) {
      const { actor, base } = town.people[round % 2]
      game.phase = 'loose'
      Object.assign(game.ball, { x: actor.x + Math.sin(round) * 0.45, y: base + 0.15, z: actor.z + Math.cos(round) * 0.45 })
      eye.worst(town.people)
      const seen = new Set()
      for (let i = 0; i < 60 * 1.6; i++) {
        town.step(DT)
        seen.add(game.phase)
      }
      assert.ok(seen.has('pick') && !seen.has('fetch'), `${kind}: ${[...seen]}`)
      const begun = eye.worst(town.people)
      assert.ok(begun <= 4, `${kind}: ${begun} gestos seguidos`)
    }
  }
})

test('quem segue um adulto que quase para nao alterna entre andar e parar', async (t) => {
  const eye = restless()
  t.after(eye.stop)
  const path = [[-9, 0], [9, 0], [9, 9], [-9, 9]]
  const town = await createTown({ ground: flatland(), plan: { walks: [{ path, loop: true, count: 14, biome: 'lucas' }], spots: [] }, x: 30, z: 30 })
  for (let i = 0; i < 60 * 3; i++) town.step(DT)
  const pairs = town.people.filter((p) => p.mode === 'follow' && p.home.lead.person?.mode === 'walk')
  assert.ok(pairs.length > 0, 'nenhum par nasceu')
  for (const p of pairs) {
    const lead = p.home.lead.person
    eye.worst(town.people)
    for (let i = 0; i < 240; i++) {
      lead.speed = i % 2 ? 0.24 : 0.27
      follow(town.mind, p, DT)
    }
    const begun = eye.worst([p])
    assert.ok(begun <= 3, `${begun} trocas em 4 s`)
  }
})

test('a bola nunca pula de um lugar para outro', async () => {
  for (const kind of ['kick', 'catch', 'volley']) {
    const players = kind === 'volley' ? [[-3, -1.5], [-3, 1.5], [3, -1.5], [3, 1.5]] : [[-3, 0], [3, 0], [0, 3]]
    const town = await createTown({ ground: flatland(), plan: { walks: [], spots: [], games: [{ kind, at: [0, 0], across: [1, 0], biome: 'lucas', players }] }, x: 0, z: 30 })
    const [{ ball }] = town.mind.games
    const last = { ...ball }
    let most = 0
    for (let i = 0; i < 60 * 60; i++) {
      town.step(DT)
      if (last.y > -50 && ball.y > -50) most = Math.max(most, Math.hypot(ball.x - last.x, ball.y - last.y, ball.z - last.z))
      Object.assign(last, ball)
    }
    assert.ok(most > 0.05 && most < 0.36, `${kind}: ${most.toFixed(2)} m em um quadro`)
  }
})

const island = await createTown()
const PLACES = { lucas: [0, 62], natal: [0, -330], praia: [20, 310], serra: [-310, 14] }

test('cada lugar fica vivo em volta do carro, em um minuto de vida ninguem atravessa parede, entra na agua ou para na pista', (t) => {
  for (const [name, [x, z]] of Object.entries(PLACES)) {
    island.put(x, z)
    const road = new Map()
    let [blocked, wet, frames, longest] = [0, 0, 0, 0]
    for (let i = 0; i < 60 * 45; i++) {
      island.step(DT)
      for (const p of island.people) {
        if (p.mode === 'off') continue
        frames++
        const { actor } = p
        assert.ok(Number.isFinite(actor.x + actor.y + actor.z + actor.yaw), `${name} ${p.id}`)
        const free = p.mode !== 'spot' && p.mode !== 'perch' && p.mode !== 'swim'
        if (free && island.solids.hit(actor.x, p.base, actor.z, 0.05)) blocked++
        if (p.mode !== 'swim' && p.mode !== 'fly' && island.solids.wet(actor.x, actor.z) > 0.4 && island.solids.floor(actor.x, actor.z, p.base) < 0) wet++
        const still = Math.hypot(actor.vx, actor.vz) < 0.2
        const time = island.solids.paved(actor.x, actor.z) && still && free ? (road.get(p.id) ?? 0) + DT : 0
        road.set(p.id, time)
        longest = Math.max(longest, time)
      }
    }
    const gaps = island.people.filter((p) => p.mode !== 'off').map((p) => Math.hypot(p.actor.x - x, p.actor.z - z))
    const close = gaps.filter((gap) => gap < 90).length
    t.diagnostic(`${name}: ${close} pessoas a menos de 90 m, na parede ${((blocked / frames) * 100).toFixed(2)}% do tempo, mais tempo parado na pista ${longest.toFixed(1)} s`)
    assert.ok(close >= { lucas: 24, natal: 40, praia: 40, serra: 24 }[name], `${name} ${close}`)
    assert.ok(blocked / frames < 0.004, `${name} parede ${blocked / frames}`)
    assert.equal(wet, 0, name)
    assert.ok(longest < 5, `${name} parado na pista ${longest}`)
  }
})

test('na vida calma ninguem treme entre dois gestos', (t) => {
  const eye = restless()
  t.after(eye.stop)
  for (const [name, [x, z]] of Object.entries(PLACES)) {
    island.put(x, z)
    for (let i = 0; i < 60; i++) island.step(1 / 30)
    eye.worst(island.people)
    let worst = 0
    for (let second = 0; second < 40; second++) {
      for (let i = 0; i < 30; i++) island.step(1 / 30)
      worst = Math.max(worst, eye.worst(island.people))
    }
    t.diagnostic(`${name}: ate ${worst} gestos por segundo`)
    assert.ok(worst <= 4, `${name}: ${worst} gestos em um segundo`)
  }
})

test('a busca de caminho em fatias acha o mesmo caminho, cabe no quadro e larga quem foi embora', async (t) => {
  const town = await createTown({ capacity: 40, x: PLACES.natal[0], z: PLACES.natal[1] })
  const { mind, people } = town
  const { finder } = mind
  for (let i = 0; i < 30; i++) town.step(DT)
  const luck = dice(9)
  let [found, slices] = [0, 0]
  for (const { mode, base, actor: { x, z } } of people) {
    if (mode === 'off') continue
    const angle = luck() * 6.283
    const job = [x, base, z, x + Math.sin(angle) * 14, z + Math.cos(angle) * 14, 0.3, 1100]
    const whole = finder.find(...job)
    finder.begin(...job)
    while (finder.busy) {
      assert.ok(finder.search(140) <= 140)
      slices++
    }
    assert.deepEqual(finder.path, whole)
    if (whole) found++
  }
  assert.ok(found > 10, `so ${found} caminhos`)
  const [first, second] = people
  finder.heard(first, 0, 0, 5)
  assert.ok(finder.serves(first, 5.1) && !finder.serves(second, 5.1), 'a fila nao respeita a vez')
  assert.ok(finder.serves(second, 5.7), 'quem foi embora segura a fila')
  finder.leave(first)
  assert.ok(finder.serves(second, 5.1))
  const wall = { shape: 'box', at: [0, 1, 0], half: [9, 1, 0.3] }
  const crowd = await createTown({ ground: flatland(), plan: { walks: [], spots: Array.from({ length: 6 }, (_, i) => spot(i * 2 - 5, -4)) }, solids: [wall], x: 0, z: 40 })
  for (let i = 0; i < 30; i++) crowd.step(DT)
  const far = crowd.people.filter(({ mode }) => mode === 'spot')
  for (const [i, p] of far.entries()) {
    Object.assign(p.actor, { x: i * 2 - 5, z: 4 })
    p.actor.steps.reset()
    resume(crowd.mind, p)
  }
  const { search } = crowd.mind.finder
  let [spent, most, last] = [0, 0, 0]
  crowd.mind.finder.search = function (nodes) {
    const used = search.call(this, nodes)
    spent += used
    return used
  }
  for (let i = 0; i < 60 * 30; i++) {
    spent = 0
    crowd.step(DT)
    most = Math.max(most, spent)
    if (far.some((p) => p.leg < 0)) last = i * DT
  }
  t.diagnostic(`${found} caminhos em ${slices} fatias, seis de uma vez: ate ${most} casas por quadro, o ultimo esperou ${last.toFixed(2)} s`)
  assert.ok(most > 0 && most <= 200, `${most} casas em um quadro`)
  assert.ok(last < 2.5, `alguem esperou ${last.toFixed(1)} s pelo caminho`)
  for (const p of far) assert.ok(p.mode === 'spot' && p.actor.z < -3, `ficou em ${p.mode}`)
})

test('quem foi parar longe acha o caminho de volta para o lugar dele', async (t) => {
  const town = await createTown({ capacity: 60 })
  const { solids, homes, ground, mind, people } = town
  town.car.position.set(4000, 0, 4000)
  const luck = dice(3)
  const all = homes.list.filter((home) => !home.ride && !home.stay && !home.route && home.pose !== 'swim' && home.pose !== 'skate')
  let [arrived, inside, frames] = [0, 0, 0]
  for (let from = 0; from < all.length; from += people.length) {
    for (const home of homes.list) home.person = null
    for (const [i, p] of people.entries()) {
      p.home = all[from + i] ?? null
      p.mode = 'off'
      p.done = false
      if (!p.home) continue
      p.home.person = p
      p.actor.dress(p.home.look, p.home.seed)
      begin(mind, p)
      for (let n = 0; n < 60; n++) {
        const angle = luck() * 6.283
        const far = 4 + luck() * 8
        const x = p.home.x + Math.sin(angle) * far
        const z = p.home.z + Math.cos(angle) * far
        const floor = solids.floor(x, z, Math.max(ground.height(x, z), p.home.y - 0.4))
        if (!solids.roomy(x, floor, z, 0.3)) continue
        Object.assign(p.actor, { x, y: floor, z })
        p.base = floor
        break
      }
      p.actor.steps.reset()
      resume(mind, p)
    }
    for (let i = 0; i < 30 * 45; i++) {
      mind.update(1 / 30)
      for (const p of people) {
        if (!p.home || p.done) continue
        frames++
        if (p.mode === 'spot' || p.mode === 'play') p.done = true
        else if (p.mode === 'back' && solids.hit(p.actor.x, p.base, p.actor.z, 0.03)) inside++
      }
    }
    for (const p of people) if (p.done) arrived++
  }
  t.diagnostic(`${arrived} de ${all.length} chegam em ate 45 s, ${((inside / frames) * 100).toFixed(2)}% do tempo dentro de parede`)
  assert.ok(arrived / all.length > 0.96, `so ${arrived} de ${all.length} voltaram`)
  assert.ok(inside / frames < 0.002, `${inside} de ${frames} quadros dentro de parede`)
})

test('ninguem some nem aparece dentro da vista', (t) => {
  const { car, solids, people, ground } = island
  let [swaps, hidden, distant] = [0, 0, 0]
  for (const [x, z, dx, dz] of [[0, -330, 1, 0], [0, 58, 0.6, -0.8], [-300, 8, -1, 0]]) {
    island.put(x, z, Math.atan2(-dx, -dz))
    const view = { x: 0, y: 0, z: 0, toX: dx, toZ: dz, sees: (px, _y, pz) => gap(px, pz) < 100 }
    const gap = (px, pz) => Math.hypot(px - view.x, pz - view.z)
    const look = () => {
      view.x = car.position.x - dx * 7
      view.z = car.position.z - dz * 7
      view.y = ground.height(view.x, view.z) + 3
    }
    const open = (px, py, pz) => {
      const [ax, ay, az] = [px - view.x, py + 1.2 - view.y, pz - view.z]
      const flat = Math.hypot(ax, az)
      const steps = Math.ceil(flat / 0.1)
      return [-0.3, 0.3].every((side) => {
        for (let i = 20; i < steps; i++) if (solids.inside(view.x + ((ax - (az / flat) * side) * i) / steps, view.y + (ay * i) / steps, view.z + ((az + (ax / flat) * side) * i) / steps)) return false
        return true
      })
    }
    const before = people.map(() => ({ home: null, x: 0, y: 0, z: 0 }))
    look()
    for (let i = 0; i < 200; i++) island.step(DT, view)
    for (let i = 0; i < 60 * 25; i++) {
      car.position.x += 7 * dx * DT
      car.position.z += 7 * dz * DT
      look()
      for (const { id, home, actor } of people) Object.assign(before[id], { home, x: actor.x, y: actor.y, z: actor.z })
      island.step(DT, view)
      for (const { id, home, actor } of people) {
        const old = before[id]
        if (!old.home || home === old.home) continue
        swaps++
        const [was, now] = [gap(old.x, old.z), gap(actor.x, actor.z)]
        assert.ok(was > 100 || !open(old.x, old.y, old.z), `pessoa ${id} sumiu a vista de todos, a ${was.toFixed(1)} m`)
        if (now > 100) continue
        if (!open(actor.x, actor.y, actor.z)) {
          hidden++
          continue
        }
        distant++
        assert.ok(now > island.stream.horizon - 0.5, `pessoa ${id} apareceu a ${now.toFixed(1)} m`)
      }
    }
  }
  t.diagnostic(`${swaps} trocas de lugar, ${hidden} atras de paredes, ${distant} surgem aos poucos a mais de ${island.stream.horizon} m`)
  assert.ok(swaps > 10)
  assert.ok(island.stream.horizon >= 40)
})

test('sessenta pessoas quase nao pedem memoria por quadro', async (t) => {
  const session = new Session()
  session.connect()
  island.put(0, -330)
  for (let i = 0; i < 2400; i++) island.step(DT)
  await session.post('HeapProfiler.enable')
  await session.post('HeapProfiler.startSampling', { samplingInterval: 1024, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true })
  for (let i = 0; i < 900; i++) island.step(DT)
  const { profile } = await session.post('HeapProfiler.stopSampling')
  session.disconnect()
  const weigh = ({ selfSize, children }) => children.reduce((sum, child) => sum + weigh(child), selfSize)
  const each = weigh(profile.head) / 900 / 1024
  t.diagnostic(`${each.toFixed(1)} kB por quadro com todos posando em todos os quadros`)
  assert.ok(each < 40, `${each} kB`)
})
