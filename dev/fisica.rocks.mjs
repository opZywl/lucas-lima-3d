import { readFileSync } from 'node:fs'
import { createIsland } from './fisica.island.ts'

const args = process.argv.slice(2)
const value = (name, other) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : other)
const [part, parts] = value('part', '1/1').split('/').map(Number)
const sides = +value('sides', '6')
const verbose = args.includes('--verbose')
const bare = args.includes('--bare')

const { physics, vehicle, state, events, ground } = await createIsland({ solids: !bare })
physics.setWaves()
let wrecks = 0
events.on('wreck', () => wrecks++)

const rings = Object.values(JSON.parse(readFileSync(new URL('../src/physics/solids.json', import.meta.url)).toString())).flatMap(({ rows }) =>
  rows
    .filter(([kind]) => kind > 2)
    .map(([, bottom, top, x, z, ...steps]) => ({ top: top / 10, ring: [[x / 10, z / 10], ...Array.from({ length: steps.length / 2 }, (_, i) => [(x + steps[i * 2]) / 10, (z + steps[i * 2 + 1]) / 10])] }))
)
const depth = ({ ring }, x, z) =>
  Math.min(
    ...ring.map(([ax, az], k) => {
      const [bx, bz] = ring[(k + 1) % ring.length]
      return ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / (Math.hypot(bx - ax, bz - az) || 1)
    })
  )
const tall = rings.filter(({ top }) => top > 1)
const among = (list, x, z) => list.reduce((most, one) => Math.max(most, depth(one, x, z)), -Infinity)
const inside = (x, z) => among(rings, x, z)

const seen = []
const places = []
for (const one of [...rings].sort((a, b) => b.top - a.top)) {
  const x = one.ring.reduce((sum, p) => sum + p[0], 0) / one.ring.length
  const z = one.ring.reduce((sum, p) => sum + p[1], 0) / one.ring.length
  if (one.top < 1 || seen.some(([a, b]) => Math.hypot(a - x, b - z) < 22)) continue
  seen.push([x, z])
  places.push([x, z])
}
const mine = places.filter((_, i) => i % parts === part - 1)

const steerTo = (x, z) => {
  const heading = Math.atan2(-state.forward.x, -state.forward.z)
  const wanted = Math.atan2(-(x - state.position.x), -(z - state.position.z))
  const turn = Math.atan2(Math.sin(wanted - heading), Math.cos(wanted - heading))
  return Math.max(-1, Math.min(1, -turn * 2.2))
}
const drive = (input) => {
  vehicle.setInput({ throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, ...input })
  physics.update(1 / 60)
}

const total = { places: mine.length, runs: 0, hits: 0, entered: 0, climbed: 0, stuck: 0, wrecks: 0, fastest: 0 }
for (const [x, z] of mine)
  for (let k = 0; k < sides; k++) {
    const angle = ((k + 0.5) / sides) * Math.PI * 2
    let far = 0
    for (let d = 2; d < 70; d++) if (inside(x + Math.cos(angle) * d, z + Math.sin(angle) * d) > -3) far = d
    far += 26
    const sx = x + Math.cos(angle) * far
    const sz = z + Math.sin(angle) * far
    if (inside(sx, sz) > -4 || ground.height(sx, sz) > -1.6) continue
    vehicle.respawn({ x: sx, y: 0.2, z: sz, yaw: Math.atan2(sx - x, sz - z) })
    const before = wrecks
    let deepest = -Infinity
    let highest = -Infinity
    let halt = 0
    let speed = 0
    let bang = 0
    total.runs++
    for (let time = 0; time < 7; time += 1 / 60) {
      drive({ throttle: 1, boost: true, steer: steerTo(x, z) })
      if (time > 1 && speed - state.speed > 3 && !bang) bang = speed
      speed = state.speed
      deepest = Math.max(deepest, among(tall, state.position.x, state.position.z))
      highest = Math.max(highest, state.position.y)
      if (bang) halt += 1 / 60
      if (halt > 1.6) break
    }
    const [hx, hz] = [state.position.x, state.position.z]
    if (bang) total.hits++
    total.fastest = Math.max(total.fastest, bang)
    let moved = 0
    const away = (input, seconds) => {
      for (let time = 0; time < seconds; time += 1 / 60) {
        drive(input())
        moved = Math.max(moved, Math.hypot(state.position.x - hx, state.position.z - hz))
      }
    }
    away(() => ({ brake: 1, boost: true, steer: k % 2 ? 0.6 : -0.6 }), 2.2)
    away(() => ({ throttle: 1, steer: steerTo(sx, sz) }), 2)
    const notes = []
    if (deepest > 0.35) total.entered++, notes.push(`entrou ${deepest.toFixed(1)} m`)
    if (highest > 2.2) total.climbed++, notes.push(`subiu a ${highest.toFixed(1)} m`)
    if (moved < 4 && wrecks === before) total.stuck++, notes.push(`preso, andou ${moved.toFixed(1)} m`)
    if (wrecks > before) total.wrecks++, notes.push('quebrou')
    if (notes.length || verbose) console.log(`  (${x.toFixed(0)}, ${z.toFixed(0)}) lado ${((angle * 180) / Math.PI).toFixed(0)}: batida a ${bang.toFixed(0)} m/s, ${notes.join(', ') || 'ok'}, fim (${state.position.x.toFixed(0)}, ${state.position.y.toFixed(1)}, ${state.position.z.toFixed(0)})`)
  }
total.fastest = +total.fastest.toFixed(1)
console.log(bare ? 'SEM os blocos' : 'com os blocos', total)
