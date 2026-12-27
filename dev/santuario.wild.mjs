import { openRig, local, DT } from './santuario.rig.ts'
const seeds = (process.argv[2] ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number)
const seconds = Number(process.argv[3] ?? 120)
const rig = await openRig()
await rig.ready()
const way = rig.sanctuary.plan.way
const starts = [[20, 0.4, 2, 90], [way[12][0], way[12][1] + 1, way[12][2], 0], [way[50][0], way[50][1] + 1, way[50][2], 180], [way[75][0], way[75][1] + 1, way[75][2], 180], [way[100][0], way[100][1] + 1, way[100][2], 0], [-6, 0.4, -14, 200], [52, 19.5, -8, 90], [-34, 38, 6, 90], [0, 26, 0, 0], [14, 0.4, 14, 160]]
const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
let lost = 0
rig.events.on('respawn', () => lost++)
for (const seed of seeds) {
  const random = dice(seed * 7919)
  const [x, y, z, yaw] = starts[(seed - 1) % starts.length]
  rig.put(x, y, z, (yaw * Math.PI) / 180, 3)
  lost = 0
  const spots = []
  let wish = {}
  let left = 0
  let still = 0
  let worst = 0
  let where = null
  let low = 99
  let anchor = [x, y, z]
  let held = 0
  let out = 0
  for (let i = 0; i < seconds / DT; i++) {
    const [px, py, pz] = local(rig.state.position)
    left -= DT
    still = Math.abs(rig.state.speed) < 0.8 ? still + DT : 0
    if (left < 0 || still > 1.1) {
      const k = random()
      left = 0.6 + random() * 1.9
      const steer = random() < 0.3 ? 0 : random() * 2 - 1
      wish = still > 1.1 ? (random() < 0.7 ? { brake: 1, steer: Math.sign(steer) } : { throttle: 1, steer: Math.sign(steer), hop: random() < 0.4 ? 1 : 0 }) : k < 0.68 ? { throttle: 1, steer } : k < 0.85 ? { throttle: 1, boost: true, steer: steer * 0.4 } : k < 0.95 ? { brake: 1, steer } : { throttle: 1, hop: 1, steer }
      still = 0
    }
    rig.input(wish)
    rig.step()
    low = Math.min(low, py)
    if (Math.hypot(px - anchor[0], py - anchor[1], pz - anchor[2]) > 3) {
      anchor = [px, py, pz]
      held = 0
    } else {
      held += DT
      if (held > worst) { worst = held; where = [px, py, pz] }
    }
    const r = Math.hypot(px, pz)
    if (r > 62 && !out) out = i * DT
    if (i % 1200 === 0) { spots.push(`${px.toFixed(0)},${py.toFixed(0)},${pz.toFixed(0)}`); await new Promise((d) => setTimeout(d, 0)) }
    if (r > 120) { rig.put(66, 0.5, 6, Math.PI / 2, 8); anchor = [66, 0, 6]; held = 0 }
  }
  console.log(`#${seed} parado no maximo ${worst.toFixed(1)}s em ${where?.map((v) => v.toFixed(1))} | mais baixo ${low.toFixed(1)} | voltas ${lost} | saiu ${out ? out.toFixed(0) + 's' : 'nao'} | ${spots.join(' ')}`)
}
process.exit(0)
