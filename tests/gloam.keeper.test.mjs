import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three/webgpu'
import { beside, drive, forest, ground, host, park } from '../dev/mata.ninguem.mjs'

const { CAR, gapTo } = await import('../src/gloam/shun.ts')
const { TALKS, HURT } = await import('../src/gloam/keeper/lines.ts')
const { Lens } = await import('../src/gloam/keeper/lens.ts')
const DT = 1 / 60
const FAR = [232, -172, 1.57]

const feet = (all, was) => {
  const { gait } = all.keeper.person
  let worst = 0
  for (let i = 0; i < 2; i++) {
    if (was.ready && !gait.swinging(i) && !was.up[i]) worst = Math.max(worst, Math.hypot(gait.x[i] - was.x[i], gait.z[i] - was.z[i]))
    was.x[i] = gait.x[i]
    was.z[i] = gait.z[i]
    was.up[i] = gait.swinging(i)
  }
  was.ready = true
  return worst
}
const track = () => ({ x: [0, 0], z: [0, 0], up: [false, false], ready: false })

const cloth = (all) => {
  const { person, drape } = all.keeper
  const { at } = drape
  for (let o = 0; o < at.length; o += 3) {
    assert.ok(Number.isFinite(at[o] + at[o + 1] + at[o + 2]), 'cloth went to nowhere')
    assert.ok(Math.hypot(at[o] - person.x, at[o + 2] - person.z) < 1.9, `cloth ${Math.hypot(at[o] - person.x, at[o + 2] - person.z).toFixed(2)} m away in ${all.keeper.deed}`)
    assert.ok(at[o + 1] > ground(at[o], at[o + 2]) - 0.03, `cloth under the ground in ${all.keeper.deed}`)
  }
}

test('nobody walks his whole round with planted feet, clear of trunks and rocks', () => {
  for (const seed of [3, 17]) {
    const all = host(seed)
    const { keeper, car } = all
    const { person } = keeper
    const was = track()
    const seen = new Set()
    let slide = 0
    let room = 9
    let step = 0
    let [x, z] = [person.x, person.z]
    let rounds = 0
    let leg = -1
    for (let i = 0; i < 60 * 560 && rounds < 4; i++) {
      park(car, ...FAR)
      car.here = true
      keeper.step(DT, false)
      if (!i) {
        ;[x, z] = [person.x, person.z]
        continue
      }
      slide = Math.max(slide, feet(all, was))
      step = Math.max(step, Math.hypot(person.x - x, person.z - z))
      ;[x, z] = [person.x, person.z]
      room = Math.min(room, forest.wild.room(person.x, person.z))
      if (keeper.leg !== leg) {
        leg = keeper.leg
        rounds++
        seen.add(leg)
      }
    }
    assert.equal(seen.size, 3, `seed ${seed} only did legs ${[...seen]}`)
    assert.ok(slide < 0.03, `a planted boot slid ${slide.toFixed(3)} m`)
    assert.ok(step < 0.05, `he jumped ${step.toFixed(2)} m in one frame`)
    assert.ok(room > 0.3, `he brushed a trunk, ${room.toFixed(2)} m`)
    assert.ok(all.prints.length > 200, `${all.prints.length} footprints`)
    assert.equal(all.said.filter(Boolean).length, 0)
  }
})

test('stop beside him and nobody opens the cloak, bows, talks and vanishes again', () => {
  for (const turn of [0, 1.4, 3.1, -1.7]) {
    const all = host(5)
    const { keeper, car } = all
    const { person } = keeper
    for (let i = 0; i < 240; i++) {
      park(car, person.x + 45, person.z, 0)
      keeper.step(DT, false)
    }
    assert.equal(keeper.veil, 1)
    const spot = beside(all, 5, turn)
    const deeds = []
    const was = track()
    let slide = 0
    car.still = 0
    for (let i = 0; i < 60 * 24; i++) {
      all.clock += DT
      park(car, ...spot)
      keeper.step(DT, false)
      if (deeds.at(-1) !== keeper.deed) deeds.push(keeper.deed)
      slide = Math.max(slide, feet(all, was))
      if (keeper.deed === 'talk') assert.equal(keeper.veil, 0)
      if (i % 6 === 0 && keeper.deed !== 'walk') cloth(all)
      if (deeds.length > 5 && keeper.deed === 'walk') break
    }
    const story = deeds.slice(deeds.indexOf('notice'))
    assert.deepEqual(story, ['notice', 'open', 'bow', 'talk', 'close', 'walk'], `turn ${turn} ${deeds}`)
    assert.equal(keeper.veil, 1)
    assert.equal(all.met.length, 1)
    assert.ok(all.met[0] < 5, `met after ${all.met[0].toFixed(1)} s`)
    assert.deepEqual(all.said.filter(Boolean), [...TALKS[0]])
    assert.ok(all.heard.includes('cloakOpen') && all.heard.includes('cloakClose'))
    assert.ok(slide < 0.03, `a planted boot slid ${slide.toFixed(3)} m`)
  }
})

test('the camera comes close to nobody, and any pedal gives it back', () => {
  for (const turn of [0.5, -2.2]) {
    const all = host(5)
    const { keeper, car } = all
    const { person } = keeper
    for (let i = 0; i < 240; i++) {
      park(car, person.x + 45, person.z, 0)
      keeper.step(DT, false)
    }
    const [x, z, yaw] = beside(all, 5.4, turn)
    const camera = new PerspectiveCamera(49, 1.6, 0.1, 900)
    camera.position.set(x + Math.sin(yaw) * 7.7, ground(x, z) + 4, z + Math.cos(yaw) * 7.7)
    camera.lookAt(x, ground(x, z) + 1.9, z)
    const rig = { view: 'chase', still: false, glides: 0, eye: camera.position.clone(), target: new Vector3(x, ground(x, z) + 1.9, z), snap() {}, glide() { this.glides++ } }
    const input = { throttle: 0, brake: 0, steer: 0, lookX: 0, lookY: 0 }
    const lens = new Lens({ rig, input, physics: { clearance: () => 1 }, engine: { ctx: { camera, car: { position: new Vector3(x, ground(x, z) + 0.6, z) }, ground: { height: ground } } } })
    const was = camera.position.clone()
    const spot = new Vector3()
    let quick = 0
    let least = 9
    let widest = 0
    let top = 0
    car.still = 0
    for (let i = 0; i < 60 * 20 && !(keeper.deed === 'talk' && keeper.age > 6); i++) {
      park(car, x, z, yaw)
      keeper.step(DT, false)
      const on = lens.step(DT, keeper, car)
      assert.equal(rig.view, on ? 'free' : 'chase')
      quick = Math.max(quick, camera.position.distanceTo(was))
      was.copy(camera.position)
      if (keeper.deed !== 'talk') continue
      assert.ok(on)
      const low = spot.set(person.x, person.y, person.z).project(camera).y
      const high = spot.set(person.x, person.y + 1.86, person.z).project(camera).y
      least = Math.min(least, (high - low) / 2)
      top = Math.max(top, spot.set(person.x, person.y + 2.95, person.z).project(camera).y)
      widest = Math.max(widest, Math.abs(spot.x))
    }
    assert.equal(keeper.deed, 'talk')
    assert.ok(quick < 0.32, `the camera moved ${quick.toFixed(2)} m in one frame`)
    assert.ok(least > 0.38, `he only fills ${(least * 100).toFixed(0)}% of the picture`)
    assert.ok(top < 1 && widest < 0.4, `bubble up to ${top.toFixed(2)}, ${widest.toFixed(2)} aside`)
    input.throttle = 1
    let back = 0
    while (lens.step(DT, keeper, car) && back < 200) {
      back++
      input.throttle = 0
      assert.ok(camera.position.distanceTo(was) < 0.45, `${camera.position.distanceTo(was).toFixed(2)} m in one frame on the way back`)
      was.copy(camera.position)
      if (rig.view === 'chase') break
    }
    assert.ok(back < 100, `the way back took ${back} frames`)
    assert.deepEqual([rig.view, rig.glides, lens.on], ['chase', 1, false])
    assert.ok(camera.position.distanceTo(rig.eye) < 0.05)
    for (let i = 0; i < 90; i++) {
      keeper.step(DT, false)
      if (keeper.deed === 'talk') assert.equal(lens.step(DT, keeper, car), false)
    }
  }
})

test('no colour of the forest turns black on its way to the shader', () => {
  const folder = new URL('../src/gloam/', import.meta.url)
  for (const name of readdirSync(folder, { recursive: true })) {
    if (!name.endsWith('.ts')) continue
    assert.ok(!/vec[34]\(\s*new Color/.test(readFileSync(new URL(name.replaceAll('\\', '/'), folder), 'utf8')), `${name}: write color('#...'), vec3(new Color()) is always black`)
  }
})

test('the horn calls him, driving away makes him close the cloak', () => {
  const all = host(9)
  const { keeper, car } = all
  const { person } = keeper
  for (let i = 0; i < 120; i++) {
    park(car, person.x + 45, person.z, 0)
    keeper.step(DT, false)
  }
  const [x, z, yaw] = beside(all, 13, 0.5)
  for (let i = 0; i < 60; i++) {
    park(car, x, z, yaw)
    keeper.step(DT, false)
  }
  assert.equal(keeper.deed, 'walk')
  keeper.honk()
  for (let i = 0; i < 60 * 5 && keeper.deed !== 'talk'; i++) {
    park(car, x, z, yaw)
    keeper.step(DT, false)
  }
  assert.equal(keeper.deed, 'talk')
  for (let i = 0; i < 60 * 3; i++) {
    car.x += 9 * DT
    car.speed = 9
    car.still = 0
    keeper.step(DT, false)
  }
  assert.equal(keeper.deed, 'walk')
  assert.equal(all.said.at(-1), null)
  assert.equal(keeper.veil, 1)
})

test('a car that runs into him only finds the empty cloak', () => {
  for (const turn of [0, 0.9, 2.2, -2.6]) {
    const all = host(4)
    const { keeper, car } = all
    const { person } = keeper
    for (let i = 0; i < 200; i++) {
      park(car, person.x + 40, person.z, 0)
      keeper.step(DT, false)
    }
    const [x, z, yaw] = beside(all, 9, turn)
    park(car, x, z, yaw)
    const from = { x: person.x, z: person.z }
    let high = 0
    let gone = 0
    for (let i = 0; i < 60 * 12; i++) {
      const moving = keeper.deed !== 'fly' && keeper.deed !== 'land'
      if (moving && i < 120) {
        car.speed = 11
        car.still = 0
        car.x += car.fx * 11 * DT
        car.z += car.fz * 11 * DT
        car.y = ground(car.x, car.z) + 0.6
      } else {
        car.speed = 0
        car.still += DT
      }
      keeper.step(DT, false)
      if (keeper.gone) {
        gone++
        for (let o = 1; o < keeper.drape.at.length; o += 3) high = Math.max(high, keeper.drape.at[o] - person.y)
      } else if (keeper.deed === 'land') assert.ok(gapTo(car, person.x, person.z, CAR[0], CAR[1]) > 0.3, 'he came back inside the car')
      if (all.said.at(-1) === HURT) break
    }
    assert.ok(gone > 60, `turn ${turn} he was not hit`)
    assert.ok(high > 1.9 && high < 6, `the cloak flew ${high.toFixed(1)} m`)
    assert.ok(Math.hypot(person.x - from.x, person.z - from.z) > 1.5)
    assert.equal(all.said.at(-1), HURT)
  }
})

test('while the beasts run he stays unseen, then the lantern comes back', () => {
  const all = host(6)
  const { keeper, car } = all
  for (let i = 0; i < 300; i++) {
    park(car, ...FAR)
    keeper.step(DT, false)
  }
  assert.ok(keeper.glow > 0.95)
  for (let i = 0; i < 180; i++) keeper.step(DT, true)
  const steps = all.prints.length
  for (let i = 0; i < 600; i++) keeper.step(DT, true)
  assert.ok(keeper.glow < 0.01)
  assert.equal(all.prints.length, steps)
  assert.equal(keeper.met, false)
  for (let i = 0; i < 300; i++) {
    park(car, ...FAR)
    keeper.step(DT, false)
  }
  assert.equal(keeper.deed, 'walk')
  assert.ok(keeper.glow > 0.95 && all.prints.length > steps)
})

test('any driver, any seed: he is found, never stuck in the car and never lost', () => {
  for (const seed of [Math.floor(Math.random() * 1e6), Math.floor(Math.random() * 1e6), 11]) {
    const all = host(seed)
    const { keeper, car } = all
    const { person } = keeper
    let s = 24
    let dir = 1
    let rest = 0
    let deep = 0
    let least = Infinity
    for (let i = 0; i < 60 * 150; i++) {
      const near = Math.hypot(car.x - person.x, car.z - person.z)
      least = Math.min(least, near)
      if (rest <= 0 && near < 5.2 && !keeper.met && keeper.deed !== 'close' && i % 97 === 0) rest = 14
      rest -= DT
      const speed = rest > 0 ? 0 : 6 + 5 * Math.sin(i / 200 + seed)
      s += dir * speed * DT
      if (s > 226 || s < 14) dir = -dir
      drive(car, s, DT, dir)
      if (i % 700 === seed % 700) keeper.honk()
      keeper.step(DT, false)
      if (!keeper.gone && car.speed < 1) deep = Math.min(deep, gapTo(car, person.x, person.z, CAR[0], CAR[1]))
      assert.ok(Number.isFinite(person.x + person.z + person.lamp.y), `seed ${seed}`)
      assert.ok(forest.wild.room(person.x, person.z) > 0.12, `seed ${seed} he stands in a trunk`)
      assert.ok(Math.abs(forest.road.near(person.x, person.z).off) < 12 || person.z > -160, `seed ${seed} he is lost`)
    }
    assert.ok(deep > -0.35, `seed ${seed} he stood ${(-deep).toFixed(2)} m inside the parked car`)
    assert.ok(all.met.length > 0 || least < 14, `seed ${seed} never came closer than ${least.toFixed(0)} m`)
  }
})
