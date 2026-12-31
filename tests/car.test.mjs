import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { Beat } from '../src/car/beat.ts'
import { BONES, CORNERS, LAMPS, ZONE, boneOf } from '../src/car/bones.ts'
import { Chassis } from '../src/car/chassis.ts'
import { Dents } from '../src/car/dents.ts'
import { DirtMeter } from '../src/car/dirt.ts'
import { Driver } from '../src/car/driver.ts'
import { fitTo, seat } from '../src/car/fit.ts'
import { LOADS, Load } from '../src/car/load.ts'
import { readModel, stock } from '../src/car/model.ts'
import { COLOURS } from '../src/car/palette.ts'
import { makePieces, posePiece } from '../src/car/pieces.ts'
import { Rig } from '../src/car/rig.ts'
import { Running } from '../src/car/running.ts'
import { Spring, turnOf } from '../src/car/springs.ts'
import { Stow } from '../src/car/stow.ts'
import { Sway } from '../src/car/sway.ts'
import { Wipers } from '../src/car/wipers.ts'

const file = new URL('../public/assets/car/toy.glb', import.meta.url)
const bytes = fs.readFileSync(file)
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
const model = readModel(scene)
const triangles = (geometry) => geometry.index.count / 3
const weight = ({ bare, glass, loads }) => (bare + Math.max(...[...loads.values()].map((load) => load.length))) / 3 + triangles(glass)

const SEATS = [[-0.82, -1.3], [0.82, -1.3], [-0.82, 1.3], [0.82, 1.3]]
const makeCar = (radius = 0.42) => ({
  position: new THREE.Vector3(0, 0, 0),
  quaternion: new THREE.Quaternion(),
  velocity: new THREE.Vector3(),
  forward: new THREE.Vector3(0, 0, -1),
  speed: 0, steer: 0, throttle: 0, brake: 0, reverse: false, rpm: 0.12, gear: 1, load: 0, airborne: false, boost: false, submerged: 0, lights: false,
  wheels: SEATS.map(([x, z]) => ({ center: new THREE.Vector3(x, radius, z), contactPoint: new THREE.Vector3(x, 0, z), steer: 0, spin: 0, compression: 0.3, contact: true, surface: 'asphalt', slip: 0 }))
})

const makeToy = (car, numbers = { radius: 0.42, base: 2.6, track: 1.64 }) => {
  const rig = new Rig()
  const beat = new Beat(car, fitTo(numbers))
  const parts = { chassis: new Chassis(), running: new Running(), sway: new Sway(), driver: new Driver(), stow: new Stow(), load: new Load('lucas') }
  const wind = new THREE.Vector3(1.5, 0, 0.4)
  let time = 0
  return {
    rig,
    beat,
    ...parts,
    step(dt = 1 / 60) {
      time += dt
      beat.begin(dt, time, wind)
      parts.chassis.step(rig, beat)
      parts.running.step(rig, beat)
      parts.sway.step(rig, beat, 0)
      parts.driver.step(rig, beat)
      parts.load.step(dt)
      parts.stow.step(rig, beat, parts.chassis.roof, parts.load.shown, parts.load.sizes, parts.sway)
    }
  }
}

const placeOf = (rig, bone, at = [0, 0, 0]) => new THREE.Vector3(...at).applyMatrix4(rig.read(boneOf(bone), new THREE.Matrix4()))

test('the model fits the budget', () => {
  assert.ok(bytes.length < 900 * 1024, `${bytes.length} bytes`)
  assert.ok(weight(model.near) <= 40000, `near ${weight(model.near)}`)
  assert.ok(weight(model.far) <= 6000, `far ${weight(model.far)}`)
})

test('every ink, bone and lamp of the model is known', () => {
  for (const ink of model.inks) assert.ok(COLOURS[ink], ink)
  for (const level of [model.near, model.far])
    for (const geometry of [level.body, level.glass]) {
      const { mark, skinIndex, skinWeight, position, normal } = geometry.attributes
      for (let i = 0; i < position.count; i++) {
        const base = i * 4
        assert.ok(mark.array[base] < model.inks.length && mark.array[base + 2] < LAMPS.length && mark.array[base + 3] <= ZONE.cloth)
        assert.ok(skinIndex.array[base] < BONES.length && skinIndex.array[base + 1] < BONES.length)
        assert.equal(skinWeight.array[base] + skinWeight.array[base + 1], 255)
      }
      for (const { array } of [position, normal]) for (let i = 0; i < array.length; i++) if (!Number.isFinite(array[i])) assert.fail('number')
      assert.ok(geometry.index.array.every((i) => i < position.count))
    }
})

test('it is a stubby car of about 3.9 by 2.1 metres with cargo for each region', () => {
  const box = new THREE.Box3()
  const { position, skinIndex, mark } = model.near.body.attributes
  const point = new THREE.Vector3()
  const loose = new Set([...CORNERS.flatMap((corner) => [`wheel_${corner}`, `coil_${corner}`]), 'axle_f', 'axle_r', 'steering', 'sleeve_l', 'sleeve_r', 'forearm_l', 'forearm_r', 'hand_l', 'hand_r', 'whip_0', 'whip_1', 'whip_2', 'whip_3', 'whip_4', 'flag_0', 'flag_1', 'flag_2', 'flag_3'].map(boneOf))
  for (let i = 0; i < position.count; i++) if (!loose.has(skinIndex.array[i * 4]) && mark.array[i * 4 + 3] < ZONE.load) box.expandByPoint(point.fromBufferAttribute(position, i))
  const size = box.getSize(new THREE.Vector3())
  assert.ok(size.z > 3.7 && size.z < 4.2, `long ${size.z}`)
  assert.ok(size.x > 1.95 && size.x < 2.4, `wide ${size.x}`)
  assert.ok(box.max.y > 2.05 && box.max.y < 2.4, `tall ${box.max.y}`)
  assert.deepEqual([...model.near.loads.keys()], LOADS)
})

test('one draw carries the body and the cargo of the region', () => {
  for (const level of [model.near, model.far]) {
    const { index, drawRange, attributes } = level.body
    const own = index.array.slice(0, level.bare)
    for (const id of [...LOADS, null]) {
      stock(level, id)
      const load = id ? level.loads.get(id) : []
      assert.equal(drawRange.count, level.bare + load.length)
      assert.ok(drawRange.count <= index.count && index.count % 2 === 0)
      assert.deepEqual(index.array.slice(0, level.bare), own)
      const zones = new Set([...index.array.slice(level.bare, drawRange.count)].map((v) => attributes.mark.array[v * 4 + 3]))
      for (const zone of zones) assert.ok(zone === ZONE.load || zone === ZONE.cloth)
      if (id !== 'mistico') assert.equal(zones.size > 0, id !== null)
    }
  }
})

test('the tyres touch the ground whatever the numbers of the physics are', () => {
  for (const radius of [0.36, 0.42, 0.5, 0.54, 0.58]) {
    const fit = fitTo({ radius, base: 2.6, track: 1.64 })
    const out = { y: 0, press: 0 }
    seat(radius + fit.lift, fit, out)
    assert.ok(Math.abs(out.y - fit.radius) < 1e-9 && out.press === 0)
    const car = makeCar(radius)
    const toy = makeToy(car, { radius, base: 2.6, track: 1.64 })
    for (let i = 0; i < 240; i++) toy.step()
    const wheel = toy.rig.read(boneOf('wheel_fl'), new THREE.Matrix4())
    const bottom = new THREE.Box3().setFromPoints(Array.from({ length: 720 }, (_, k) => new THREE.Vector3(0, Math.cos(k / 114.6) * 0.54, Math.sin(k / 114.6) * 0.54).applyMatrix4(wheel))).min.y
    assert.ok(Math.abs(bottom) < 0.012, `radius ${radius}: ${bottom}`)
  }
})

test('springs settle, also after a long frame', () => {
  for (const [hertz, damping] of [[1.55, 0.055], [6.8, 0.2], [2.2, 0.3]]) {
    const spring = new Spring(hertz, damping)
    spring.speed = 5
    for (let i = 0; i < 400; i++) {
      spring.step(1, i % 7 ? 1 / 60 : 0.1)
      assert.ok(Math.abs(spring.value) < 4)
    }
    assert.ok(Math.abs(spring.value - 1) < 0.02)
  }
  assert.ok(Math.abs(turnOf(Math.PI * 5) ) - Math.PI < 1e-9)
})

test('nothing breaks in a minute of wild driving', () => {
  const car = makeCar()
  const toy = makeToy(car)
  const dice = (() => {
    let seed = 7
    return () => (seed = (seed * 16807) % 2147483647) / 2147483647
  })()
  let lowest = 1
  let highest = 1
  const matrix = new THREE.Matrix4()
  for (let i = 0; i < 3600; i++) {
    if (i % 20 === 0) {
      car.velocity.x += (dice() - 0.5) * 30
      car.velocity.z += (dice() - 0.5) * 30
      car.velocity.y = (dice() - 0.5) * 24
      car.velocity.clampLength(0, 45)
      car.airborne = dice() > 0.6
      car.steer = dice() * 2 - 1
      car.brake = dice()
      car.throttle = dice()
      car.damage = dice()
      car.quaternion.setFromEuler(new THREE.Euler(dice() * 6, dice() * 6, dice() * 6))
      if (dice() > 0.8) toy.driver.heed(dice() * 6)
      if (dice() > 0.8) toy.load.wanted = LOADS[Math.floor(dice() * 4)]
    }
    car.speed = car.velocity.length()
    for (const [k, wheel] of car.wheels.entries()) {
      wheel.contact = !car.airborne
      wheel.spin += dice()
      wheel.steer = k < 2 ? car.steer * 0.5 : 0
      wheel.center.set(SEATS[k][0], 0.42 - (car.airborne ? 0.6 : dice() * 0.1), SEATS[k][1]).applyQuaternion(car.quaternion).add(car.position)
    }
    toy.step(i % 50 ? 1 / 60 : 0.05)
    for (let k = 0; k < toy.rig.next.length; k++) if (!Number.isFinite(toy.rig.next[k]) || Math.abs(toy.rig.next[k]) > 12) assert.fail(`bone ${BONES[k >> 4]} at step ${i}: ${toy.rig.next[k]}`)
    const tall = toy.rig.read(boneOf('body'), matrix).elements[5]
    lowest = Math.min(lowest, tall)
    highest = Math.max(highest, tall)
  }
  assert.ok(lowest < 0.92 && highest > 1.05, `the body squashes and stretches: ${lowest} ${highest}`)
  assert.ok(lowest > 0.6 && highest < 1.4)
})

test('the driver holds the wheel and throws the arms up in the air', () => {
  const car = makeCar()
  const toy = makeToy(car)
  for (let i = 0; i < 120; i++) toy.step()
  const grip = (side) => placeOf(toy.rig, 'steering', [side * 0.13, 0.1, 0.03])
  for (const [name, side] of [['hand_l', -1], ['hand_r', 1]]) assert.ok(placeOf(toy.rig, name).distanceTo(grip(side)) < 0.03, name)
  const before = placeOf(toy.rig, 'hand_l').y
  car.airborne = true
  for (let i = 0; i < 60; i++) toy.step()
  assert.ok(placeOf(toy.rig, 'hand_l').y > before + 0.25)
  car.airborne = false
  for (let i = 0; i < 120; i++) toy.step()
  assert.ok(Math.abs(placeOf(toy.rig, 'hand_l').y - before) < 0.05)
})

test('a landing flattens the tyres and presses the body, then all is calm again', () => {
  const car = makeCar()
  const toy = makeToy(car)
  car.airborne = true
  for (const wheel of car.wheels) wheel.contact = false
  car.velocity.y = -12
  for (let i = 0; i < 60; i++) toy.step()
  car.airborne = false
  for (const wheel of car.wheels) wheel.contact = true
  let flat = 0
  let low = 1
  const matrix = new THREE.Matrix4()
  for (let i = 0; i < 20; i++) {
    car.velocity.y *= 0.6
    toy.step()
    flat = Math.max(flat, toy.running.flat[0])
    low = Math.min(low, toy.rig.read(boneOf('body'), matrix).elements[5])
  }
  assert.ok(flat > 0.12, `flat ${flat}`)
  assert.ok(low < 0.9, `body ${low}`)
  car.velocity.y = 0
  for (let i = 0; i < 300; i++) toy.step()
  assert.ok(Math.abs(toy.rig.read(boneOf('body'), matrix).elements[5] - 1) < 0.02)
})

test('cargo shrinks away, changes and pops in past its size', () => {
  const load = new Load('lucas')
  load.wanted = 'praia'
  let most = 0
  let landed = 0
  let changed = 0
  for (let i = 0; i < 180; i++) {
    load.step(1 / 60)
    if (load.shown === 'praia' && !changed) changed = i
    if (load.shown === 'praia') most = Math.max(most, ...load.sizes)
    if (load.landed) landed++
  }
  assert.ok(changed > 5 && changed < 20)
  assert.ok(most > 1.08 && most < 1.4, `overshoot ${most}`)
  assert.ok(landed >= 1 && load.sizes.every((size) => Math.abs(size - 1) < 0.01) && load.full)
  load.still = true
  load.wanted = 'serra'
  load.step(1 / 60)
  assert.equal(load.shown, 'serra')
  assert.deepEqual(load.sizes, [1, 1, 1, 1])
})

test('dirt comes from the ground and water washes it off', () => {
  const dirt = new DirtMeter()
  const on = (surface) => SEATS.map(() => ({ contact: true, surface, slip: 0.2 }))
  for (let i = 0; i < 600; i++) dirt.step(1 / 60, on('mud'), 12, 0, 0, 0)
  assert.ok(dirt.mud > 0.3 && dirt.mud < 0.4 && dirt.sand === 0 && dirt.snow === 0)
  for (let i = 0; i < 240; i++) dirt.step(1 / 60, on('asphalt'), 5, 0.4, 0, 0)
  assert.ok(dirt.mud < 0.02 && dirt.damp > 0.9)
  for (let i = 0; i < 600; i++) dirt.step(1 / 60, on('snow'), 12, 0, 1, 0)
  assert.ok(dirt.snow > 0.35 && dirt.snow < 0.5)
  for (let i = 0; i < 60 * 90; i++) dirt.step(1 / 60, on('asphalt'), 12, 0, 0, 0)
  assert.ok(dirt.snow < 0.05)
  for (let i = 0; i < 60 * 60; i++) dirt.step(1 / 60, on('grass'), 12, 0, 0, 0)
  assert.ok(dirt.mud > 0.08 && dirt.mud < 0.2, `a meadow only specks the wheels, got ${dirt.mud}`)
  for (let i = 0; i < 60 * 40; i++) dirt.step(1 / 60, on('asphalt'), 12, 0, 0, 1)
  assert.ok(dirt.mud < 0.02, 'rain washes the car')
})

test('wipers sweep when asked and rest flat', () => {
  const wipers = new Wipers()
  for (let i = 0; i < 60; i++) wipers.step(1 / 60, 0)
  assert.equal(wipers.angle, 0)
  wipers.sweep(2)
  let peaks = 0
  let before = 0
  let rising = false
  for (let i = 0; i < 240; i++) {
    wipers.step(1 / 60, 0)
    if (rising && wipers.angle < before && before > 0.95) peaks++
    rising = wipers.angle > before
    before = wipers.angle
  }
  assert.equal(peaks, 2)
  assert.equal(wipers.angle, 0)
})

test('dents push the metal in and healing restores every number', () => {
  const geometry = model.near.body.clone()
  const { array } = geometry.attributes.position
  const first = array.slice()
  const dents = new Dents(geometry)
  dents.hit(new THREE.Vector3(-0.9, 1, -1.6), 0.8)
  dents.hit(new THREE.Vector3(3, 4, 5), 0.4)
  let most = 0
  for (let i = 0; i < array.length; i++) most = Math.max(most, Math.abs(array[i] - first[i]))
  assert.ok(most > 0.05 && most < 0.3, `depth ${most}`)
  assert.equal(dents.count, 2)
  assert.ok(dents.heal() && !dents.heal())
  assert.deepEqual(array, first)
})

test('the pieces of a wreck start where the car has them', () => {
  const car = makeCar()
  const toy = makeToy(car)
  for (let i = 0; i < 60; i++) toy.step()
  const pieces = makePieces(model, new THREE.MeshBasicMaterial())
  assert.deepEqual(pieces.map(({ name }) => name).sort(), ['bumper', 'door_l', 'door_r', 'hood', 'roof', 'spare', 'wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'])
  const world = new THREE.Matrix4().makeTranslation(10, 2, 5)
  for (const piece of pieces) {
    posePiece(piece, toy.rig, world)
    assert.ok(piece.half.length() > 0.2 && piece.half.length() < 2)
    assert.ok(piece.mesh.position.distanceTo(new THREE.Vector3(10, 3, 5)) < 2.4, piece.name)
  }
  const at = (name) => pieces.find((piece) => piece.name === name).mesh.position
  assert.ok(at('door_l').x < 9.4 && at('door_r').x > 10.6 && at('hood').z < 4 && at('spare').z > 6.5 && at('roof').y > 3.8)
})
