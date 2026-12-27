import { Driver, follow, layout, openWorld, seededDice, wrap } from './dragoes.world.mjs'
import { Trio } from '../src/wings/beasts/trio.ts'

const minutes = Number(process.argv[2] ?? 10)
const kit = await openWorld()
const { realm, car, studio, field, events } = kit
const trio = new Trio(realm, [])
const dice = seededDice(4242)
const seaRoute = [[-560, 0, 260], [-470, 0, 420], [-300, 0, 560], [-61, 0, 640], [40, 0, 600], [140, 0, 470], [40, 0, 440], [-120, 0, 560], [-330, 0, 440], [-520, 0, 200], [-640, 0, 40], [-560, 0, -120]]
const dense = []
for (let i = 1; i < seaRoute.length; i++) for (let k = 0; k < 40; k++) dense.push(seaRoute[i - 1].map((v, j) => v + ((seaRoute[i][j] - v) * k) / 40))
const plans = [
  ...Object.entries(layout.roads).map(([name, { points }]) => ({ name, points, speed: 12 + dice() * 14 })),
  { name: 'mar', points: dense, speed: 15, afloat: true, level: 0.5 }
]
const DT = 1 / 60
const worst = { jump: 0, push: 0, yaw: 0, pitch: 0, roll: 0, hits: 0, touch: Infinity, hide: 0 }
const where = { jump: '', push: '', yaw: '', touch: '', hits: new Map(), hide: '' }
const acts = {}
const turns = {}
const last = trio.riders.map(() => ['roam', 0])
const band = [0, 0]
const struck = (x, y, z) => {
  const { lanes } = realm
  const at = lanes.locate(x, z)
  const top = field.floor(x, z) + field.cover(x, z, 0.6)
  if (at >= 0 && y - lanes.y[at] < 16) {
    lanes.band(at, lanes.side(at, x, z), 0.5, band)
    const own = y - lanes.y[at]
    return own < Math.min(band[0], 60) - 0.6 && y < top + 0.3 ? true : own > band[1] + 0.5 && y < top + 0.3
  }
  return field.hits(x, y, z, 0.3, 0.3) && (top - field.floor(x, z) > 60 ? true : y < top + 0.3)
}
const tales = []
events.on('dragon', ({ kin, act }) => tales.push(act))
let seen = 0
let frames = 0
let cost = 0
let time = 0
const past = trio.riders.map(() => null)
const shot = (rider, name) => `${name}:${rider.act}/${rider.clock.toFixed(1)}s @${[...rider.body.flyer.spot].map((v) => v.toFixed(0))}`
let plan = 0
while (time < minutes * 60) {
  const { name, points, speed, afloat, level } = plans[plan++ % plans.length]
  const driver = new Driver(car, points, { speed, afloat, level })
  follow(studio.camera, car, 0)
  past.fill(null)
  studio.stage.sight.aim(studio.camera)
  trio.settle()
  let honk = 4
  let halt = 20
  while (driver.step(DT) && time < minutes * 60) {
    time += DT
    halt -= DT
    if (halt < 0) {
      halt = driver.speed ? 14 : 34
      driver.speed = driver.speed ? 0 : speed * (0.7 + dice() * 0.6)
    }
    honk -= DT
    if (honk < 0) {
      honk = 15 + dice() * 20
      events.emit('horn')
    }
    follow(studio.camera, car, DT)
    studio.stage.sight.aim(studio.camera)
    const before = performance.now()
    realm.update(DT, time)
    trio.update(DT, time)
    cost += performance.now() - before
    frames++
    trio.riders.forEach((rider, i) => {
      const { flyer } = rider.body
      acts[rider.act] = (acts[rider.act] ?? 0) + DT
      if (last[i][0] !== rider.act) {
        const key = `${last[i][0]}>${rider.act}`
        const row = (turns[key] ??= [0, 0])
        row[0]++
        row[1] += time - last[i][1]
        last[i] = [rider.act, time]
      }
      const now = [flyer.spot[0], flyer.spot[1], flyer.spot[2], flyer.yaw, flyer.pitch, flyer.velocity[0], flyer.velocity[1], flyer.velocity[2], flyer.roll]
      const old = past[i]
      past[i] = now
      if (now.some((v) => !Number.isFinite(v))) throw new Error(`NaN ${shot(rider, name)}`)
      if (!old || Math.hypot(now[0] - old[0], now[2] - old[2]) > 40) return
      const jump = Math.hypot(now[0] - old[0], now[1] - old[1], now[2] - old[2]) / DT
      const push = Math.hypot(now[5] - old[5], now[6] - old[6], now[7] - old[7]) / DT
      const yaw = Math.abs(wrap(now[3] - old[3])) / DT
      const pitch = Math.abs(wrap(now[4] - old[4])) / DT
      if (jump > worst.jump) [worst.jump, where.jump] = [jump, shot(rider, name)]
      if (push > worst.push && rider.act !== 'perch') [worst.push, where.push] = [push, shot(rider, name)]
      if (yaw > worst.yaw && !flyer.busy) [worst.yaw, where.yaw] = [yaw, shot(rider, name)]
      if (!flyer.busy) worst.pitch = Math.max(worst.pitch, pitch)
      const touch = Math.hypot(now[0] - car.position.x, now[1] - car.position.y, now[2] - car.position.z)
      if (touch < worst.touch) [worst.touch, where.touch] = [touch, shot(rider, name)]
      if (rider.act !== 'perch' && rider.act !== 'land' && rider.act !== 'leap' && !flyer.trusted && struck(now[0], now[1], now[2])) {
        worst.hits += DT
        const key = `${name} ${rider.act} ${Math.round(now[0] / 8) * 8},${Math.round(now[1] / 4) * 4},${Math.round(now[2] / 8) * 8}`
        where.hits.set(key, (where.hits.get(key) ?? 0) + 1)
      }
      const eye = studio.camera.position
      const dx = car.position.x - eye.x
      const dy = car.position.y + 0.6 - eye.y
      const dz = car.position.z - eye.z
      const t = Math.min(1, Math.max(0, ((now[0] - eye.x) * dx + (now[1] - eye.y) * dy + (now[2] - eye.z) * dz) / (dx * dx + dy * dy + dz * dz)))
      if (t > 0.02 && t < 0.98 && Math.hypot(now[0] - eye.x - dx * t, now[1] - eye.y - dy * t, now[2] - eye.z - dz * t) < 2.2) {
        worst.hide += DT
        where.hide = shot(rider, name)
      }
      if (touch < 90 && studio.stage.sight.sees(now[0], now[1], now[2], 2)) seen += DT
    })
  }
}
const round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(2) : v]))
console.log(round(worst))
console.log({ ...where, hits: [...where.hits].sort((a, b) => b[1] - a[1]).slice(0, 14).map((row) => row.join(' x')) })
console.log('passagens', Object.entries(turns).map(([key, [count, sum]]) => `${key} ${count}x ${(sum / count).toFixed(1)}s`).join(' | '))
console.log('tempo por ato', round(acts))
console.log('visto a menos de 90 m', (seen / time).toFixed(2), 'por segundo; contos', tales.reduce((sum, act) => ({ ...sum, [act]: (sum[act] ?? 0) + 1 }), {}), 'ms por quadro', (cost / frames).toFixed(3))
process.exit(0)
