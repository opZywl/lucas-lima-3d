import { readFileSync } from 'node:fs'
import { Quaternion, Vector3 } from 'three/webgpu'
import { createIsland } from './fisica.island.ts'
import { assets, openStudio } from './dragoes.raster.mjs'
import { Events } from '../src/core/events.ts'
import { raise, stamp } from '../src/lair/bulk.ts'
import { openCrate } from '../src/sanctuary/crate.ts'
import { Field } from '../src/wings/beasts/field.ts'
import { Realm } from '../src/wings/beasts/realm.ts'

export const layout = JSON.parse(readFileSync(new URL('../shared/layout.json', import.meta.url)))
export const wrap = (a) => a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI))
export const seededDice = (seed) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}

export async function openWorld({ tier = 'high', ground } = {}) {
  const island = ground ?? (await createIsland({ regions: [], solids: false })).ground
  const events = new Events()
  const car = { position: new Vector3(), quaternion: new Quaternion(), velocity: new Vector3(), forward: new Vector3(0, 0, -1), speed: 0, airborne: false, afloat: false }
  const climate = { weights: {}, biome: 'lucas', night: 0, wind: new Vector3(), wet: 0 }
  const studio = await openStudio({ tier, ctx: { events, car, climate, ground: island } })
  const sounds = []
  const mist = Object.fromEntries(['puff', 'drop', 'ring', 'crown', 'burst', 'spark', 'dust', 'ash', 'soot'].map((name) => [name, () => {}]))
  const field = await Field.open(assets, island)
  const { meta } = await openCrate(await assets.binary('lair/far.bin'), { x: 0, y: 0, z: 0 })
  raise(meta)
  stamp(field, meta)
  const realm = new Realm(studio.ctx, studio.stage, mist, field, layout.roads)
  const natal = JSON.parse(readFileSync(new URL('../public/assets/biomes/natal.json', import.meta.url)))
  realm.joined = { regions: { data: new Map([['natal', natal]]) }, physics: null, rig: { kick() {}, heed: ({ x, y, z }) => Object.assign(brow, { x, y, z, left: 0.3 }) }, audio: { play: (name, options) => sounds.push([name, options]) }, ui: { settings: { reduced: false } } }
  return { studio, realm, field, events, car, climate, ground: island, sounds }
}

const back = new Vector3()
const brow = { x: 0, y: 0, z: 0, left: 0, up: 0 }
export function follow(camera, car, dt, away = 7.7, high = 2.75) {
  const pace = Math.min(52, Math.hypot(car.velocity.x, car.velocity.z))
  camera.fov = 49 + pace * 0.26
  camera.updateProjectionMatrix()
  away += pace * 0.02
  back.copy(car.position).addScaledVector(car.forward, -away)
  back.y += high
  if (dt) camera.position.lerp(back, 1 - Math.exp(-6 * dt))
  else camera.position.copy(back)
  if (!dt) brow.up = brow.left = 0
  brow.left -= dt
  const dx = brow.x - camera.position.x
  const dz = brow.z - camera.position.z
  const flat = Math.max(1, Math.hypot(dx, dz))
  const ahead = brow.left > 0 && car.forward.x * dx + car.forward.z * dz > flat * 0.7
  brow.up += ((ahead ? Math.min(0.2, Math.max(0, (brow.y - camera.position.y) / flat - 0.12)) : 0) - brow.up) * (1 - Math.exp(-2.4 * dt))
  camera.lookAt(car.position.x + car.forward.x * pace * 0.05, car.position.y + 1.3 + brow.up * away, car.position.z + car.forward.z * pace * 0.05)
  camera.updateMatrixWorld()
}

export class Driver {
  constructor(car, points, { speed = 16, back = false, afloat = false, level = 0.62 } = {}) {
    this.car = car
    this.points = back ? [...points].reverse() : points
    this.at = 0
    this.speed = speed
    this.now = 0
    this.level = level
    this.sums = [0]
    for (let i = 1; i < this.points.length; i++) this.sums.push(this.sums[i - 1] + Math.hypot(this.points[i][0] - this.points[i - 1][0], this.points[i][2] - this.points[i - 1][2]))
    this.length = this.sums[this.sums.length - 1]
    this.index = 0
    car.afloat = afloat
    this.step(0)
  }

  step(dt) {
    const { car, points, sums } = this
    this.now += Math.min(9 * dt, Math.max(-16 * dt, this.speed - this.now))
    this.at = Math.min(this.length - 0.01, this.at + this.now * dt)
    while (this.index < points.length - 2 && sums[this.index + 1] < this.at) this.index++
    const a = points[this.index]
    const b = points[this.index + 1]
    const k = (this.at - sums[this.index]) / (sums[this.index + 1] - sums[this.index] || 1)
    const x = a[0] + (b[0] - a[0]) * k
    const y = a[1] + (b[1] - a[1]) * k + this.level
    const z = a[2] + (b[2] - a[2]) * k
    const yaw = Math.atan2(a[0] - b[0], a[2] - b[2])
    this.yaw = dt ? wrap(this.yaw + wrap(yaw - this.yaw) * (1 - Math.exp(-7 * dt))) : yaw
    if (dt) car.velocity.set((x - car.position.x) / dt, (y - car.position.y) / dt, (z - car.position.z) / dt)
    car.position.set(x, y, z)
    car.forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))
    car.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), this.yaw)
    car.speed = this.now
    return this.at < this.length - 1
  }
}
