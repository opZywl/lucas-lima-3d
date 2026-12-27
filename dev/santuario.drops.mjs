import { openRig, local, DT } from './santuario.rig.ts'
const count = Number(process.argv[2] ?? 160)
const seed0 = Number(process.argv[3] ?? 99)
const rig = await openRig()
await rig.ready()
const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const random = dice(seed0 * 7919)
let hops = 0
rig.events.on('respawn', () => hops++)
const bad = []
const rest = []
for (let run = 0; run < count; run++) {
  const a = random() * Math.PI * 2
  const r = 12 + random() * 27
  const y = 4 + random() * 32
  rig.put(Math.cos(a) * r, y, Math.sin(a) * r, random() * 6.28)
  hops = 0
  for (let i = 0; i < 150; i++) { rig.input({}); rig.step() }
  const from = local(rig.state.position)
  rest.push(from)
  let wish = {}
  let left = 0
  let still = 0
  let time = 0
  let near = 0
  for (; time < 30; time += DT) {
    left -= DT
    still = Math.abs(rig.state.speed) < 0.8 ? still + DT : 0
    if (left < 0 || still > 1) {
      left = 0.8 + random() * 1.6
      const steer = random() < 0.25 ? 0 : random() * 2 - 1
      wish = random() < 0.5 ? { throttle: 1, steer } : { brake: 1, steer }
      still = 0
    }
    rig.input(wish)
    rig.step()
    const at = local(rig.state.position)
    if (Math.hypot(at[0] - from[0], at[1] - from[1], at[2] - from[2]) > 7) break
  }
  if (time >= 12 || hops > 0) bad.push([time.toFixed(0), hops, ...from.map((v) => v.toFixed(1)), 'r' + Math.hypot(from[0], from[2]).toFixed(1), 'ang' + ((Math.atan2(from[2], from[0]) * 180) / Math.PI).toFixed(0)].join(' '))
  if (run % 4 === 0) await new Promise((d) => setTimeout(d, 0))
}
console.log('descansou em cima de 2 m:', rest.filter((p) => p[1] > 2).length, 'na agua', rest.filter((p) => p[1] <= 0).length)
console.log('presos ou ajudados', bad.length, 'de', count)
for (const line of bad) console.log(' ', line)
process.exit(0)
