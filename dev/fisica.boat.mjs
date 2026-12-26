import { createIsland, layout } from './fisica.island.ts'
import { riverCurrent } from '../src/water/flow.ts'

const args = process.argv.slice(2)
const has = (name) => args.includes(`--${name}`)
const value = (name, other) => (has(name) ? args[args.indexOf(`--${name}`) + 1] : other)
const boost = has('boost')
const verbose = has('verbose')

const { physics, vehicle, state, events } = await createIsland({ loose: has('loose') })
physics.setWaves(null, riverCurrent(layout))
const { river } = layout
let wrecks = 0
let respawns = 0
const where = () => `(${last.x.toFixed(0)}, ${last.y.toFixed(1)}, ${last.z.toFixed(0)}) barco ${last.afloat} a ${last.speed.toFixed(0)} m/s`
const last = { x: 0, y: 0, z: 0, speed: 0, afloat: false }
events.on('wreck', () => (wrecks++, console.log('  quebrou em', where())))
events.on('respawn', () => (respawns++, console.log('  voltou de', where())))

const angleTo = (x, z) => {
  const heading = Math.atan2(-state.forward.x, -state.forward.z)
  const wanted = Math.atan2(-(x - state.position.x), -(z - state.position.z))
  return Math.atan2(Math.sin(wanted - heading), Math.cos(wanted - heading))
}

const drive = (input) => {
  vehicle.setInput({ throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, ...input })
  Object.assign(last, { x: state.position.x, y: state.position.y, z: state.position.z, speed: state.speed, afloat: state.afloat })
  physics.update(1 / 60)
}

const descend = (start) => {
  let at = start
  const [x, y, z] = river[at]
  const [nx, , nz] = river[at + 3]
  vehicle.respawn({ x, y: y + 0.4, z, yaw: Math.atan2(-(nx - x), -(nz - z)) })
  let time = 0
  let slow = 0
  let changes = 0
  let walked = 0
  let was = false
  let since = 0
  const stops = []
  while (at < river.length - 4 && time < 240) {
    let best = Infinity
    for (let i = at; i < Math.min(river.length, at + 14); i++) {
      const gap = Math.hypot(river[i][0] - state.position.x, river[i][2] - state.position.z)
      if (gap < best) {
        best = gap
        at = i
      }
    }
    const aim = river[Math.min(river.length - 1, at + 4)]
    const turn = angleTo(aim[0], aim[2])
    drive({ throttle: 1, boost, steer: Math.max(-1, Math.min(1, -turn * 2.2)) })
    time += 1 / 60
    if (state.afloat !== was) {
      changes++
      if (verbose) console.log(`  ${time.toFixed(1)} s ${state.afloat ? 'barco' : 'carro'} em (${state.position.x.toFixed(0)}, ${state.position.z.toFixed(0)}) y ${state.position.y.toFixed(2)} ponto ${at}`)
    }
    was = state.afloat
    if (!state.afloat) walked += 1 / 60
    slow = state.speed < 1.5 ? slow + 1 / 60 : 0
    since += 1 / 60
    if (slow > 2.5) {
      if (verbose) console.log(`  parou: angulo ${((turn * 180) / Math.PI).toFixed(0)} grau, de pe ${(1 - 2 * (state.quaternion.x ** 2 + state.quaternion.z ** 2)).toFixed(2)}, molhado ${state.submerged.toFixed(2)}, sobre a agua ${(state.position.y - physics.water.still(state.position.x, state.position.z)).toFixed(2)}, afastado ${(Math.hypot(river[at][0] - state.position.x, river[at][2] - state.position.z)).toFixed(1)} de ${river[at][3].toFixed(1)}, barco ${state.afloat}`)
      stops.push(`(${state.position.x.toFixed(0)}, ${state.position.z.toFixed(0)}) ponto ${at}`)
      slow = 0
      at += 6
      const [px, py, pz] = river[Math.min(river.length - 5, at)]
      const [qx, , qz] = river[Math.min(river.length - 2, at + 3)]
      vehicle.respawn({ x: px, y: py + 0.4, z: pz, yaw: Math.atan2(-(qx - px), -(qz - pz)) })
    }
  }
  return { time: time.toFixed(1), end: at, changes, carro: walked.toFixed(1), paradas: stops, wrecks, respawns }
}

const wander = (x, z, seed) => {
  let dice = seed * 7919 + 13
  const random = () => ((dice = (dice * 16807) % 2147483647) % 10000) / 10000
  vehicle.respawn({ x, y: 0.6, z, yaw: random() * 6.28 })
  const report = { trocas: 0, preso: 0, virado: 0, pior: 0, longe: 0 }
  let hold = { throttle: 1, steer: 0 }
  let left = 0
  let still = 0
  let was = false
  let mark = { x, z, time: 0, far: 0 }
  for (let time = 0; time < 30; time += 1 / 60) {
    left -= 1 / 60
    if (still > 1.2) {
      hold = { brake: 1, steer: random() < 0.5 ? -1 : 1 }
      left = 1.4
      still = 0
    } else if (left <= 0) {
      hold = { throttle: 1, steer: (random() * 2 - 1) * (random() < 0.4 ? 1 : 0.3), boost: random() < 0.35, handbrake: random() < 0.12 ? 1 : 0 }
      left = 0.7 + random() * 1.8
    }
    drive(hold)
    if (has('at') && Math.floor(time * 2) !== Math.floor((time + 1 / 60) * 2)) console.log(`  ${time.toFixed(1)} s (${state.position.x.toFixed(1)}, ${state.position.y.toFixed(2)}, ${state.position.z.toFixed(1)}) a ${state.speed.toFixed(1)} barco ${state.afloat} gas ${hold.throttle ?? 0} re ${hold.brake ?? 0} volante ${(hold.steer ?? 0).toFixed(1)}`)
    still = state.speed < 1.2 ? still + 1 / 60 : 0
    if (state.afloat !== was) report.trocas++
    was = state.afloat
    const upright = 1 - 2 * (state.quaternion.x ** 2 + state.quaternion.z ** 2)
    if (upright < 0.3) report.virado += 1 / 60
    mark.far = Math.max(mark.far, Math.hypot(state.position.x - mark.x, state.position.z - mark.z))
    if (time - mark.time > 8) {
      if (mark.far < 4) {
        report.preso++
        report.onde = `(${state.position.x.toFixed(0)}, ${state.position.y.toFixed(1)}, ${state.position.z.toFixed(0)}) barco ${state.afloat} de pe ${upright.toFixed(2)}`
      }
      mark = { x: state.position.x, z: state.position.z, time, far: 0 }
    }
  }
  report.fim = `(${state.position.x.toFixed(0)}, ${state.position.y.toFixed(1)}, ${state.position.z.toFixed(0)})`
  report.virado = +report.virado.toFixed(1)
  return report
}

if (has('sea')) {
  const edge = JSON.parse((await import('node:fs')).readFileSync(value('edge', '')).toString())
  const seeds = +value('seeds', '1')
  const shift = +value('shift', '0')
  const total = { trocas: 0, preso: 0, virado: 0, viagens: 0 }
  const step = Math.floor(edge.length / +value('n', '40'))
  for (let i = +value('at', '0'); i < (has('at') ? +value('at', '0') + 1 : edge.length); i += step)
    for (let seed = 1; seed <= seeds; seed++) {
      const [x, z] = edge[i]
      const far = Math.hypot(x, z)
      const report = wander(x * (1 + 9 / far), z * (1 + 9 / far), seed + i + shift)
      total.viagens++
      for (const key of ['trocas', 'preso', 'virado']) total[key] += report[key]
      if (report.preso || report.virado > 1 || verbose) console.log(`de (${x}, ${z})`, report)
    }
  console.log(total, { wrecks, respawns })
} else for (const start of value('from', '4').split(',').map(Number)) console.log(`rio a partir de ${start}`, descend(start))
