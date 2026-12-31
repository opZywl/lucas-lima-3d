import { pointsOf } from './voo.air.mjs'

const { Route } = await import('../src/wings/sky/route.ts')
const { attitude, clamp, lerp, rotate } = await import('../src/wings/math.ts')
const { Course } = await import('../src/skies/carpets/course.ts')

const SOLID = 1 | 2 | 4 | 8
export const ROOM = { open: 1.5, arch: 1.1, dock: 0.12 }
export const ARCH = { x: 186.5, z: 86.4 }
export const FINE = [[ARCH.x, ARCH.z, 16]]
const TIGHT = 2.35
const LOOSE = 3
const TRUCK = 1.15
const CHANCE = 1.6

const P = 1
export const DRAFTS = {
  up: {
    from: 'shore',
    to: 'terrace',
    points: [[222, 18.8, 19.8, P], [221.6, 20.8, 26, P], [217.5, 20.8, 36], [210, 19, 47], [204, 17.2, 58.5], [199.6, 16.6, 72.6, P], [193.4, 16.5, 79.1, P], [186.5, 16.5, 86.4, P], [183.4, 16.5, 89.7, P], [180.6, 16.8, 95.2, P], [181, 17.3, 100.8, P], [184.6, 17.8, 106.2], [192.5, 18.6, 113.8], [202.5, 20.4, 126], [214, 23.6, 139.5], [227, 28.2, 154], [242.5, 34.6, 171], [260, 42, 187], [284, 50, 192], [309, 57, 189], [332, 63, 177], [348, 68, 158], [353, 72, 137], [351, 76, 116], [343, 79, 97], [327, 81, 82], [307, 81, 72], [287, 79.5, 63], [268, 76, 58.5], [252, 71.2, 65], [242.6, 67.4, 82], [240, 64.8, 103], [240, 60, 122], [243, 56, 138], [251, 55, 145.4], [259.6, 53.2, 147.2]]
  },
  down: {
    from: 'terrace',
    to: 'shore',
    points: [[267.3, 50.2, 149.2, P], [266.6, 53.6, 150.4, P], [261, 56, 151.5], [248, 55, 148.5], [231, 48, 138], [213, 42.5, 126], [197, 38.5, 109], [188, 36, 88], [185.5, 34.5, 66], [187.5, 34, 44], [193, 34.2, 22], [202, 35.4, 2], [212, 38, -18], [222, 42, -38], [236, 43, -52], [252, 41, -49], [263, 37, -33], [265, 32, -13], [255, 28.2, 0], [240, 25.6, 4.6], [228, 23.6, 6], [222.6, 21.8, 11.4, P]]
  },
  out: {
    from: 'ward',
    to: 'shore',
    points: [[303.8, 34, 154.4, P], [305, 39.4, 154.4], [309.4, 45.6, 153], [318, 50, 148.6], [328.6, 50, 140], [339.5, 46.5, 124], [347, 38, 103], [341, 26, 81], [325, 19, 63], [310, 18.6, 50], [298, 25, 37], [283, 31, 22], [265, 34, 9], [246, 29.5, 4], [231, 24.6, 5], [222.8, 21.8, 11.4, P]]
  }
}

const spots = []
for (const x of [-1, -0.5, 0, 0.5, 1]) for (const [y, truck] of [[0.35, 0], [1.5, 0], [2.5, 1]]) for (let z = -4; z <= 4; z += 1) if ((Math.abs(x) === 1 || y !== 1.5) && (!truck || Math.abs(z) < 2.6)) spots.push([x, y, z, truck])
const q = [0, 0, 0, 1]
const spun = (spot) => {
  const out = [0, 0, 0]
  rotate(q, 0, ...spot, out, 0)
  return out
}

export function bumps(air, course, every = 1) {
  const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0 }
  const bad = []
  for (let way = 0; way <= course.length; way += every) {
    course.at(way, pose)
    attitude(pose.yaw, pose.pitch, pose.roll, q)
    const end = Math.min(way, course.length - way)
    const narrow = Math.hypot(pose.x - ARCH.x, pose.z - ARCH.z) < 10 && pose.y < 24
    const room = narrow ? ROOM.arch : clamp(ROOM.dock + (end - 5) * 0.14, ROOM.dock, ROOM.open)
    const wide = narrow ? TIGHT : LOOSE
    const low = end < 9 ? lerp(1.3, 0.35, end / 9) : 0.35
    for (const [x, y, z, truck] of spots) {
      const [dx, dy, dz] = spun([x * (truck ? TRUCK : wide), Math.max(low, y), z])
      const at = [pose.x + dx, pose.y + dy, pose.z + dz]
      const wet = air.ground.water(at[0], at[2]) > air.ground.height(at[0], at[2])
      const kind = at[1] - air.floor(at[0], at[2]) < (wet ? 0.45 : Math.min(room, 1)) ? 'chao' : narrow ? (air.bare(...at, room) ? '' : 'arco') : air.clear(...at, room, SOLID) ? (air.clear(...at, 0, 16) ? '' : 'cervo') : [1, 2, 4, 8].filter((k) => !air.clear(...at, room, k)).join('+')
      if (!kind) continue
      bad.push({ way, at, pose: { ...pose }, kind })
      break
    }
  }
  return bad
}

const STAND = { terrace: { ahead: 2.2, aside: -0.6, turn: Math.PI / 4 } }
const round = (v) => Math.round(v * 100) / 100
const placed = ({ dock, at: [x, y, z], yaw }) => {
  const { ahead = 0, aside = 0, turn = 0 } = STAND[dock] ?? {}
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)]
  const way = yaw + turn
  return [dock, [x - s * ahead + c * aside, y + 0.07, z - c * ahead - s * aside, way > Math.PI + 0.01 ? way - Math.PI * 2 : way].map(round)]
}
export const docks = () => Object.fromEntries(pointsOf('carpet').map(placed))

export function weaveRide(id, air, say = () => {}) {
  const { from, to, points } = DRAFTS[id]
  const ports = docks()
  if (!ports[from] || !ports[to]) return null
  const list = [[...ports[from].slice(0, 3), P], ...points.map((p) => [...p]), [ports[to][0], ports[to][1] + 3, ports[to][2], P], [...ports[to].slice(0, 3), P]]
  const make = () => new Course(id, { from, to, points: list.map((p) => p.slice(0, 3)), drops: [], gates: id === 'up' ? [[ARCH.x, ARCH.z]] : [] }, ports)
  for (let round = 0; round < 14; round++) {
    const course = make()
    const bad = bumps(air, course)
    if (!bad.length) return { course, list, round }
    const lift = new Set()
    const stuck = []
    for (const { pose } of bad) {
      let best = -1
      let least = 22
      list.forEach(([x, , z, pin], i) => {
        const d = Math.hypot(x - pose.x, z - pose.z)
        if (!pin && d < least) [best, least] = [i, d]
      })
      if (best < 0) stuck.push(pose)
      else lift.add(best)
    }
    if (!round || !lift.size) say(id, 'volta', round, 'batidas', bad.length, bad.filter((_, i) => i % Math.ceil(bad.length / 12) === 0).map(({ way, at, kind }) => `${way.toFixed(0)}m(${at.map((v) => v.toFixed(0)).join(',')}:${kind})`).join(' '))
    if (!lift.size) return { course, list, round, bad }
    for (const i of lift) list[i][1] += 0.4
  }
  const course = make()
  return { course, list, round: 14, bad: bumps(air, course) }
}

export const drops = (air, course) => {
  const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0 }
  const { ground } = air
  const wet = (x, z) => {
    const level = ground.water(x, z)
    return Number.isFinite(level) && level - ground.height(x, z) > 1.1
  }
  const fine = (way) => {
    course.at(way, pose)
    const level = ground.water(pose.x, pose.z)
    if (!Number.isFinite(level) || pose.y - level > 9) return false
    const fall = Math.sqrt((2 * (pose.y - level + 1.6)) / 9.8) + 0.35
    const [s, c] = [Math.sin(pose.yaw), Math.cos(pose.yaw)]
    for (let t = 0; t <= fall + 0.6; t += 0.2) for (const side of [-5, 0, 5]) {
      const run = pose.speed * t
      const [x, z] = [pose.x - s * run + c * side, pose.z - c * run - s * side]
      if (!wet(x, z) || !air.free(x, Math.max(level + 1.4, pose.y + 2 - 4.9 * t * t), z, 1, SOLID)) return false
    }
    return true
  }
  const list = []
  let from = null
  for (let way = 12; way < course.length - 12; way += 1) {
    const good = fine(way)
    if (good && from === null) from = way
    if (!good && from !== null) {
      course.at((from + way) / 2, pose)
      if ((way - 1 - from) / pose.speed > CHANCE) list.push([from, way - 1])
      from = null
    }
  }
  return list
}

export { Course, Route }

export const eyeOf = (pose, shot, eye, look) => {
  look[0] = pose.x - Math.sin(pose.yaw) * shot.lead
  look[1] = pose.y + shot.high
  look[2] = pose.z - Math.cos(pose.yaw) * shot.lead
  const flat = Math.cos(shot.lift) * shot.far
  eye[0] = look[0] + Math.sin(shot.angle) * flat
  eye[1] = look[1] + Math.sin(shot.lift) * shot.far
  eye[2] = look[2] + Math.cos(shot.angle) * flat
}

export function blinds(air, course, every = 0.1) {
  const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0 }
  const shot = { angle: 0, lift: 0, far: 0, high: 0, lead: 0, fov: 0 }
  const [eye, look] = [[0, 0, 0], [0, 0, 0]]
  const bad = []
  let turn = 0
  let was = null
  for (let time = 0; time <= course.time; time += every) {
    const way = course.way(time)
    course.at(way, pose)
    course.shot(way, pose.yaw, shot)
    eyeOf(pose, shot, eye, look)
    if (was) turn = Math.max(turn, Math.hypot(eye[0] - was[0], eye[1] - was[1], eye[2] - was[2]) / every)
    was = [...eye]
    const long = Math.hypot(eye[0] - look[0], eye[1] - look[1], eye[2] - look[2])
    let free = eye[1] - air.floor(eye[0], eye[2]) > 0.7
    let at = free ? null : [...eye]
    for (let d = 2.6; free && d <= long; d += 0.5) {
      const p = look.map((v, k) => v + ((eye[k] - v) * d) / long)
      if (air.clear(...p, 0.1, SOLID) || (Math.hypot(p[0] - ARCH.x, p[2] - ARCH.z) < 14 && air.bare(...p, 0.35))) continue
      free = false
      at = p
    }
    if (!free) bad.push({ time, share: way / course.length, at })
  }
  return { bad, turn }
}
