import { createTown } from './gente.town.mjs'

const args = process.argv.slice(2)
const flag = (name, normal) => {
  const i = args.indexOf(`--${name}`)
  return i < 0 ? normal : args[i + 1]
}
const TIERS = { low: 28, medium: 68, high: 120, ultra: 150 }
const PLACES = {
  lucas: { spawn: [0, 62, 0], middle: [[0, 36], [0, 4], [36, 0], [0, -36], [-36, 0]], drive: [[0, 62], [0, 44], [20, 28], [31, 8], [44, 0], [70, 0], [96, 0], [70, 0], [44, 0], [31, -8], [16, -30], [4, -48], [-28, -52], [-48, -20], [-46, 18], [-24, 42], [0, 46], [0, 62]] },
  natal: { spawn: [0, -278, 0], middle: [[0, -304], [18, -330]], drive: [[0, -282], [0, -302], [13, -316], [18, -330], [13, -343], [0, -350], [-13, -343], [-18, -330], [-13, -317], [0, -304], [0, -282]] },
  praia: { spawn: [16.6, 275.6, Math.PI], middle: [[-8, 300], [20, 320]], drive: [[20, 276], [17, 290], [12, 312], [30, 338], [30, 354], [0, 355], [-40, 356], [-90, 352], [-60, 338], [-28, 338], [-20, 314], [0, 296], [20, 284], [20, 276]] },
  serra: { spawn: [-282, 8, Math.PI / 2], middle: [[-300, 0], [-338, -20]], drive: [[-282, 8], [-296, 4], [-300, 14], [-318, 21], [-336, 12], [-338, -4], [-330, -18], [-314, -20], [-300, -10], [-290, 4], [-296, 20], [-300, 44]] }
}
const BACK = 7.7
const HIGH = 2.75
const HALF = Math.atan(Math.tan((49 * Math.PI) / 360) * (16 / 9))
const REACH = Number(flag('reach', 45))
const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))

export const lens = (x, z, yaw, ground, solids) => {
  let back = BACK
  const base = ground.height(x, z)
  if (solids) for (let far = 2.4; far < BACK; far += 0.3) if (solids.inside(x + Math.sin(yaw) * (far + 0.4), base + 1.4 + (far / BACK) * (HIGH - 1.4), z + Math.cos(yaw) * (far + 0.4))) back = Math.min(back, far)
  const eye = { x: x + Math.sin(yaw) * back, z: z + Math.cos(yaw) * back, toX: -Math.sin(yaw), toZ: -Math.cos(yaw), yaw }
  eye.y = Math.max(ground.height(eye.x, eye.z), base) + HIGH
  eye.sees = (px, _y, pz, margin = 0) => {
    const d = Math.hypot(px - eye.x, pz - eye.z)
    return d < 2 || Math.abs(wrap(Math.atan2(eye.x - px, eye.z - pz) - eye.yaw)) < HALF + Math.asin(Math.min(1, margin / d))
  }
  return eye
}

export const clear = (solids, eye, actor) => {
  for (const high of [1.25, 0.7]) {
    const [dx, dy, dz] = [actor.x - eye.x, actor.y + high * actor.look.shape.tall - eye.y, actor.z - eye.z]
    const steps = Math.ceil(Math.hypot(dx, dy, dz) / 0.7)
    let open = true
    for (let i = 1; i < steps && open; i++) open = !solids.inside(eye.x + (dx * i) / steps, eye.y + (dy * i) / steps, eye.z + (dz * i) / steps)
    if (open) return true
  }
  return false
}

export const visible = (town, eye, reach = REACH) =>
  town.people
    .filter(({ mode, actor }) => mode !== 'off' && eye.sees(actor.x, actor.y, actor.z) && Math.hypot(actor.x - eye.x, actor.z - eye.z) < reach && clear(town.solids, eye, actor))
    .map(({ actor }) => Math.round(Math.hypot(actor.x - eye.x, actor.z - eye.z)))
    .sort((a, b) => a - b)

export const possible = (town, eye, reach = REACH) => town.homes.list.filter(({ x, y, z, look }) => eye.sees(x, y, z) && Math.hypot(x - eye.x, z - eye.z) < reach && clear(town.solids, eye, { x, y, z, look })).length

if (process.argv[1]?.endsWith('gente.census.mjs')) {
  const tiers = flag('tiers', 'high').split(',')
  const only = flag('only', Object.keys(PLACES).join(',')).split(',')
  for (const tier of tiers) {
    for (const id of only) {
      const { spawn, middle, drive } = PLACES[id]
      const [x, z, yaw] = spawn
      const town = await createTown({ capacity: TIERS[tier], x, z })
      const homes = town.homes.list.filter((home) => home.biome === id)
      const eye = lens(x, z, yaw, town.ground, town.solids)
      for (let i = 0; i < 180; i++) town.step(1 / 60, eye)
      const seen = visible(town, eye)
      console.log(`${tier} ${id}: homes ${homes.length} of ${town.homes.list.length}, spawn sees ${seen.length} (${seen.join(' ')})`)
      for (const speed of flag('speed', '9,18').split(',').map(Number)) {
        const along = []
        const could = []
        let crashes = 0
        let at = 0
        let heading = yaw
        let [px, pz] = drive[0]
        town.put(px, pz, yaw)
        for (let t = 0; t < 90 && at < drive.length - 1; t += 1 / 30) {
          const [gx, gz] = drive[at + 1]
          const gap = Math.hypot(gx - px, gz - pz)
          if (gap < 4) {
            at++
            continue
          }
          heading += Math.max(-2.2 / 30, Math.min(2.2 / 30, wrap(Math.atan2(px - gx, pz - gz) - heading)))
          px -= Math.sin(heading) * speed / 30
          pz -= Math.cos(heading) * speed / 30
          town.car.position.set(px, town.ground.height(px, pz) + 0.35, pz)
          town.car.forward.set(-Math.sin(heading), 0, -Math.cos(heading))
          const view = lens(px, pz, heading, town.ground, town.solids)
          town.step(1 / 30, view)
          if (Math.round(t * 30) % 30) continue
          along.push(visible(town, view).length)
          could.push(possible(town, view))
          if (town.solids.hit(px, town.ground.height(px, pz), pz, 0.6)) crashes++
        }
        const sorted = [...along].sort((a, b) => a - b)
        console.log(`  drive ${speed} m/s: median ${sorted[sorted.length >> 1]}, lowest fifth ${sorted[Math.floor(sorted.length / 5)]}, in walls ${crashes}, by second ${along.map((n, i) => `${n}/${could[i]}`).join(' ')}`)
      }
      for (const [mx, mz] of middle) {
        const counts = []
        town.step(1 / 30, { ...lens(mx, mz, 0, town.ground, town.solids), x: 900, z: 900 })
        for (let k = 0; k < 8; k++) {
          const view = lens(mx, mz, (k * Math.PI) / 4, town.ground, town.solids)
          town.put(mx, mz, view.yaw)
          for (let i = 0; i < 40; i++) town.step(1 / 30, view)
          counts.push(`${visible(town, view).length}/${possible(town, view)}`)
        }
        console.log(`  middle ${mx},${mz}: N ${counts[0]} NW ${counts[1]} W ${counts[2]} SW ${counts[3]} S ${counts[4]} SE ${counts[5]} E ${counts[6]} NE ${counts[7]}`)
      }
    }
  }
}
